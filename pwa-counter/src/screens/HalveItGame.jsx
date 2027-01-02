import { useState, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  HALVEIT_SEQUENCES, roundLabel, initialHalveItState, scoreRound, leader,
} from '../modes/halveIt.js';
import { BULL } from '../../../shared/ui/board.js';
import { postGame } from '../postGame.js';
import { turnsOf } from '../turnLog.js';
import ExitConfirmModal from './ExitConfirmModal.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import ElapsedTimer from '../components/ElapsedTimer.jsx';
import SvgBoard from '../components/SvgBoard.jsx';
import EmoteSplash from '../components/EmoteSplash.jsx';
import RemoteBar from '../components/RemoteBar.jsx';
import CrowdButton from '../components/CrowdButton.jsx';
import CrowdOverlay from '../components/CrowdOverlay.jsx';
import WinEffect from '../components/WinEffect.jsx';
import Tribunes from '../components/Tribunes.jsx';
import { pseudo } from '../names.js';
import { useTable } from '../useTable.js';
import './HalveItGame.css';

function boardHighlight(target) {
  if (target === 'doubles') return { highlightRing: 'D' };
  if (target === 'triples') return { highlightRing: 'T' };
  return { highlightTarget: target === 'bull' ? BULL : target };
}

export default function HalveItGame() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const players = state?.players ?? ['Joueur 1', 'Joueur 2'];
  const isSeqShort = state?.variant === 'short';
  // Séquence déterministe par variante — rien d'aléatoire à synchroniser en
  // remote, la variante transite par les options du match.
  const sequence = HALVEIT_SEQUENCES[isSeqShort ? 'short' : 'standard'];
  const liveId = state?.liveId ?? null;
  const remote = state?.remote ?? false;

  const [game, setGame] = useState(() => initialHalveItState(players, sequence));
  const [input, setInput] = useState('');
  const [phase, setPhase] = useState('playing'); // 'playing' | 'finished'
  const [showExit, setShowExit] = useState(false);
  // les tables d'avant — undo traverses confirmed turns too
  const [history, setHistory] = useState([]);
  const startedAt = useRef(state?.startedAt ?? Date.now());

  const table = { game, phase };
  const { emit, emote, chatMessage, crowd, myTurn, leave, regroup, again, voices, bar } = useTable(state, {
    players,
    current: players[game.currentPlayer],
    table,
    history,
    finished: phase === 'finished',
    load(t, past) {
      setGame(t.game);
      setPhase(t.phase);
      setHistory(past);
      setInput('');
    },
  });
  const [focusMode, setFocusMode] = useState(false);
  function toggleFocus() {
    setFocusMode(f => {
      emit({ event: 'DND', enabled: !f });
      return !f;
    });
  }

  const player = game.currentPlayer;
  const target = sequence[game.currentRound];
  const points = parseInt(input, 10) || 0;
  const willHalve = input !== '' && points === 0;
  const currentScore = game.scores[player];

  function pressDigit(d) {
    if (!myTurn) return;
    setInput(prev => {
      const next = prev + d;
      return parseInt(next, 10) > 180 ? prev : next;
    });
  }

  function pressBack() {
    setInput(prev => prev.slice(0, -1));
  }

  function confirm() {
    if (!myTurn) return;
    setHistory(h => [...h, table]);
    const scored = scoreRound(game, player, points);
    emit({
      event: 'SCORE_UPDATED',
      scores: Object.fromEntries(players.map((n, i) => [n, scored.scores[i]])),
      round: scored.currentRound + 1,
    });
    if (scored.finished) {
      const win = leader(scored);
      emit({ event: 'MATCH_FINISHED', winner: win !== null ? players[win] : null });
      postGame({
        mode: 'HalveIt',
        variant: isSeqShort ? 'Short' : 'Standard',
        players, scores: scored.scores,
        winner: win !== null ? players[win] : '',
        startedAt: startedAt.current,
        isCasual: true,
        liveId,
        id: state?.gameId,
        extra: { turns: turnsOf('halveIt', [...history, table], scored) },
      });
    } else {
      emit({ event: 'TURN_CHANGED', player: players[scored.currentPlayer], round: scored.currentRound + 1 });
    }
    setGame(scored);
    setPhase(scored.finished ? 'finished' : 'playing');
    setInput('');
  }

  function undo() {
    if (!history.length) return;
    const prev = history[history.length - 1];
    const back = players[prev.game.currentPlayer];
    emit({ event: 'MOMENT', kind: 'undo', player: back });
    emit({
      event: 'SCORE_UPDATED',
      scores: Object.fromEntries(players.map((n, i) => [n, prev.game.scores[i]])),
      round: prev.game.currentRound + 1,
    });
    emit({ event: 'TURN_CHANGED', player: back, round: prev.game.currentRound + 1 });
    setGame(prev.game);
    setHistory(h => h.slice(0, -1));
    setInput('');
  }

  // ── Finished screen
  if (phase === 'finished') {
    const win = leader(game);
    const ranked = players
      .map((name, i) => ({ name, score: game.scores[i] }))
      .sort((a, b) => b.score - a.score);
    return (
      <div className="hi hi--finished">
        {win !== null && <WinEffect winner={players[win]} />}
        <p className="hi__fin-eyebrow">FIN DE PARTIE</p>
        <div className="hi__podium">
          {ranked.map((r, rank) => (
            <div key={r.name} className={`hi__podium-row${rank === 0 ? ' hi__podium-row--first' : ''}`}>
              <span className="hi__podium-rank">#{rank + 1}</span>
              <span className="hi__podium-name">{pseudo(r.name)}</span>
              <span className="hi__podium-pts">{r.score} pts</span>
            </div>
          ))}
          {win === null && <p className="hi__podium-tie">Égalité !</p>}
        </div>
        <Tribunes liveId={liveId} />
        <div className="hi__fin-actions">
          <button
            className="hi__btn hi__btn--secondary"
            onClick={() => navigate('/setup', { state: { mode: 'halveIt', isCasual: true, variant: state?.variant, again } })}
          >
            REJOUER
          </button>
          <button className="hi__btn hi__btn--primary" onClick={() => navigate('/', { state: { again } })}>
            {again ? 'AUTRE JEU' : 'ACCUEIL'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="hi" style={{ '--players': players.length }}>
      <ExitConfirmModal
        open={showExit}
        remote={remote}
        onRegroup={regroup}
        onConfirm={leave}
        onCancel={() => setShowExit(false)}
      />

      <EmoteSplash emote={focusMode ? null : emote} />
      <CrowdOverlay crowd={crowd} message={chatMessage} current={players[player]} muted={focusMode} />

      <div className="hi__header">
        <button className="hi__back" onClick={() => setShowExit(true)}>←</button>
        {liveId && <CrowdButton className="hi__back" crowd={crowd} current={players[player]} authors={voices} muted={focusMode} onToggle={toggleFocus} emit={emit} />}
        <div className="hi__round-badge">
          R<span className="hi__round-num">{game.currentRound + 1}</span>
          <span className="hi__round-sep">/</span>
          {sequence.length}
        </div>
        <ElapsedTimer startedAt={startedAt.current} />
        <RemoteBar {...bar} />
      </div>
      <div className="hi__target">
        <div className="hi__target-ring">
          <span className="hi__target-num">{roundLabel(target)}</span>
        </div>
        <p className="hi__target-label">CIBLE</p>
      </div>

      {/* Vue tablette : la zone du round, montrée sur la cible. */}
      <div className="hi__board">
        <SvgBoard interactive={false} {...boardHighlight(target)} />
      </div>

      {/* Current player */}
      <div className="hi__player">
        <Fit className="hi__player-name">{pseudo(players[player])}</Fit>
        <span className="hi__player-total">{currentScore} pts</span>
      </div>

      {/* Score table — remontée sous le joueur courant et scrollable, pour voir
          le score de tous les joueurs à chaque instant (comme le 51). */}
      <div className="hi__scores">
        {players.map((name, i) => (
          <div key={name} className={`hi__row${i === player ? ' hi__row--active' : ''}`}>
            <Fit className="hi__row-name">{pseudo(name)}</Fit>
            <span className="hi__row-val">{game.scores[i]}</span>
          </div>
        ))}
      </div>

      {/* Score entry display */}
      <div className={`hi__display${willHalve ? ' hi__display--halve' : points > 0 ? ' hi__display--ok' : ''}`}>
        <span className="hi__display-num">{input || '0'}</span>
        <span className="hi__display-hint">
          {willHalve
            ? `0 point → total divisé par 2 (${Math.floor(currentScore / 2)})`
            : points > 0
              ? `+${points} pts`
              : 'points marqués ce tour'}
        </span>
      </div>

      {/* Numpad */}
      <div className="hi__pad">
        {[7, 8, 9, 4, 5, 6, 1, 2, 3].map(d => (
          <button key={d} className="hi__key" onClick={() => pressDigit(String(d))} disabled={!myTurn}>
            {d}
          </button>
        ))}
        <button className="hi__key hi__key--back" onClick={pressBack} disabled={!myTurn}>⌫</button>
        <button className="hi__key" onClick={() => pressDigit('0')} disabled={!myTurn}>0</button>
        <button
          className={`hi__key hi__key--ok${input !== '' ? ' hi__key--ok-active' : ''}`}
          onClick={confirm}
          disabled={input === '' || !myTurn}
        >
          ✓
        </button>
      </div>

      <button className="hi__undo" onClick={undo} disabled={history.length === 0}>⟲ Annuler</button>
    </div>
  );
}
