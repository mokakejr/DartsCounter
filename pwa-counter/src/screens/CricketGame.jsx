import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  initialCricketState, addHit, nextPlayer,
  CRICKET_TARGETS, CRICKET_MODE,
} from '../modes/cricket.js';
import {
  initialSuperCricketState, addStandardHit, addSpecialMark, addSpecialScoring,
  SC_TARGET_COUNT, SC_MODE,
  SC_IDX_DOUBLE, SC_IDX_TRIPLE, SC_IDX_BED,
} from '../modes/superCricket.js';
import { handTo, passTo, perPlayer, sidesOf, throwerOf, withTeams } from '../modes/teams.js';
import { postGame } from '../postGame.js';
import { turnsOf } from '../turnLog.js';
import ExitConfirmModal from './ExitConfirmModal.jsx';
import ElapsedTimer from '../components/ElapsedTimer.jsx';
import EmoteSplash from '../components/EmoteSplash.jsx';
import RemoteBar, { WinCheck } from '../components/RemoteBar.jsx';
import CrowdButton from '../components/CrowdButton.jsx';
import CrowdOverlay from '../components/CrowdOverlay.jsx';
import Tribunes from '../components/Tribunes.jsx';
import { clearResume, loadResume, saveResume } from '../resume.js';
import VictoryOverlay from '../components/VictoryOverlay.jsx';
import { pseudo, teamName } from '../names.js';
import { useTable } from '../useTable.js';
import TeamHead from '../components/TeamHead.jsx';
import CricketBoard from '../components/CricketBoard.jsx';
import './CricketGame.css';

const CRICKET_LABELS = ['20', '19', '18', '17', '16', '15', 'BULL'];
const SC_LABELS = [...CRICKET_LABELS, 'DOUBLE', 'TRIPLE', 'BED'];

const NUMBER_GRID = Array.from({ length: 4 }, (_, r) =>
  Array.from({ length: 5 }, (_, c) => r * 5 + c + 1)
);
const MULTIPLIER_ROWS = [[3, 4, 5, 6], [7, 8, 9]];

const VIEW_KEY = 'dartsViewMode'; // 'apk' | 'classic'
function loadView() {
  return localStorage.getItem(VIEW_KEY) === 'classic' ? 'classic' : 'apk';
}

function playSound(name) {
  const src = name === 'mexicaine'
    ? `/sounds/mexicaine${Math.random() < 0.5 ? 1 : 2}.wav`
    : `/sounds/${name}.wav`;
  new Audio(src).play().catch(() => {});
}

function NumberPickerModal({ title, includeBull, bullLabel = 'BULL — 50 pts', onSelect, onDismiss }) {
  return (
    <div className="cg__dlg-overlay" onClick={onDismiss}>
      <div className="cg__dlg" onClick={e => e.stopPropagation()}>
        <p className="cg__dlg-title">{title}</p>
        <div className="cg__dlg-grid">
          {NUMBER_GRID.flat().map(n => (
            <button key={n} className="cg__dlg-num" onClick={() => onSelect(n)}>{n}</button>
          ))}
        </div>
        {includeBull && (
          <button className="cg__dlg-bull" onClick={() => onSelect(25)}>{bullLabel}</button>
        )}
        <button className="cg__dlg-cancel" onClick={onDismiss}>Annuler</button>
      </div>
    </div>
  );
}

function MultiplierPickerModal({ number, onSelect, onBack, onDismiss }) {
  return (
    <div className="cg__dlg-overlay" onClick={onDismiss}>
      <div className="cg__dlg" onClick={e => e.stopPropagation()}>
        <p className="cg__dlg-title">BED : combien de fois ?</p>
        <p className="cg__dlg-sub">Nombre : {number}</p>
        <div className="cg__dlg-grid cg__dlg-grid--mult">
          {MULTIPLIER_ROWS.flat().map(m => (
            <button key={m} className="cg__dlg-mult" onClick={() => onSelect(m)}>
              <span className="cg__dlg-mult-x">&times;{m}</span>
              <span className="cg__dlg-mult-pts">{m * number} pts</span>
            </button>
          ))}
        </div>
        <div className="cg__dlg-actions">
          <button className="cg__dlg-cancel" onClick={onBack}>&#8617; Retour</button>
          <button className="cg__dlg-cancel" onClick={onDismiss}>Annuler</button>
        </div>
      </div>
    </div>
  );
}

