import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  initialMexicainState, drawTargets, currentTarget, currentPlayerIndex, scoreToBeat,
  scoreTurn, turnPoints, eliminationScores, podium, isBullTarget, targetLabel, MEX_LIVES,
} from '../modes/mexicain.js';
import { postGame } from '../postGame.js';
import ExitConfirmModal from './ExitConfirmModal.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import ElapsedTimer from '../components/ElapsedTimer.jsx';
import SvgBoard from '../components/SvgBoard.jsx';
import VictoryOverlay from '../components/VictoryOverlay.jsx';
import EmoteSplash from '../components/EmoteSplash.jsx';
import CrowdButton from '../components/CrowdButton.jsx';
import CrowdOverlay from '../components/CrowdOverlay.jsx';
import Tribunes from '../components/Tribunes.jsx';
import { PapelPicado } from '../../../shared/ui/MuertosDecor.jsx';
import useTargetSpin from '../components/useTargetSpin.js';
import { useLiveMatch } from '../useLiveMatch.js';
import { clearResume, loadResume, saveResume } from '../resume.js';
import { bigHit, smallHit } from '../juice.js';
import { pseudo } from '../names.js';
import './ShanghaiGame.css';
import './MexicainGame.css';

const ZONES = [
  { zone: 0, label: 'MISS' },
  { zone: 1, label: '×1' },
  { zone: 2, label: '×2' },
  { zone: 3, label: '×3' },
];
const BULL_ZONES = [
  { zone: 0, label: 'MISS' },
  { zone: 1, label: 'BULL' },
  { zone: 2, label: 'D-BULL' },
];

function playElimination() {
  new Audio('/sounds/mexicain-ciao.wav').play().catch(() => {});
}

// L'état complet part dans le detail à chaque tour (comme Killer) : l'écran
// adverse et le resync STATE l'appliquent tel quel. `target` sert aux gradins.
function mexDetail(s) {
  return {
    kind: 'mexicain',
    players: s.players,
    round: s.round,
    starter: s.starter,
    order: s.order,
    turn: s.turn,
    roundScores: s.roundScores,
    eliminationOrder: s.eliminationOrder,
    rounds: s.rounds,
    lastRound: s.lastRound,
    finished: s.finished,
    winner: s.winner,
    target: currentTarget(s),
  };
}

const livesMap = s => Object.fromEntries(s.players.map(p => [p.name, p.lives]));

// Fléchettes lancées par joueur (XP Ferveur) : 3 par manche jouée.
function dartsByPlayer(s) {
  const darts = Object.fromEntries(s.players.map(p => [p.name, 0]));
  for (const r of s.rounds) for (const name of Object.keys(r.scores)) darts[name] += 3;
  return darts;
}

