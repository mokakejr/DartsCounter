import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  initialFiftyOneState, scoreTurn, nextPlayer, closingNumbers, FIFTY_ONE_TARGET,
} from '../modes/fiftyOne.js';
import { hitPoints, hitLabel } from '../../../shared/ui/board.js';
import { apiPost } from '../api/client.js';
import { postGame } from '../postGame.js';
import ExitConfirmModal from './ExitConfirmModal.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import ElapsedTimer from '../components/ElapsedTimer.jsx';
import SvgBoard from '../components/SvgBoard.jsx';
import VictoryOverlay from '../components/VictoryOverlay.jsx';
import EmoteSplash from '../components/EmoteSplash.jsx';
import RemoteBar from '../components/RemoteBar.jsx';
import CrowdButton from '../components/CrowdButton.jsx';
import CrowdOverlay from '../components/CrowdOverlay.jsx';
import Tribunes from '../components/Tribunes.jsx';
import { clearResume, loadResume, saveResume } from '../resume.js';
import { pseudo } from '../names.js';
import { useAutoPass, useTable } from '../useTable.js';
import './FiftyOneGame.css';

// Dart-Wheel par défaut (Epic 4.1) — le numpad reste dispo via le toggle.
const INPUT_MODE_KEY = 'dartsInputMode';