export default function CricketGame() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const players = state?.players ?? ['J1', 'J2'];
  const teams = !!state?.teams && players.length === 4; // le jeu ne voit que deux camps
  const sides = teams ? sidesOf(players) : players.map(p => [p]);
  const seats = teams ? sides.map(teamName) : players;
  const isSC = state?.mode === 'superCricket';
  const variant = state?.variant === 'cutthroat' ? 'cutthroat' : 'normal';
  const isCasual = state?.isCasual ?? false;
  const variantLabel = variant === 'cutthroat' ? 'CutThroat' : 'Normal';
  const remote = state?.remote ?? false;

  // Reprise apres reload accidentel : l'etat de jeu est snapshotte a chaque
  // coup (voir l'effet saveResume plus bas). Hors remote : l'état y est
  // resynchronisé par le serveur via STATE.
  const resume = remote ? null : loadResume(isSC ? '/super-cricket' : '/cricket', players);
  const [game, setGame] = useState(() =>
    resume?.game && teams ? resume.game
      : teams ? withTeams(initialCricketState(seats, variant === 'cutthroat' ? CRICKET_MODE.CUT_THROAT : CRICKET_MODE.NORMAL))
      : (resume?.phase === 'turn-done' ? nextPlayer(resume.game) : resume?.game)
    ?? (isSC
      ? initialSuperCricketState(players, variant === 'cutthroat' ? SC_MODE.CUT_THROAT : SC_MODE.NORMAL)
      : initialCricketState(players, variant === 'cutthroat' ? CRICKET_MODE.CUT_THROAT : CRICKET_MODE.NORMAL))
  );
  const [dartsUsed, setDartsUsed] = useState(resume?.phase === 'turn-done' ? 0 : resume?.dartsUsed ?? 0);
  const [multiplier, setMultiplier] = useState(1);
  // phase: 'playing' | 'finished'
  const [phase, setPhase] = useState('playing');
  // SC always uses the board (grid) view; Cricket remembers last choice
  const [view, setView] = useState(() => isSC ? 'apk' : loadView());
  const [history, setHistory] = useState([]); // les tables d'avant
  const [showExit, setShowExit] = useState(false);
  // null | {type:'double'|'triple'|'bedNumber', player} | {type:'bedMultiplier', player, number}
  const [scoringDialog, setScoringDialog] = useState(null);
  const startedAt = useRef(state?.startedAt ?? Date.now());
  const liveId = state?.liveId ?? null;
  // Ce qui part aux gradins l'est par des useEffect([game]) : une table reçue
  // d'un autre téléphone ne doit pas repartir d'ici une seconde fois. Le
  // drapeau est relâché par un effect placé APRÈS les deux émetteurs.
  const inbound = useRef(false);
  // Ce qui vient d'être touché, joint au prochain SCORE_UPDATED : les gradins
  // ne peuvent pas le déduire du tableau (les marques plafonnent à 3).
  const lastHit = useRef(null);

  const labels = isSC ? SC_LABELS : CRICKET_LABELS;

  // À distance : la colonne d'un autre, qu'on vient de toucher. On demande avant
  // de noter à sa place.
  const [asked, setAsked] = useState(null);
  const table = { game, dartsUsed, phase };
  const { emit, emote, chatMessage, crowd, isMine, myTurn, leave, regroup, again, voices, bar } = useTable(state, {
    players,
    current: throwerOf(players, game),
    table,
    history,
    finished: phase === 'finished',
    load(t, past) {
      inbound.current = true;
      setGame(t.game);
      setDartsUsed(t.dartsUsed);
      setPhase(t.phase);
      setHistory(past);
      setMultiplier(1);
      setScoringDialog(null);
      setAsked(null);
    },
  });
  // À distance, la touche qui gagne attend un dernier mot.
  const won = remote && game.winner !== null && phase === 'playing';
  const [focusMode, setFocusMode] = useState(false);
  function toggleFocus() {
    setFocusMode(f => {
      emit({ event: 'DND', enabled: !f });
      return !f;
    });
  }

  const player = game.currentPlayer;
  const thrower = throwerOf(players, game);
  const isAPK = view === 'apk';

  // Une synchro complète par évolution d'état : points + tableau des marques
  // (le spectateur suit l'avancée du Cricket cible par cible) — couvre tous
  // les chemins de saisie ET les undo sans instrumenter chaque handler.
  useEffect(() => {
    if (!remote && phase !== 'finished') {
      saveResume(isSC ? '/super-cricket' : '/cricket', players, { game, dartsUsed, phase , nav: state });
    }
    if (inbound.current) return;
    emit({
      event: 'SCORE_UPDATED',
      scores: Object.fromEntries(players.map((n, i) => [n, perPlayer(players, game.points, teams)[i]])),
      detail: { kind: 'cricket', labels, marks: perPlayer(players, game.marks, teams) },
      ...(lastHit.current && { hit: lastHit.current }),
    });
    lastHit.current = null;
  }, [game]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (inbound.current) return;
    emit({ event: 'TURN_CHANGED', player: thrower });
  }, [thrower]); // eslint-disable-line react-hooks/exhaustive-deps

  // Relâche le drapeau une fois les émetteurs ci-dessus passés.
  useEffect(() => {
    inbound.current = false;
  }, [game]);

  function switchView(v) {
    setView(v);
    localStorage.setItem(VIEW_KEY, v);
    if (v === 'classic' && phase === 'playing' && dartsUsed >= 3) endTurn(game);
  }

  function pushHistory() {
    setHistory(h => [...h, table]);
  }

  // Undo traverses confirmed turns too — history is only cleared by leaving
  // the screen.
  function undo() {
    if (!history.length) return;
    const prev = history[history.length - 1];
    emit({
      event: 'MOMENT', kind: 'undo', player: throwerOf(players, prev.game), hits: prev.dartsUsed,
    });
    setGame(prev.game);
    setDartsUsed(prev.dartsUsed);
    setPhase(prev.phase);
    setMultiplier(1);
    setScoringDialog(null);
    setHistory(h => h.slice(0, -1));
  }

  function finishIfWon(next, mode) {
    if (next.winner === null) return false;
    if (!remote) finish(next, mode);
    return true;
  }

  function finish(next, mode) {
    const winner = throwerOf(players, next);
    emit({ event: 'MATCH_FINISHED', winner: teams ? winner : players[next.winner], ...(teams && { winners: sides[next.winner] }) });
    postGame({
      mode, variant: variantLabel,
      players, scores: perPlayer(players, next.points, teams),
      winner: teams ? winner : players[next.winner],
      startedAt: startedAt.current,
      isCasual,
      liveId,
      id: state?.gameId,
      extra: teams ? { teams: sides } : { turns: turnsOf('cricket', [...history, table], next) },
    });
    setPhase('finished');
  }

  // Fin du tour en vue boutons, à la 3ᵉ fléchette : au joueur suivant.
  function endTurn(g) {
    setGame(teams ? passTo(g, 1 - g.currentPlayer) : nextPlayer(g));
    setDartsUsed(0);
    setMultiplier(1);
  }

  // ── Vue tableau : on touche la case de n'importe quel joueur ───────────────

  // Pas de tour à valider : la case touchée donne la main à son joueur. À
  // distance aussi, dans les colonnes de ceux qui jouent sur ce téléphone.
  function commitTap(p, tIdx, next) {
    pushHistory();
    const same = p === player;
    const held = teams && !same ? passTo(next, p) : { ...next, currentPlayer: p };
    lastHit.current = { player: teams ? throwerOf(players, held) : players[p], label: labels[tIdx], n: 1 };
    setGame(held);
    setDartsUsed(same ? dartsUsed + 1 : 1);
    finishIfWon(held, isSC ? 'SuperCricket' : 'Cricket');
  }

  function tapCell(p, tIdx) {
    if (phase !== 'playing' || won) return;
    if (!teams && !isMine(players[p])) { setAsked(players[p]); return; }
    setAsked(null);

    // SC special targets (DBL/TRP/BED): once the player has closed it, further
    // taps score points via a number/multiplier picker instead of just marking.
    if (isSC && tIdx >= 7) {
      const alreadyClosed = game.marks[p][tIdx] >= 3;
      const globClosed = players.every((_, i) => game.marks[i][tIdx] >= 3);
      if (alreadyClosed && !globClosed) {
        setScoringDialog({ player: p, type: tIdx === SC_IDX_DOUBLE ? 'double' : tIdx === SC_IDX_TRIPLE ? 'triple' : 'bedNumber' });
        return;
      }
    }
    commitTap(p, tIdx, !isSC ? addHit(game, p, tIdx, 1)
      : tIdx < 7 ? addStandardHit(game, p, tIdx)
        : addSpecialMark(game, p, tIdx));
  }

  // ── SC scoring dialogs: DOUBLE/TRIPLE/BED points once the target is closed ──

  function applySpecialScoring(targetIdx, pts) {
    const p = scoringDialog.player;
    setScoringDialog(null);
    commitTap(p, targetIdx, addSpecialScoring(game, p, targetIdx, pts));
  }

  function pickDoubleNumber(number) {
    applySpecialScoring(SC_IDX_DOUBLE, number === 25 ? 50 : 2 * number);
  }

  function pickTripleNumber(number) {
    applySpecialScoring(SC_IDX_TRIPLE, 3 * number);
  }

  function pickBedNumber(number) {
    setScoringDialog(d => ({ ...d, type: 'bedMultiplier', number }));
  }

  function pickBedMultiplier(mult) {
    applySpecialScoring(SC_IDX_BED, mult * scoringDialog.number);
  }

  // 2 contre 2 : toucher une tête corrige qui lance.
  function correct(side, seat) {
    if (sides[side][seat] === thrower) return;
    pushHistory();
    setGame(handTo(game, side, seat));
    setDartsUsed(0);
  }

  // Ce que le tableau ne montre pas : un raté, une mexicaine, une gaufre.
  const tellStands = kind => emit({ event: 'MOMENT', kind, player: thrower });

  function tapMissAPK() {
    if (phase !== 'playing' || !myTurn) return;
    pushHistory();
    tellStands('miss');
    setDartsUsed(d => d + 1);
  }

  // ── Vue boutons (Cricket seulement) : multiplicateur + numéro ──────────────

  function tapTarget(tIdx) {
    if (dartsUsed >= 3 || phase !== 'playing' || !myTurn) return;
    pushHistory();
    const next = addHit(game, player, tIdx, multiplier);
    lastHit.current = { player: thrower, label: labels[tIdx], n: multiplier };
    setGame(next);
    setMultiplier(1);
    const used = dartsUsed + 1;
    setDartsUsed(used);
    if (!finishIfWon(next, 'Cricket') && used >= 3) endTurn(next);
  }

  function tapMiss() {
    if (dartsUsed >= 3 || phase !== 'playing' || !myTurn) return;
    pushHistory();
    tellStands('miss');
    setMultiplier(1);
    const used = dartsUsed + 1;
    setDartsUsed(used);
    if (used >= 3) endTurn(game);
  }

  // ── Finished screen ────────────────────────────────────────────────────────────
  if (phase === 'finished') {
    // Le vainqueur d'abord : à égalité de points, c'est la fermeture qui départage.
    const ranked = seats
      .map((name, i) => ({ name, pts: game.points[i], won: i === game.winner }))
      .sort((a, b) => b.won - a.won || (variant === 'cutthroat' ? a.pts - b.pts : b.pts - a.pts));
    return (
      <div className="cg cg--finished">
        <VictoryOverlay winner={ranked[0]?.name} losers={ranked.slice(1).map(r => r.name)} />
        <p className="cg__eyebrow">FIN DE PARTIE</p>
        <div className="cg__podium">
          {ranked.map((r, rank) => (
            <div key={r.name} className={`cg__podium-row${rank === 0 ? ' cg__podium-row--first' : ''}`}>
              <span className="cg__podium-rank">#{rank + 1}</span>
              <span className="cg__podium-name">{pseudo(r.name)}</span>
              <span className="cg__podium-pts">{r.pts} pts</span>
            </div>
          ))}
        </div>
        <Tribunes liveId={liveId} />
        <div className="cg__fin-actions">
          <button className="cg__btn cg__btn--secondary"
            onClick={() => navigate('/setup', { state: { mode: isSC ? 'superCricket' : 'cricket', variant, again } })}>
            REJOUER
          </button>
          <button className="cg__btn cg__btn--primary" onClick={() => navigate('/', { state: { again } })}>{again ? 'AUTRE JEU' : 'ACCUEIL'}</button>
        </div>
      </div>
    );
  }

  return (
    <div className={`cg${isSC ? ' cg--sc' : ''}`}>
      <ExitConfirmModal
        open={showExit}
        remote={remote}
        onRegroup={regroup}
        onConfirm={leave}
        onCancel={() => setShowExit(false)}
      />

      {scoringDialog?.type === 'double' && (
        <NumberPickerModal title="Double : quel nombre ?" includeBull onSelect={pickDoubleNumber} onDismiss={() => setScoringDialog(null)} />
      )}
      {scoringDialog?.type === 'triple' && (
        <NumberPickerModal title="Triple : quel nombre ?" includeBull={false} onSelect={pickTripleNumber} onDismiss={() => setScoringDialog(null)} />
      )}
      {scoringDialog?.type === 'bedNumber' && (
        <NumberPickerModal title="BED : quel nombre ?" includeBull bullLabel="BULL — 25" onSelect={pickBedNumber} onDismiss={() => setScoringDialog(null)} />
      )}
      {scoringDialog?.type === 'bedMultiplier' && (
        <MultiplierPickerModal
          number={scoringDialog.number}
          onSelect={pickBedMultiplier}
          onBack={() => setScoringDialog({ type: 'bedNumber' })}
          onDismiss={() => setScoringDialog(null)}
        />
      )}

      <EmoteSplash emote={focusMode ? null : emote} />
      <CrowdOverlay crowd={crowd} message={chatMessage} current={thrower} muted={focusMode} />

      {won && <WinCheck winner={players[game.winner]} bar={bar} onConfirm={() => finish(game, isSC ? 'SuperCricket' : 'Cricket')} onUndo={undo} />}

      {/* Header */}
      <div className="cg__header">
        <button className="cg__back" onClick={() => setShowExit(true)}>&larr;</button>
        {liveId && <CrowdButton className="cg__back" crowd={crowd} current={thrower} authors={voices} muted={focusMode} onToggle={toggleFocus} emit={emit} />}
        <div className="cg__title-wrap">
          <span className="cg__title">{isSC ? 'SUPER CRICKET' : 'CRICKET'}</span>
          {variant === 'cutthroat' && <span className="cg__title-sub">CUT THROAT</span>}
          <ElapsedTimer startedAt={startedAt.current} />
        </div>
        {/* DOUBLE, TRIPLE et BED n'existent que dans le tableau. */}
        {!isSC && (
          <button className="cg__view" onClick={() => switchView(isAPK ? 'classic' : 'apk')}>
            {isAPK ? 'Boutons' : 'Tableau'}
          </button>
        )}
        <RemoteBar {...bar} asked={asked ?? (myTurn ? bar.away[0] : null)} />
      </div>

      <CricketBoard
        className="cg__board"
        labels={labels}
        players={seats}
        heads={teams ? sides.map((side, s) => <TeamHead key={s} side={side} at={s} thrower={thrower} onPick={phase === 'playing' ? seat => correct(s, seat) : undefined} />) : undefined}
        marks={game.marks}
        points={game.points}
        current={player}
        onTap={isAPK && phase === 'playing' ? tapCell : undefined}
      />

      <div className="cg__controls">
        {/* Vue boutons : qui lance, puis multiplicateur + numéro */}
        {!isAPK && phase === 'playing' && (
          <div className="cg__input">
            <p className="cg__turn">{pseudo(thrower)} · fléchette {Math.min(dartsUsed + 1, 3)}/3</p>
            <div className="cg__mult-row">
              {[1, 2, 3].map(m => (
                <button
                  key={m}
                  className={`cg__mult${multiplier === m ? ' cg__mult--on' : ''}`}
                  onClick={() => setMultiplier(m)}
                >
                  &times;{m}
                </button>
              ))}
            </div>
            <div className="cg__tgt-row">
              {labels.map((lbl, tIdx) => (
                <button
                  key={lbl}
                  className="cg__tgt"
                  onClick={() => tapTarget(tIdx)}
                  disabled={dartsUsed >= 3 || won || !myTurn}
                >
                  {lbl}
                </button>
              ))}
              <button className="cg__tgt" onClick={tapMiss} disabled={dartsUsed >= 3 || !myTurn}>MISS</button>
            </div>
          </div>
        )}

        <div className="cg__bar">
          <button className="cg__bar-btn" onClick={undo} disabled={history.length === 0}>ANNULER</button>
          {isAPK && phase === 'playing' && (
            <>
              <button className="cg__bar-btn" onClick={() => { playSound('miss'); tapMissAPK(); }}>MISS</button>
              <button className="cg__bar-btn" onClick={() => { playSound('mexicaine'); tellStands('mexicaine'); }}>MEXICAINE</button>
              <button className="cg__bar-btn" onClick={() => { playSound('gaufre'); tellStands('gaufre'); }}>GAUFRE</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
