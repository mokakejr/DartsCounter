import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  initialX01State, resolveDarts, resolveTotal, applyTurn, nextPlayer,
  pointsScored, threeDartAverage, suggestCheckout,
} from '../modes/x01.js';
import { BULL, hitLabel } from '../modes/board.js';
import { postGame } from '../postGame.js';
import { vibrate } from '../juice.js';
import ExitConfirmModal from './ExitConfirmModal.jsx';
import ElapsedTimer from '../components/ElapsedTimer.jsx';
import SvgBoard from '../components/SvgBoard.jsx';
import VictoryOverlay from '../components/VictoryOverlay.jsx';
import EmoteSplash from '../components/EmoteSplash.jsx';
import ChatOverlay from '../components/ChatOverlay.jsx';
import CrowdButton from '../components/CrowdButton.jsx';
import CrowdOverlay from '../components/CrowdOverlay.jsx';
import Tribunes from '../components/Tribunes.jsx';
import { useLiveMatch } from '../useLiveMatch.js';
import { clearResume, loadResume, saveResume } from '../resume.js';
import { censorName } from '../censor.js';
import './FiftyOneGame.css';
import './X01Game.css';

// 301 / 501 — un seul écran, le départ vient de la route (/301 ou /501).
// Même squelette que FiftyOneGame : Dart-Wheel par défaut, clavier en
// option, live/remote, reprise après reload.
const INPUT_MODE_KEY = 'dartsInputMode';
const RING_MULT = { S: 1, D: 2, T: 3, BULL: 1, DBULL: 2, MISS: 0 };
// Libellés backend (Game.variant) de la règle de sortie.
const VARIANT_LABEL = { double: 'Double Out', single: 'Straight Out' };

// 'T20' → 20, 'BULL' → 25 : le secteur à cercler sur la cible.
const checkoutNumber = label => (label === 'BULL' ? BULL : Number(label.replace(/\D/g, '')));