export default function MexicainGame() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const players = state?.players ?? ['Joueur 1', 'Joueur 2'];
  const isCasual = state?.isCasual ?? false;
  const liveId = state?.liveId ?? null;
  // Remote (Epic 13): chaque client ne saisit que ses propres tours, l'état
  // adverse arrive par les deltas WS.
  const remote = state?.remote ?? false;
  const me = state?.me ?? null;

  // Cibles tirées UNE fois par partie : persistées avec la reprise, et à
  // distance fournies par le créateur du match (mêmes chiffres partout).
  const resume = remote ? null : loadResume('/mexicain', players);
  const [game, setGame] = useState(() =>
    resume?.game ?? initialMexicainState(players, state?.targets ?? drawTargets())
  );
  const [darts, setDarts] = useState(resume?.darts ?? []); // zones du tour en cours
  // 'playing' | 'turn-done' | 'recap' (fin de manche) | 'finished'
  const [phase, setPhase] = useState(resume?.phase === 'turn-done' ? 'turn-done' : 'playing');
  const [showExit, setShowExit] = useState(false);
  const [history, setHistory] = useState([]); // [{game, darts, phase}] — undo local
  const startedAt = useRef(Date.now());
  const [oppDart, setOppDart] = useState(0);
  const [oppLeft, setOppLeft] = useState(false);
  const [remoteAborted, setRemoteAborted] = useState(false);

  function applyDetail(d) {
    setGame(g => ({
      ...g,
      players: d.players ?? g.players,
      round: d.round ?? g.round,
      starter: d.starter ?? g.starter,
      order: d.order ?? g.order,
      turn: d.turn ?? g.turn,
      roundScores: d.roundScores ?? g.roundScores,
      eliminationOrder: d.eliminationOrder ?? g.eliminationOrder,
      rounds: d.rounds ?? g.rounds,
      lastRound: d.lastRound ?? g.lastRound,
      finished: d.finished ?? g.finished,
      winner: d.winner ?? g.winner,
    }));
  }

  const { emit, emote, chatMessage, crowd } = useLiveMatch(liveId, remote ? me : players[0], {
    onEvent(e) {
      if (!remote) return;
      if (e.player_id && e.player_id !== me) setOppLeft(false);
      if (e.event === 'PLAYER_LEFT' && e.player_id !== me) {
        setOppLeft(true);
        return;
      }
      if (e.event === 'DART_THROWN') {
        if (e.player_id !== me) setOppDart((e.dart_index ?? 0) + 1);
      } else if (e.event === 'SCORE_UPDATED' && e.detail?.kind === 'mexicain') {
        if (e.player_id === me) return; // écho de mon propre delta
        applyDetail(e.detail);
      } else if (e.event === 'TURN_CHANGED') {
        setOppDart(0);
        setDarts([]);
        setHistory([]);
      } else if (e.event === 'MATCH_FINISHED') {
        if (!e.winner) {
          setRemoteAborted(true);
          setPhase('finished');
        }
        // Avec un vainqueur, le récap final est déjà affiché via le detail.
      } else if (e.event === 'STATE' && e.match) {
        if (e.match.detail?.kind === 'mexicain') applyDetail(e.match.detail);
        if (e.match.finished && !e.match.winner) setPhase('finished');
      }
    },
  });
  const [focusMode, setFocusMode] = useState(false);
  function toggleFocus() {
    setFocusMode(f => {
      emit({ event: 'DND', enabled: !f });
      return !f;
    });
  }

  useEffect(() => {
    if (!remote && (phase === 'playing' || phase === 'turn-done')) {
      saveResume('/mexicain', players, { game, darts, phase, nav: state });
    }
  }, [game, darts]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fin de manche (chez moi ou chez l'adversaire à distance) : récap, et le
  // son « CIAO ! » (mariachi triste) à chaque élimination — pas au rechargement de la page.
  const roundsSeen = useRef(game.rounds.length);
  useEffect(() => {
    if (game.rounds.length > roundsSeen.current) {
      if (phase !== 'recap' && phase !== 'finished') setPhase('recap');
      if (game.lastRound?.eliminated.length) playElimination();
    }
    roundsSeen.current = game.rounds.length;
  }, [game.rounds.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const target = currentTarget(game);
  const isBullRound = isBullTarget(target);
  const playerIdx = currentPlayerIndex(game);
  const thrower = game.players[playerIdx];
  const turnPts = turnPoints(target, darts);
  const toBeat = scoreToBeat(game);
  const myTurn = !remote || thrower?.name === me;

  // Roulette du tirage : en attente pendant le récap, lancée à sa fermeture.
  const spin = useTargetSpin(target, game.round, phase === 'recap');
  // Pendant le tirage, rien ne doit trahir le chiffre avant l'arrivée.
  const zones = isBullRound && !spin.spinning ? BULL_ZONES : ZONES;
  const shown = spin.spinning ? spin.value : target;
  const canThrow = phase === 'playing' && darts.length < 3 && myTurn && !spin.spinning;

  function pushHistory() {
    setHistory(h => [...h, { game, darts, phase }]);
  }

  function addDart(zone) {
    if (!canThrow) return;
    emit({
      event: 'DART_THROWN',
      player: thrower.name,
      dart_index: darts.length,
      score_hit: { multiplier: zone, zone: target },
    });
    pushHistory();
    const next = [...darts, zone];
    setDarts(next);
    if (next.length === 3) setPhase('turn-done');
  }

  function tapZone(zone) {
    if (!canThrow) return;
    if (zone === 3 || (isBullRound && zone === 2)) bigHit();
    else if (zone > 0) smallHit();
    addDart(zone);
  }

  // Tap sur la cible : le chiffre tiré est allumé, tout le reste = MISS.
  function onBoardHit(hit) {
    let zone = 0;
    if (hit.value === target) {
      if (isBullRound) zone = hit.ring === 'DBULL' ? 2 : 1;
      else zone = hit.ring === 'T' ? 3 : hit.ring === 'D' ? 2 : 1;
    }
    addDart(zone);
  }

  function finish(ng) {
    emit({ event: 'MATCH_FINISHED', winner: ng.winner });
    postGame({
      mode: 'Mexicain',
      variant: 'Normal',
      players,
      scores: eliminationScores(ng),
      winner: ng.winner,
      startedAt: startedAt.current,
      isCasual,
      liveId,
      extra: {
        lives: MEX_LIVES,
        rounds: ng.rounds,
        eliminationOrder: ng.eliminationOrder,
        darts: dartsByPlayer(ng),
      },
    });
  }

  function confirmTurn() {
    if (phase !== 'turn-done' || !myTurn) return;
    if (remote) setHistory([]);
    else pushHistory();
    const ng = scoreTurn(game, turnPts);
    const roundOver = ng.rounds.length > game.rounds.length;
    emit({
      event: 'SCORE_UPDATED',
      scores: livesMap(ng),
      round: ng.round + 1,
      detail: mexDetail(ng),
    });
    if (ng.finished) {
      finish(ng);
    } else {
      emit({ event: 'TURN_CHANGED', player: ng.players[currentPlayerIndex(ng)].name, round: ng.round + 1 });
    }
    setGame(ng);
    setDarts([]);
    setPhase(roundOver ? 'recap' : 'playing');
  }

  function closeRecap() {
    setPhase(game.finished ? 'finished' : 'playing');
  }

  function undo() {
    if (remote || !history.length) return;
    const prev = history[history.length - 1];
    const back = prev.game.players[currentPlayerIndex(prev.game)].name;
    emit({ event: 'MOMENT', kind: 'undo', player: back });
    if (prev.game !== game) {
      emit({
        event: 'SCORE_UPDATED',
        scores: livesMap(prev.game),
        round: prev.game.round + 1,
        detail: mexDetail(prev.game),
      });
      emit({ event: 'TURN_CHANGED', player: back, round: prev.game.round + 1 });
    }
    setGame(prev.game);
    setDarts(prev.darts);
    setPhase(prev.phase);
    setHistory(h => h.slice(0, -1));
  }

  // ── Fin de partie
  if (phase === 'finished') {
    const rows = podium(game);
    return (
      <div className="sg sg--finished mex">
        {game.winner && !remoteAborted && (
          <VictoryOverlay
            winner={game.winner}
            losers={players.filter(n => n !== game.winner)}
            dartsThrown={dartsByPlayer(game)[game.winner] ?? 0}
          />
        )}
        <p className="sg__fin-eyebrow">{remoteAborted ? 'PARTIE INTERROMPUE' : 'FIN DE PARTIE · MEXICAIN'}</p>
        <div className="sg__podium">
          {rows.map(r => (
            <div key={r.names.join('|')} className={`sg__podium-row${r.rank === 1 && !remoteAborted ? ' sg__podium-row--first' : ''}`}>
              <span className="sg__podium-rank">#{r.rank}</span>
              <span className="sg__podium-name">{r.names.map(pseudo).join(' · ')}</span>
              <span className="sg__podium-pts">{r.rank === 1 ? '♥'.repeat(game.players.find(p => p.name === r.names[0])?.lives ?? 0) : '☠️'}</span>
            </div>
          ))}
        </div>
        <p className="mex__fin-sub">{game.rounds.length} manche{game.rounds.length > 1 ? 's' : ''} jouée{game.rounds.length > 1 ? 's' : ''}</p>
        <Tribunes liveId={liveId} />
        <div className="sg__fin-actions">
          <button
            className="sg__btn sg__btn--secondary"
            onClick={() => navigate('/setup', { state: { mode: 'mexicain', isCasual } })}
          >
            REJOUER
          </button>
          <button className="sg__btn sg__btn--primary" onClick={() => navigate('/')}>
            ACCUEIL
          </button>
        </div>
      </div>
    );
  }

  const last = game.lastRound;

  return (
    <div className="sg mex" style={{ '--players': players.length, '--list-rows': Math.ceil(players.length / 3) }}>
      <ExitConfirmModal
        open={showExit}
        onConfirm={() => {
          emit({ event: 'MATCH_FINISHED', aborted: true });
          clearResume();
          navigate('/');
        }}
        onCancel={() => setShowExit(false)}
      />

      <EmoteSplash emote={focusMode ? null : emote} />
      <CrowdOverlay crowd={crowd} message={chatMessage} current={thrower.name} muted={focusMode} />

      {/* Récap de fin de manche */}
      {phase === 'recap' && last && (
        <div className="mex__recap">
          <p className="mex__recap-eyebrow">MANCHE {game.rounds.length} · {targetLabel(last.target)}</p>
          {last.replay ? (
            <p className="mex__recap-title">Égalité générale<br />manche rejouée !</p>
          ) : last.eliminated.length ? (
            <p className="mex__recap-title">☠️ {last.eliminated.map(pseudo).join(' et ')} {last.eliminated.length > 1 ? 'sont éliminés' : 'est éliminé'} !</p>
          ) : (
            <p className="mex__recap-title">💔 {last.losers.map(pseudo).join(' et ')} perd{last.losers.length > 1 ? 'ent' : ''} une vie</p>
          )}
          <div className="mex__recap-rows">
            {Object.entries(last.scores)
              .sort((a, b) => b[1] - a[1])
              .map(([name, pts]) => {
                const p = game.players.find(x => x.name === name);
                const lost = last.losers.includes(name);
                return (
                  <div key={name} className={`mex__recap-row${lost ? ' mex__recap-row--lost' : ''}`}>
                    <span className="mex__recap-name">{pseudo(name)}</span>
                    <span className="mex__recap-pts">{pts} pts</span>
                    <span className="mex__recap-lives">
                      {p?.eliminated ? '☠️' : '♥'.repeat(p?.lives ?? 0)}{lost && !p?.eliminated ? ' 💔' : ''}
                    </span>
                  </div>
                );
              })}
          </div>
          <button className="sg__btn sg__btn--primary sg__btn--wide" onClick={closeRecap}>
            {game.finished ? 'VOIR LE PODIUM →' : 'MANCHE SUIVANTE →'}
          </button>
        </div>
      )}

      {/* Verrouillage hors tour (13.2) — masqué pendant la roulette, pour que
          les deux écrans la voient. */}
      {remote && !myTurn && phase === 'playing' && !spin.spinning && (
        <div className="sg__remote-overlay">
          <p className="sg__remote-title">Au tour de {pseudo(thrower?.name)}…</p>
          <p className="sg__remote-sub">
            {oppLeft
              ? '⚠️ Déconnecté — il peut revenir avec le même lien'
              : `Cible ${targetLabel(target)} · fléchette ${Math.min(oppDart + 1, 3)}/3`}
          </p>
        </div>
      )}

      <div className="sg__header">
        <button className="sg__back" onClick={() => setShowExit(true)}>←</button>
        {liveId && <CrowdButton className="sg__back" crowd={crowd} current={thrower.name} me={remote ? me : null} muted={focusMode} onToggle={toggleFocus} emit={emit} />}
        <div className="sg__round-badge">
          MANCHE <span className="sg__round-num">{game.rounds.length + 1}</span>
        </div>
        <ElapsedTimer startedAt={startedAt.current} />
      </div>

      <PapelPicado className="mex__papel" />

      {/* Cible : roulette du tirage, puis le chiffre allumé (tap direct
          possible, hors chiffre = MISS). */}
      <div className="sg__board">
        {['left', 'right'].map(side => (
          <span
            key={side}
            className={`sg__board-flank sg__board-flank--${side}${shown != null && isBullTarget(shown) ? ' sg__board-flank--bull' : ''}${spin.spinning ? ' mex__flank--spin' : ' mex__flank--pop'}`}
            aria-hidden="true"
          >
            {shown == null ? '' : targetLabel(shown)}
          </span>
        ))}
        <SvgBoard
          theme="muertos"
          highlightTarget={spin.value}
          onHit={onBoardHit}
          interactive={canThrow}
          spinning={spin.spinning}
          landed={spin.landed}
          darts={darts.filter(z => z > 0).map(z => ({
            value: target,
            ring: isBullRound ? (z === 2 ? 'DBULL' : 'BULL') : (z === 3 ? 'T' : z === 2 ? 'D' : 'S'),
          }))}
        />
        <p className="sg__target-label">
          {spin.spinning ? 'TIRAGE…' : isBullRound ? 'CIBLE : BULL' : `CIBLE : ${target}`}
        </p>
      </div>

      <div className="sg__player">
        <Fit className="sg__player-name">{pseudo(thrower?.name)}</Fit>
        <span className="sg__player-total">
          {toBeat == null ? 'ouvre la manche' : `à battre : ${toBeat}`}
        </span>
      </div>

      {/* Vies + scores de la manche en cours */}
      <div className="mex__players">
        {game.players.map((p, i) => {
          // Celui qui joue voit ses points tomber sur sa propre ligne.
          const active = i === playerIdx && !p.eliminated && phase !== 'recap';
          const pts = active ? (darts.length ? turnPts : null) : game.roundScores[i];
          return (
            <div
              key={p.name}
              className={`mex__row${active ? ' mex__row--active' : ''}${p.eliminated ? ' mex__row--out' : ''}`}
              aria-current={active || undefined}
            >
              <Fit className="mex__row-name">
                {pseudo(p.name)}
                {!active && pts != null && pts === toBeat && <small>à battre</small>}
              </Fit>
              <span className="mex__row-lives">{p.eliminated ? '☠️' : `${'♥'.repeat(p.lives)}${'♡'.repeat(MEX_LIVES - p.lives)}`}</span>
              <span className="mex__row-pts">{p.eliminated ? '' : pts == null ? '…' : pts}</span>
            </div>
          );
        })}
      </div>

      <div className="sg__darts">
        {[0, 1, 2].map(i => {
          const z = darts[i];
          const filled = z != null;
          const isMiss = z === 0;
          return (
            <div key={i} className={`sg__dart${filled ? ' sg__dart--filled' : ''}${isMiss ? ' sg__dart--miss' : ''}`}>
              {filled ? (isMiss ? '✕' : `×${z}`) : ''}
            </div>
          );
        })}
      </div>

      <div className="sg__turn-pts">
        {darts.length > 0
          ? <span>{turnPts} pt{turnPts !== 1 ? 's' : ''}<span className="sg__turn-unit"> ce tour</span></span>
          : <span className="sg__turn-hint">{spin.spinning ? 'Tirage du chiffre…' : 'Tap pour lancer'}</span>}
      </div>

      <div className={`sg__zones${zones === BULL_ZONES ? ' sg__zones--bull' : ''}`}>
        {zones.map(({ zone, label }) => {
          const pts = zone === 0 || spin.spinning ? 0 : zone * target;
          return (
            <button
              key={zone}
              className={`sg__zone sg__zone--${zone}`}
              onClick={() => tapZone(zone)}
              disabled={!canThrow}
            >
              <span className="sg__zone-label">{label}</span>
              <span className="sg__zone-pts">{pts > 0 ? `${pts} pts` : '—'}</span>
            </button>
          );
        })}
      </div>

      <div className="sg__action">
        {phase === 'turn-done' && (
          <>
            <p className="sg__confirm-pts">{turnPts} pts</p>
            <button className="sg__btn sg__btn--primary sg__btn--wide" onClick={confirmTurn} disabled={!myTurn}>
              VALIDER
            </button>
          </>
        )}
      </div>

      {!remote ? (
        <button className="sg__undo" onClick={undo} disabled={history.length === 0 || phase === 'recap'}>⟲ Annuler</button>
      ) : (
        <div className="sg__undo-placeholder" />
      )}
    </div>
  );
}