export default function FiftyOneGame() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const players = state?.players ?? ['J1', 'J2'];
  const isCasual = state?.isCasual ?? false;
  const liveId = state?.liveId ?? null;
  const remote = state?.remote ?? false;
  // Essai de tournoi (score-attack solo) : le score = nb de flechettes.
  const tournament = state?.tournament ?? null;
  const [attemptResult, setAttemptResult] = useState(null);

  // Reprise apres reload accidentel (hors remote : l'etat y est resynchro
  // par le serveur via STATE, et le tour adverse ne doit pas etre ecrase).
  const resume = (state?.remote ?? false) ? null : loadResume('/51', players);
  const [game, setGame] = useState(() => resume?.game ?? initialFiftyOneState(players));
  const [input, setInput] = useState('');
  const [boardDarts, setBoardDarts] = useState(resume?.boardDarts ?? []); // [{value, ring}] du tour
  const [ownInput, setOwnInput] = useState(() => localStorage.getItem(INPUT_MODE_KEY) || 'board');
  const [phase, setPhase] = useState('playing'); // 'playing' | 'finished'
  const [showExit, setShowExit] = useState(false);
  // les tables d'avant chaque tour validé — undo traverses confirmed turns too
  const [history, setHistory] = useState([]);
  const startedAt = useRef(state?.startedAt ?? Date.now());
  // Fléchettes réellement lancées par joueur — alimente extra.darts (XP Ferveur).
  const dartsThrown = useRef(Object.fromEntries(players.map(p => [p, 0])));

  const table = { game, boardDarts, phase };
  const { emit, emote, chatMessage, crowd, myTurn, leave, again, voices, bar } = useTable(state, {
    players,
    current: players[game.currentPlayer],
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
      saveResume('/51', players, { game, boardDarts , nav: state });
    }
  }, [game, boardDarts]); // eslint-disable-line react-hooks/exhaustive-deps

  const player = game.currentPlayer;
  const boardTotal = boardDarts.reduce((s, d) => s + hitPoints(d), 0);
  const turnTotal = inputMode === 'board' ? boardTotal : parseInt(input, 10) || 0;
  const divisible = turnTotal > 0 && turnTotal % 5 === 0;
  const fivesScored = divisible ? turnTotal / 5 : 0;
  const currentFives = game.fives[player];
  const wouldBust = divisible && currentFives + fivesScored > FIFTY_ONE_TARGET;
  const validScore = divisible && !wouldBust;
  // Vue tablette : quoi viser avec la dernière fléchette.
  const aim = inputMode === 'board' && boardDarts.length === 2 ? closingNumbers(boardTotal, currentFives) : [];

  function pressDigit(d) {
    setInput(prev => {
      const next = prev + d;
      return parseInt(next, 10) > 180 ? prev : next;
    });
  }

  function pressBack() {
    setInput(prev => prev.slice(0, -1));
  }

  const RING_MULT = { S: 1, D: 2, T: 3, BULL: 1, DBULL: 2, MISS: 0 };

  function onBoardHit(hit) {
    if (phase !== 'playing' || boardDarts.length >= 3 || !myTurn) return;
    emit({
      event: 'DART_THROWN',
      player: players[player],
      dart_index: boardDarts.length,
      score_hit: { multiplier: RING_MULT[hit.ring] ?? 0, zone: hit.value },
    });
    setBoardDarts(prev => [...prev, hit]);
  }

  function toggleInputMode() {
    const next = inputMode === 'board' ? 'pad' : 'board';
    localStorage.setItem(INPUT_MODE_KEY, next);
    setOwnInput(next);
    setInput('');
    setBoardDarts([]);
  }

  function confirm() {
    if (!myTurn) return;
    setHistory(h => [...h, table]);
    // Le nombre de fléchettes réellement lancées nourrit la Ferveur (XP).
    dartsThrown.current[players[player]] += inputMode === 'board' ? boardDarts.length : 3;
    // Invalid score (not multiple of 5, or bust) → pass turn with 0
    const scored = scoreTurn(game, player, validScore ? turnTotal : 0);
    emit({
      event: 'SCORE_UPDATED',
      scores: Object.fromEntries(players.map((n, i) => [n, scored.fives[i]])),
    });
    if (scored.winner !== null) {
      if (tournament) {
        const value = dartsThrown.current[tournament.player] ?? 0;
        apiPost(`/tournaments/${tournament.id}/attempts/submit`, {
          name: tournament.player,
          value,
        })
          .then(() => setAttemptResult({ ok: true, value }))
          .catch(() => setAttemptResult({ ok: false, value }));
      }
      emit({ event: 'MATCH_FINISHED', winner: players[scored.winner] });
      postGame({
        mode: 'FiftyOne', variant: 'Normal',
        players, scores: players.map((_, i) => scored.fives[i]),
        winner: players[scored.winner],
        startedAt: startedAt.current,
        isCasual,
        liveId,
        id: state?.gameId,
        extra: { darts: dartsThrown.current },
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
    // En mode cible, retirer d'abord la dernière fléchette du tour en cours.
    if (inputMode === 'board' && boardDarts.length > 0) {
      setBoardDarts(prev => prev.slice(0, -1));
      emit({ event: 'MOMENT', kind: 'undo', player: players[player] });
      return;
    }
    if (!history.length) return;
    const prev = history[history.length - 1];
    const back = players[prev.game.currentPlayer];
    emit({ event: 'MOMENT', kind: 'undo', player: back });
    emit({
      event: 'SCORE_UPDATED',
      scores: Object.fromEntries(players.map((n, i) => [n, prev.game.fives[i]])),
    });
    emit({ event: 'TURN_CHANGED', player: back });
    setGame(prev.game);
    setHistory(h => h.slice(0, -1));
    setInput('');
    setBoardDarts(prev.boardDarts.slice(0, -1)); // la dernière fléchette seulement
  }

  // Le tour passe tout seul à distance, sauf celui qui gagne.
  const wins = validScore && currentFives + fivesScored === FIFTY_ONE_TARGET;
  const passing = remote && myTurn && phase === 'playing' && inputMode === 'board' && boardDarts.length === 3 && !wins;
  useAutoPass(passing, confirm);

  // ── Finished screen
  if (phase === 'finished') {
    const ranked = players
      .map((name, i) => ({ name, fives: game.fives[i] }))
      .sort((a, b) => b.fives - a.fives);
    return (
      <div className="f51 f51--finished">
        {game.winner !== null && (
          <VictoryOverlay
            winner={players[game.winner]}
            losers={players.filter((_, i) => i !== game.winner)}
            dartsThrown={dartsThrown.current[players[game.winner]] ?? 0}
          />
        )}
        <p className="f51__eyebrow">FIN DE PARTIE</p>
        <div className="f51__podium">
          {ranked.map((r, rank) => (
            <div key={r.name} className={`f51__podium-row${rank === 0 ? ' f51__podium-row--first' : ''}`}>
              <span className="f51__podium-rank">#{rank + 1}</span>
              <span className="f51__podium-name">{pseudo(r.name)}</span>
              <span className="f51__podium-pts">{r.fives} / {FIFTY_ONE_TARGET}</span>
            </div>
          ))}
        </div>
        {tournament && (
          <p className={attemptResult?.ok === false ? 'f51__attempt f51__attempt--err' : 'f51__attempt'}>
            {attemptResult == null
              ? 'Soumission de l\u2019essai\u2026'
              : attemptResult.ok
                ? `\u{1F3C6} Essai soumis : ${attemptResult.value} fl\u00e9chettes (${tournament.title})`
                : `Essai non soumis (r\u00e9seau ?) \u2014 ${attemptResult.value} fl\u00e9chettes`}
          </p>
        )}
        <Tribunes liveId={liveId} />
        <div className="f51__fin-actions">
          <button className="f51__btn f51__btn--secondary"
            onClick={() => navigate('/setup', { state: { mode: 'fiftyOne', again } })}>
            REJOUER
          </button>
          <button className="f51__btn f51__btn--primary" onClick={() => navigate('/')}>
            ACCUEIL
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="f51" style={{ '--players': players.length, '--list-rows': Math.ceil(players.length / 3) }}>
      <ExitConfirmModal
        open={showExit}
        remote={remote}
        onConfirm={leave}
        onCancel={() => setShowExit(false)}
      />
      <div className="f51__header">
        <button className="f51__back" onClick={() => setShowExit(true)}>←</button>
        <span className="f51__title">51</span>
        {liveId && <CrowdButton className="f51__back" crowd={crowd} current={players[player]} authors={voices} muted={focusMode} onToggle={toggleFocus} emit={emit} />}
        <ElapsedTimer startedAt={startedAt.current} />
        <RemoteBar {...bar} />
      </div>

      <EmoteSplash emote={focusMode ? null : emote} />
      <CrowdOverlay crowd={crowd} message={chatMessage} current={players[player]} muted={focusMode} />

      {/* Current player */}
      <div className="f51__player">
        <Fit className="f51__player-name">{pseudo(players[player])}</Fit>
        <span className="f51__player-sub">{currentFives} / {FIFTY_ONE_TARGET} cinqs</span>
      </div>

      {/* Progress table */}
      <div className="f51__scores">
        {players.map((name, i) => {
          const fives = game.fives[i];
          const pct = (fives / FIFTY_ONE_TARGET) * 100;
          return (
            <div key={name} className={`f51__row${i === player ? ' f51__row--active' : ''}`}>
              <Fit className="f51__row-name">{pseudo(name)}</Fit>
              <div className="f51__bar-track">
                <div className="f51__bar-fill" style={{ width: `${pct}%` }} />
              </div>
              <span className="f51__row-val">{fives}</span>
            </div>
          );
        })}
      </div>

      {/* Score display */}
      <div className={`f51__display${wouldBust ? ' f51__display--bust' : divisible && fivesScored > 0 ? ' f51__display--ok' : ''}`}>
        <span className="f51__display-num">
          {inputMode === 'board' ? turnTotal : (input || '0')}
        </span>
        <span className="f51__display-hint">
          {wouldBust
            ? 'BUST !'
            : divisible && fivesScored > 0
              ? `+${fivesScored} cinq${fivesScored > 1 ? 's' : ''}`
              : turnTotal > 0 && !divisible
                ? 'pas multiple de 5'
                : 'score du tour'}
        </span>
      </div>

      {inputMode === 'board' ? (
        <>
          {/* Dart-Wheel (Epic 4): two-tap, 3 fléchettes par tour */}
          <div className="f51__board-darts">
            {[0, 1, 2].map(i => (
              <span key={i} className={`f51__board-dart${boardDarts[i] ? ' f51__board-dart--filled' : ''}`}>
                {boardDarts[i] ? hitLabel(boardDarts[i]) : '·'}
              </span>
            ))}
          </div>
          <SvgBoard onHit={onBoardHit} darts={boardDarts} hints={aim} interactive={boardDarts.length < 3 && myTurn} />
          <p className="f51__aim">
            {aim.length > 0 && <>Pour valider&nbsp;: <b>{aim.join(' · ')}</b></>}
          </p>
          <button
            className={`f51__key f51__key--ok f51__key--confirm${validScore ? ' f51__key--ok-active' : ''}${passing ? ' passing' : ''}`}
            onClick={confirm}
            disabled={!myTurn}
          >
            ✓ VALIDER {turnTotal > 0 ? turnTotal : ''}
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
          <button
            className={`f51__key f51__key--ok${validScore ? ' f51__key--ok-active' : ''}`}
            onClick={confirm}
          >
            ✓
          </button>
        </div>
      )}

      {myTurn && (
        <button className="f51__input-toggle" onClick={toggleInputMode}>
          {inputMode === 'board' ? '⌨️ Saisie clavier' : '🎯 Saisie sur cible'}
        </button>
      )}

      {/* Undo — traverses confirmed turns too */}
      <button
        className="f51__undo"
        onClick={undo}
        disabled={history.length === 0 && boardDarts.length === 0}
      >
        ⟲ Annuler
      </button>
    </div>
  );
}
