import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  initialX01State, resolveDarts, resolveTotal, applyTurn, nextPlayer,
  pointsScored, threeDartAverage, suggestCheckout, OUT_LABEL,
} from '../modes/x01.js';
import { HANDICAP_START, knownRatings, startsFor } from '../modes/handicap.js';
import { ghostLeft, lead } from '../modes/ghost.js';
import { passTo, perPlayer, sidesOf, throwerOf, withTeams } from '../modes/teams.js';
import { BULL, hitLabel } from '../../../shared/ui/board.js';
import { postGame } from '../postGame.js';
import { turnsOf } from '../turnLog.js';
import { vibrate } from '../juice.js';
import { plural } from '../watch/labels.js';
import ExitConfirmModal from './ExitConfirmModal.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import ElapsedTimer from '../components/ElapsedTimer.jsx';
import SvgBoard from '../components/SvgBoard.jsx';
import TeamHead from '../components/TeamHead.jsx';
import VictoryOverlay from '../components/VictoryOverlay.jsx';
import EmoteSplash from '../components/EmoteSplash.jsx';
import RemoteBar from '../components/RemoteBar.jsx';
import CrowdButton from '../components/CrowdButton.jsx';
import CrowdOverlay from '../components/CrowdOverlay.jsx';
import Tribunes from '../components/Tribunes.jsx';
import { clearResume, loadResume, saveResume } from '../resume.js';
import { pseudo, teamName } from '../names.js';
import { useAutoPass, useTable } from '../useTable.js';
import './FiftyOneGame.css';
import './X01Game.css';
import '../components/Ghost.css';

// 301 / 501 / Handicap — un seul écran, le départ vient de la route.
// Même squelette que FiftyOneGame : Dart-Wheel par défaut, clavier en
// option, live/remote, reprise après reload.
const INPUT_MODE_KEY = 'dartsInputMode';
const RING_MULT = { S: 1, D: 2, T: 3, BULL: 1, DBULL: 2, MISS: 0 };
const HANDICAP_LABEL = { light: 'Léger', normal: 'Normal', heavy: 'Costaud' };

// 'T20' → 20, 'BULL' → 25 : le secteur à cercler sur la cible.
const checkoutNumber = label => (label === 'BULL' ? BULL : Number(label.replace(/\D/g, '')));