export default function X01Game() {
  const { state, pathname } = useLocation();
  const navigate = useNavigate();
  const route = pathname === '/301' ? '/301' : '/501';
  const start = route === '/301' ? 301 : 501;
  const modeId = start === 301 ? 'x301' : 'x501';
  const outRule = state?.variant === 'single' ? 'single' : 'double';
  const players = state?.players ?? ['J1', 'J2'];
  const isCasual = state?.isCasual ?? false;
  const liveId = state?.liveId ?? null;
  // Remote (Epic 13): chaque client ne saisit que ses propres tours, l'état
  // adverse arrive par les deltas WS.
  const remote = state?.remote ?? false;
  const me = state?.me ?? null;

  const resume = remote ? null : loadResume(route, players);
  const [game, setGame] = useState(() => resume?.game ?? initialX01State(players, start, outRule));
  const [input, setInput] = useState('');
  const [boardDarts, setBoardDarts] = useState(resume?.boardDarts ?? []); // [{value, ring}] du tour
  // En remote, le Dart-Wheel est obligatoire (l'overlay adverse est nourri
  // par les DART_THROWN, que le clavier n'émet pas).
  const [inputMode, setInputMode] = useState(() =>
    (remote ? 'board' : localStorage.getItem(INPUT_MODE_KEY) || 'board')
  );
  const [phase, setPhase] = useState('playing'); // 'playing' | 'finished'
  const [showExit, setShowExit] = useState(false);
  const [history, setHistory] = useState([]); // [{game}] — undo des tours confirmés
  const startedAt = useRef(Date.now());
  const [oppDart, setOppDart] = useState(0);
  const [oppLeft, setOppLeft] = useState(false);

  const { emit, emote, chatMessage, crowd } = useLiveMatch(liveId, remote ? me : players[0], {
    onEvent(e) {
      if (!remote) return;
      if (e.player_id && e.player_id !== me) setOppLeft(false);
      if (e.event === 'PLAYER_LEFT' && e.player_id !== me) {
        setOppLeft(true);
      } else if (e.event === 'SCORE_UPDATED' && e.scores) {
        setGame(g => syncFromLive(g, e.scores, e.detail));
      } else if (e.event === 'TURN_CHANGED' && e.player) {
        const idx = players.indexOf(e.player);
        if (idx !== -1) setGame(g => ({ ...g, currentPlayer: idx }));
        setOppDart(0);
      } else if (e.event === 'DART_THROWN' && e.player_id !== me) {
        setOppDart((e.dart_index ?? 0) + 1);
      } else if (e.event === 'MATCH_FINISHED') {
        const idx = players.indexOf(e.winner);
        setGame(g => ({ ...g, winner: idx !== -1 ? idx : g.winner }));
        setPhase('finished');
      } else if (e.event === 'STATE' && e.match) {
        // Reconnexion : le snapshot serveur fait foi pour les restes et le tour.
        const m = e.match;
        setGame(g => ({
          ...syncFromLive(g, m.scores ?? {}, m.detail),
          currentPlayer: Math.max(players.indexOf(m.turn_player), 0),
        }));
        if (m.finished) setPhase('finished');
      }
    },
  });

  // Les scores live sont les RESTES (ce que les gradins veulent voir) ; le
  // nombre de fléchettes voyage dans `detail` pour garder les moyennes justes.
  function syncFromLive(g, scores, detail) {
    const darts = detail?.kind === 'x01' && detail.darts
      ? players.map((n, i) => detail.darts[n] ?? g.darts[i])
      : g.darts;
    return {
      ...g,
      remaining: players.map((n, i) => scores[n] ?? g.remaining[i]),
      darts,
    };
  }

  const [focusMode, setFocusMode] = useState(false);
  function toggleFocus() {
    setFocusMode(f => {
      emit({ event: 'DND', enabled: !f });
      return !f;
    });
  }

  useEffect(() => {
    if (!remote && phase !== 'finished') {
      saveResume(route, players, { game, boardDarts, nav: state });
    }
  }, [game, boardDarts]); // eslint-disable-line react-hooks/exhaustive-deps

  const player = game.currentPlayer;
  const myTurn = !remote || players[player] === me;
  const remaining = game.remaining[player];

  // Aperçu du tour en cours : bust / checkout / reste après les fléchettes.
  const padTotal = parseInt(input, 10) || 0;
  const preview = inputMode === 'board'
    ? resolveDarts(remaining, boardDarts, outRule)
    : resolveTotal(remaining, padTotal, outRule);
  const turnStarted = inputMode === 'board' ? boardDarts.length > 0 : input !== '';
  const turnOver = inputMode === 'board' && (preview.status !== 'open' || boardDarts.length >= 3);
  const dartsLeft = inputMode === 'board' ? 3 - boardDarts.length : 3;
  const checkout = preview.status === 'open' && !turnOver
    ? suggestCheckout(inputMode === 'board' ? preview.remaining : remaining, dartsLeft, outRule)
    : null;

  function pressDigit(d) {
    setInput(prev => {
      const next = prev + d;
      return parseInt(next, 10) > 180 ? prev : next;
    });
  }

  function pressBack() {
    setInput(prev => prev.slice(0, -1));
  }

  function onBoardHit(hit) {
    if (phase !== 'playing' || turnOver || !myTurn) return;
    emit({
      event: 'DART_THROWN',
      player: players[player],
      dart_index: boardDarts.length,
      score_hit: { multiplier: RING_MULT[hit.ring] ?? 0, zone: hit.value },
    });
    const next = [...boardDarts, hit];
    if (resolveDarts(remaining, next, outRule).status === 'bust') vibrate([60, 40, 60]);
    setBoardDarts(next);
  }

  function toggleInputMode() {
    const next = inputMode === 'board' ? 'pad' : 'board';
    localStorage.setItem(INPUT_MODE_KEY, next);
    setInputMode(next);
    setInput('');
    setBoardDarts([]);
  }

  function confirm() {
    if (!myTurn || phase !== 'playing') return;
    // En saisie cible, un tour valide sans 3 fléchettes = les autres sont
    // des ratés (le joueur a lancé ses 3), sauf bust/checkout qui l'arrêtent.
    const result = inputMode === 'board' && preview.status === 'open'
      ? { ...preview, dartsUsed: 3 }
      : preview;
    if (result.status === 'bust' && inputMode === 'pad') vibrate([60, 40, 60]);
    setHistory(h => [...h, { game }]);
    const scored = applyTurn(game, player, result);
    emit({
      event: 'SCORE_UPDATED',
      scores: Object.fromEntries(players.map((n, i) => [n, scored.remaining[i]])),
      detail: {
        kind: 'x01',
        start,
        darts: Object.fromEntries(players.map((n, i) => [n, scored.darts[i]])),
      },
    });
    if (scored.winner !== null) {
      const winnerName = players[scored.winner];
      emit({ event: 'MATCH_FINISHED', winner: winnerName });
      postGame({
        mode: String(start),
        variant: VARIANT_LABEL[outRule],
        players,
        scores: pointsScored(scored),
        winner: winnerName,
        startedAt: startedAt.current,
        isCasual,
        liveId,
        extra: {
          darts: Object.fromEntries(players.map((n, i) => [n, scored.darts[i]])),
          averages: Object.fromEntries(players.map((n, i) => [n, threeDartAverage(scored, i)])),
          checkout: result.scored,
        },
      });
      setGame(scored);
      setPhase('finished');
    } else {
      const nxt = nextPlayer(scored);
      emit({ event: 'TURN_CHANGED', player: players[nxt.currentPlayer] });
      setGame(nxt);
    }
    setInput('');
    setBoardDarts([]);
  }

  function undo() {
    if (inputMode === 'board' && boardDarts.length > 0) {
      setBoardDarts(prev => prev.slice(0, -1));
      emit({ event: 'MOMENT', kind: 'undo', player: players[player] });
      return;
    }
    if (inputMode === 'pad' && input) {
      setInput('');
      return;
    }
    // Remote : un tour confirmé est déjà chez l'adversaire (13.2).
    if (remote || !history.length) return;
    const prev = history[history.length - 1];
    const back = players[prev.game.currentPlayer];
    emit({ event: 'MOMENT', kind: 'undo', player: back });
    emit({
      event: 'SCORE_UPDATED',
      scores: Object.fromEntries(players.map((n, i) => [n, prev.game.remaining[i]])),
      detail: {
        kind: 'x01',
        start,
        darts: Object.fromEntries(players.map((n, i) => [n, prev.game.darts[i]])),
      },
    });
    emit({ event: 'TURN_CHANGED', player: back });
    setGame(prev.game);
    setHistory(h => h.slice(0, -1));
  }

  // ── Écran de fin
  if (phase === 'finished') {
    const ranked = players
      .map((name, i) => ({ name, i, left: game.remaining[i] }))
      .sort((a, b) => (a.i === game.winner ? -1 : b.i === game.winner ? 1 : a.left - b.left));
    return (
      <div className="f51 f51--finished">
        {game.winner !== null && (
          <VictoryOverlay
            winner={players[game.winner]}
            losers={players.filter((_, i) => i !== game.winner)}
            dartsThrown={game.darts[game.winner] ?? 0}
          />
        )}
        <p className="f51__eyebrow">FIN DE PARTIE · {start}</p>
        <div className="f51__podium">
          {ranked.map((r, rank) => (
            <div key={r.name} className={`f51__podium-row${rank === 0 ? ' f51__podium-row--first' : ''}`}>
              <span className="f51__podium-rank">#{rank + 1}</span>
              <span className="f51__podium-name">
                {censorName(r.name)}
                <span className="x01__podium-avg">moy. {threeDartAverage(game, r.i)} · {game.darts[r.i]} fl.</span>
              </span>
              <span className="f51__podium-pts">{r.left === 0 ? '✓' : `reste ${r.left}`}</span>
            </div>
          ))}
        </div>
        <Tribunes liveId={liveId} />
        <div className="f51__fin-actions">
          <button className="f51__btn f51__btn--secondary"
            onClick={() => navigate('/setup', { state: { mode: modeId, variant: outRule, isCasual } })}>
            REJOUER
          </button>
          <button className="f51__btn f51__btn--primary" onClick={() => navigate('/')}>
            ACCUEIL
          </button>
        </div>
      </div>
    );
  }

  const displayClass = preview.status === 'bust'
    ? ' f51__display--bust'
    : preview.status === 'checkout' ? ' f51__display--ok' : '';

  return (
    <div className="f51 x01" style={{ '--players': players.length, '--list-rows': Math.ceil(players.length / 3) }}>
      <ExitConfirmModal
        open={showExit}
        onConfirm={() => {
          emit({ event: 'MATCH_FINISHED', aborted: true });
          clearResume();
          navigate('/');
        }}
        onCancel={() => setShowExit(false)}
      />
      <div className="f51__header">
        <button className="f51__back" onClick={() => setShowExit(true)}>←</button>
        <span className="f51__title">
          {start}
          <span className="x01__rule">{outRule === 'double' ? 'DOUBLE OUT' : 'SIMPLE OUT'}</span>
        </span>
        {liveId && <CrowdButton className="f51__back" crowd={crowd} muted={focusMode} onToggle={toggleFocus} />}
        <ElapsedTimer startedAt={startedAt.current} />
      </div>

      <EmoteSplash emote={focusMode ? null : emote} />
      <ChatOverlay message={focusMode ? null : chatMessage} />
      <CrowdOverlay crowd={crowd} current={players[player]} muted={focusMode} />

      {remote && !myTurn && (
        <div className="f51__remote-overlay">
          <p className="f51__remote-title">Au tour de {censorName(players[player])}…</p>
          <p className="f51__remote-sub">
            {oppLeft
              ? '⚠️ Déconnecté — il peut revenir avec le même lien'
              : `Fléchette ${Math.min(oppDart + 1, 3)}/3`}
          </p>
        </div>
      )}

      {/* Tableau des restes */}
      <div className="x01__scores">
        {players.map((name, i) => {
          const last = game.lastTurn[i];
          return (
            <div key={name} className={`x01__row${i === player ? ' x01__row--active' : ''}`}>
              <span className="x01__row-name">{censorName(name)}</span>
              <span className="x01__row-meta">
                moy. {threeDartAverage(game, i)}
                {last != null && (
                  <em className={last === 'BUST' ? 'x01__last x01__last--bust' : 'x01__last'}>
                    {last === 'BUST' ? 'BUST' : last === 0 ? '0' : `−${last}`}
                  </em>
                )}
              </span>
              <span className="x01__row-left">{game.remaining[i]}</span>
            </div>
          );
        })}
      </div>

      {/* Reste du joueur courant après le tour en cours */}
      <div className={`f51__display${displayClass}`}>
        <span className="f51__display-num">
          {preview.status === 'bust' ? remaining : preview.remaining}
        </span>
        <span className="f51__display-hint">
          {preview.status === 'bust'
            ? 'BUST ! le tour ne compte pas'
            : preview.status === 'checkout'
              ? `🎯 CHECKOUT ${remaining} !`
              : turnStarted
                ? `${censorName(players[player])} · −${preview.scored}`
                : `${censorName(players[player])} · à toi`}
        </span>
        {checkout && <span className="x01__checkout">{checkout.join(' · ')}</span>}
      </div>

      {inputMode === 'board' ? (
        <>
          <div className="f51__board-darts">
            {[0, 1, 2].map(i => (
              <span key={i} className={`f51__board-dart${boardDarts[i] ? ' f51__board-dart--filled' : ''}`}>
                {boardDarts[i] ? hitLabel(boardDarts[i]) : '·'}
              </span>
            ))}
          </div>
          <SvgBoard
            onHit={onBoardHit}
            darts={boardDarts}
            hints={checkout ? [checkoutNumber(checkout[0])] : []}
            interactive={!turnOver && myTurn}
          />
          <button
            className="f51__key f51__key--ok f51__key--confirm f51__key--ok-active"
            onClick={confirm}
          >
            {preview.status === 'bust'
              ? '✓ BUST — JOUEUR SUIVANT'
              : preview.status === 'checkout'
                ? '✓ VALIDER LE CHECKOUT'
                : `✓ VALIDER ${preview.scored > 0 ? preview.scored : ''}`}
          </button>
        </>
      ) : (
        <div className="f51__pad">
          {[7, 8, 9, 4, 5, 6, 1, 2, 3].map(d => (
            <button key={d} className="f51__key" onClick={() => pressDigit(String(d))}>
              {d}
            </button>
          ))}
          <button className="f51__key f51__key--back" onClick={pressBack}>⌫</button>
          <button className="f51__key" onClick={() => pressDigit('0')}>0</button>
          <button className="f51__key f51__key--ok f51__key--ok-active" onClick={confirm}>
            ✓
          </button>
        </div>
      )}

      {!remote && (
        <button className="f51__input-toggle" onClick={toggleInputMode}>
          {inputMode === 'board' ? '⌨️ Saisie clavier' : '🎯 Saisie sur cible'}
        </button>
      )}

      <button
        className="f51__undo"
        onClick={undo}
        disabled={remote ? boardDarts.length === 0 : history.length === 0 && !turnStarted}
      >
        ⟲ Annuler
      </button>
    </div>
  );
}