export default function X01Game() {
  const { state, pathname } = useLocation();
  const navigate = useNavigate();
  const handicap = pathname === '/handicap';
  const route = handicap || pathname === '/301' ? pathname : '/501';
  const start = handicap ? HANDICAP_START : route === '/301' ? 301 : 501;
  const title = handicap ? 'Handicap' : String(start);
  const modeId = handicap ? 'handicap' : `x${start}`;
  const outRule = handicap || state?.variant === 'single' ? 'single' : 'double';
  const players = state?.players ?? ['J1', 'J2'];
  const solo = players.length === 1;
  const ghost = solo ? state?.ghost ?? null : null;
  const teams = !!state?.teams && players.length === 4; // le jeu ne voit que deux camps
  const sides = teams ? sidesOf(players) : players.map(p => [p]);
  const seats = teams ? sides.map(teamName) : players;
  const isCasual = solo || handicap || (state?.isCasual ?? false);
  const liveId = state?.liveId ?? null;
  const remote = state?.remote ?? false;

  const resume = remote ? null : loadResume(route, players);
  const [game, setGame] = useState(() => resume?.game ?? (teams ? withTeams(initialX01State(seats, start, outRule)) : initialX01State(
    players, start, outRule,
    handicap ? state?.starts ?? startsFor(players, knownRatings(), state?.variant) : undefined,
  )));
  const [input, setInput] = useState('');
  const [boardDarts, setBoardDarts] = useState(resume?.boardDarts ?? []); // [{value, ring}] du tour
  const [ownInput, setOwnInput] = useState(() => localStorage.getItem(INPUT_MODE_KEY) || 'board');
  const [phase, setPhase] = useState('playing'); // 'playing' | 'finished'
  const [showExit, setShowExit] = useState(false);
  const [history, setHistory] = useState([]); // les tables d'avant chaque tour validé
  const startedAt = useRef(state?.startedAt ?? Date.now());
  const [endedAt, setEndedAt] = useState(null);

  const table = { game, boardDarts, phase };
  const { emit, emote, chatMessage, crowd, myTurn, leave, regroup, again, voices, bar } = useTable(state, {
    players,
    current: throwerOf(players, game),
    table,
    history,
    finished: phase === 'finished',
    load(t, past) {
      setGame(t.game);
      setBoardDarts(t.boardDarts);
      setPhase(t.phase);
      setHistory(past);
      setInput('');
    },
  });
  // Quelqu'un joue ailleurs : on regarde ses fléchettes tomber sur la cible.
  const inputMode = myTurn ? ownInput : 'board';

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
  const thrower = throwerOf(players, game);
  const average = i => String(threeDartAverage(game, i)).replace('.', ',');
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
      player: thrower,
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
    setOwnInput(next);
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
    setHistory(h => [...h, table]);
    const scored = applyTurn(game, player, result);
    emit({
      event: 'SCORE_UPDATED',
      scores: Object.fromEntries(players.map((n, i) => [n, perPlayer(players, scored.remaining, teams)[i]])),
      detail: {
        kind: 'x01',
        start,
        starts: perPlayer(players, game.starts, teams),
        darts: Object.fromEntries(players.map((n, i) => [n, perPlayer(players, scored.darts, teams)[i]])),
      },
    });
    if (scored.winner !== null) {
      emit({ event: 'MATCH_FINISHED', winner: thrower, ...(teams && { winners: sides[scored.winner] }) });
      postGame({
        mode: title,
        variant: handicap ? HANDICAP_LABEL[state?.variant] ?? 'Normal' : OUT_LABEL[outRule],
        players,
        scores: perPlayer(players, pointsScored(scored), teams),
        winner: thrower,
        startedAt: startedAt.current,
        isCasual,
        liveId,
        id: state?.gameId,
        extra: teams ? {
          teams: sides,
          darts: Object.fromEntries(players.map((n, i) => [n, Math.round(scored.darts[i % 2] / 2)])),
          checkout: result.scored,
        } : {
          darts: Object.fromEntries(players.map((n, i) => [n, scored.darts[i]])),
          averages: Object.fromEntries(players.map((n, i) => [n, threeDartAverage(scored, i)])),
          checkout: result.scored,
          ...(handicap && { starts: game.starts }),
          turns: turnsOf('x01', [...history, table], scored),
          ...(ghost && { ghost: { name: ghost.name, darts: ghost.darts } }),
        },
      });
      setGame(scored);
      setPhase('finished');
      setEndedAt(Date.now());
    } else {
      const nxt = teams ? passTo(scored, 1 - player) : nextPlayer(scored);
      emit({ event: 'TURN_CHANGED', player: throwerOf(players, nxt) });
      setGame(nxt);
    }
    setInput('');
    setBoardDarts([]);
  }

  function undo() {
    if (inputMode === 'board' && boardDarts.length > 0) {
      setBoardDarts(prev => prev.slice(0, -1));
      emit({ event: 'MOMENT', kind: 'undo', player: thrower });
      return;
    }
    if (inputMode === 'pad' && input) {
      setInput('');
      return;
    }
    if (!history.length) return;
    const prev = history[history.length - 1];
    const back = throwerOf(players, prev.game);
    emit({ event: 'MOMENT', kind: 'undo', player: back });
    emit({
      event: 'SCORE_UPDATED',
      scores: Object.fromEntries(players.map((n, i) => [n, perPlayer(players, prev.game.remaining, teams)[i]])),
      detail: {
        kind: 'x01',
        start,
        starts: perPlayer(players, game.starts, teams),
        darts: Object.fromEntries(players.map((n, i) => [n, perPlayer(players, prev.game.darts, teams)[i]])),
      },
    });
    emit({ event: 'TURN_CHANGED', player: back });
    setGame(prev.game);
    setBoardDarts(prev.boardDarts.slice(0, -1)); // la dernière fléchette seulement
    setHistory(h => h.slice(0, -1));
  }

  // Le tour passe tout seul à distance, sauf celui qui gagne.
  const passing = remote && myTurn && phase === 'playing' && turnOver && preview.status !== 'checkout';
  useAutoPass(passing, confirm);

  // Le fantôme joue le même tour : on compare une fois les fléchettes du tour lancées.
  const ghostName = ghost && (ghost.name === players[0] ? 'ton fantôme' : `le fantôme de ${pseudo(ghost.name)}`);
  const turn = game.turns ?? 0;
  const gap = ghost && lead(ghost, start, turnStarted ? turn + 1 : turn, turnStarted ? preview.remaining : remaining);

  // ── Écran de fin
  if (phase === 'finished' && solo) {
    const [seconds, darts] = [Math.round((endedAt - startedAt.current) / 1000), game.darts[0]];
    const gap = ghost && ghost.darts - darts;
    return (
      <div className="f51 f51--finished">
        <p className="f51__eyebrow">{start} en solo</p>
        <div className="x01__solo">
          <b>{darts}</b>
          <span>fléchettes</span>
          <p>{pseudo(players[0])}, moyenne {average(0)}, en {Math.floor(seconds / 60)} min {String(seconds % 60).padStart(2, '0')}</p>
          {ghost && <p className={`ghost-end${gap > 0 ? ' ghost-end--won' : ''}`}>{gap > 0 ? `Tu bats ${ghostName}` : gap < 0 ? `${ghostName} reste devant` : `À égalité avec ${ghostName}`}</p>}
          {ghost && gap !== 0 && <p>{plural(Math.abs(gap), 'fléchette')} de {gap > 0 ? 'moins' : 'plus'}</p>}
        </div>
        <div className="f51__fin-actions">
          <button className="f51__btn f51__btn--secondary" onClick={() => navigate('/setup', { state: { mode: modeId } })}>REJOUER</button>
          <button className="f51__btn f51__btn--primary" onClick={() => navigate('/')}>ACCUEIL</button>
        </div>
      </div>
    );
  }
  if (phase === 'finished') {
    const ranked = seats
      .map((name, i) => ({ name, i, left: game.remaining[i] }))
      .sort((a, b) => (a.i === game.winner ? -1 : b.i === game.winner ? 1 : a.left - b.left));
    return (
      <div className="f51 f51--finished">
        {game.winner !== null && (
          <VictoryOverlay
            winner={seats[game.winner]}
            losers={seats.filter((_, i) => i !== game.winner)}
            dartsThrown={game.darts[game.winner] ?? 0}
          />
        )}
        <p className="f51__eyebrow">FIN DE PARTIE · {title}</p>
        <div className="f51__podium">
          {ranked.map((r, rank) => (
            <div key={r.name} className={`f51__podium-row${rank === 0 ? ' f51__podium-row--first' : ''}`}>
              <span className="f51__podium-rank">#{rank + 1}</span>
              <span className="f51__podium-name">
                {pseudo(r.name)}
                <span className="x01__podium-avg">moy. {average(r.i)} · {game.darts[r.i]} fl.</span>
              </span>
              <span className="f51__podium-pts">{r.left === 0 ? '✓' : `reste ${r.left}`}</span>
            </div>
          ))}
        </div>
        <Tribunes liveId={liveId} />
        <div className="f51__fin-actions">
          <button className="f51__btn f51__btn--secondary"
            onClick={() => navigate('/setup', { state: { mode: modeId, variant: handicap ? state?.variant : outRule, isCasual, again } })}>
            REJOUER
          </button>
          <button className="f51__btn f51__btn--primary" onClick={() => navigate('/', { state: { again } })}>
            {again ? 'AUTRE JEU' : 'ACCUEIL'}
          </button>
        </div>
      </div>
    );
  }

  const displayClass = preview.status === 'bust'
    ? ' f51__display--bust'
    : preview.status === 'checkout' ? ' f51__display--ok' : '';

  return (
    <div className="f51 x01" style={{ '--players': seats.length + (ghost ? 1 : 0), '--list-rows': Math.ceil(seats.length / 3) }}>
      <ExitConfirmModal
        open={showExit}
        remote={remote}
        onRegroup={regroup}
        onConfirm={leave}
        onCancel={() => setShowExit(false)}
      />
      <div className="f51__header">
        <button className="f51__back" onClick={() => setShowExit(true)}>←</button>
        <span className="f51__title">
          {title}
          <span className="x01__rule">{outRule === 'double' ? 'DOUBLE OUT' : 'SIMPLE OUT'}</span>
        </span>
        {liveId && <CrowdButton className="f51__back" crowd={crowd} current={thrower} authors={voices} muted={focusMode} onToggle={toggleFocus} emit={emit} />}
        <ElapsedTimer startedAt={startedAt.current} />
        <RemoteBar {...bar} />
      </div>

      <EmoteSplash emote={focusMode ? null : emote} />
      <CrowdOverlay crowd={crowd} message={chatMessage} current={thrower} muted={focusMode} />

      {/* Tableau des restes */}
      <div className="x01__scores">
        {seats.map((name, i) => {
          const last = game.lastTurn[i];
          return (
            <div key={name} className={`x01__row${teams ? ' x01__row--team' : ''}${i === player ? ' x01__row--active' : ''}${ghost ? ' ghosted' : ''}`} style={ghost ? { '--run': 1 - remaining / start } : undefined}>
              {teams
                ? <span className="x01__row-name"><TeamHead toward="right" side={sides[i]} at={i} thrower={thrower} /></span>
                : <Fit className="x01__row-name">{pseudo(name)}</Fit>}
              <span className="x01__row-meta">
                moy. {average(i)}{ghost && `, ${plural(game.darts[0], 'fléchette')}`}
                {last != null && (
                  <em className={last === 'BUST' ? 'x01__last x01__last--bust' : 'x01__last'}>
                    {last === 'BUST' ? 'BUST' : last === 0 ? '0' : `−${last}`}
                  </em>
                )}
              </span>
              <span className="x01__row-left">{solo && !ghost ? <>{game.darts[0]}<small>fléchettes</small></> : game.remaining[i]}</span>
            </div>
          );
        })}
        {ghost && (
          <div className="x01__row ghosted ghosted--him" style={{ '--run': 1 - ghostLeft(ghost, start, turn) / start }}>
            <Fit className="x01__row-name">{ghost.name === players[0] ? 'Ton fantôme' : `Fantôme de ${pseudo(ghost.name)}`}</Fit>
            <span className="x01__row-meta">{plural(ghost.darts, 'fléchette')}, le {new Date(ghost.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</span>
            <span className="x01__row-left">{ghostLeft(ghost, start, turn)}</span>
          </div>
        )}
      </div>

      {/* Reste du joueur courant après le tour en cours */}
      <div className={`f51__display${displayClass}`}>
        <span className="f51__display-num">
          {preview.status === 'bust' ? remaining : preview.remaining}
        </span>
        <span className="f51__display-hint">
          {ghost && preview.status === 'open' && (turn > 0 || turnStarted)
            ? <span className={`ghost-gap ghost-gap--${gap > 0 ? 'ahead' : gap < 0 ? 'behind' : 'level'}`}>{gap === 0 ? 'À égalité avec le fantôme' : `${plural(Math.abs(gap), 'point')} ${gap > 0 ? 'devant' : 'derrière'} le fantôme`}</span>
            : preview.status === 'bust'
            ? 'BUST ! le tour ne compte pas'
            : preview.status === 'checkout'
              ? `🎯 CHECKOUT ${remaining} !`
              : turnStarted
                ? `${pseudo(thrower)} · −${preview.scored}`
                : `${pseudo(thrower)}${myTurn ? ' · à toi' : ''}`}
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
            className={`f51__key f51__key--ok f51__key--confirm f51__key--ok-active${passing ? ' passing' : ''}`}
            onClick={confirm}
            disabled={!myTurn}
          >
            {preview.status === 'bust'
              ? `✓ BUST — ${solo ? 'TOUR' : 'JOUEUR'} SUIVANT`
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

      {myTurn && (
        <button className="f51__input-toggle" onClick={toggleInputMode}>
          {inputMode === 'board' ? '⌨️ Saisie clavier' : '🎯 Saisie sur cible'}
        </button>
      )}

      <button
        className="f51__undo"
        onClick={undo}
        disabled={history.length === 0 && !turnStarted}
      >
        ⟲ Annuler
      </button>
    </div>
  );
}
