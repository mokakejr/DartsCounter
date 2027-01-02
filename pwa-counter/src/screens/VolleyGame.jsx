import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { hitLabel, hitPoints } from '../../../shared/ui/board.js';
import Fit from '../../../shared/ui/Fit.jsx';
import { fighterImage, headVars } from '../../../shared/ui/fighters.js';
import CrowdButton from '../components/CrowdButton.jsx';
import CrowdOverlay from '../components/CrowdOverlay.jsx';
import ElapsedTimer from '../components/ElapsedTimer.jsx';
import EmoteSplash from '../components/EmoteSplash.jsx';
import Face from '../components/Face.jsx';
import Lives from '../components/Lives.jsx';
import RemoteBar from '../components/RemoteBar.jsx';
import SvgBoard from '../components/SvgBoard.jsx';
import Tribunes from '../components/Tribunes.jsx';
import VictoryOverlay from '../components/VictoryOverlay.jsx';
import { vibrate } from '../juice.js';
import * as patate from '../modes/patate.js';
import * as roi from '../modes/roi.js';
import { pseudo } from '../names.js';
import { postGame } from '../postGame.js';
import { loadResume, saveResume } from '../resume.js';
import { useAutoPass, useTable } from '../useTable.js';
import { storedFighter } from '../useSetup.js';
import { plural } from '../watch/labels.js';
import ExitConfirmModal from './ExitConfirmModal.jsx';
import './VolleyGame.css';

const MAX_DARTS = 3;
const MULT = { S: 1, D: 2, T: 3, BULL: 1, DBULL: 2, MISS: 0 };
const seat = i => ({ '--seat': `var(--seat-${(i % 8) + 1})` });

/** Patate chaude : les vies de chacun, le score à battre et le sien. */
function PatateTop({ game, total, thrown }) {
  const { toBeat, currentPlayer: p, playerNames: names } = game;
  const max = Math.max(...game.lives);
  const safe = thrown && patate.beats(game, total);
  return (
    <>
      <ol className="vol__lives">
        {names.map((name, i) => (
          <li key={name} className={i === p ? 'is-on' : game.lives[i] ? undefined : 'is-out'}>
            <Face fighter={storedFighter(name)} seat={i} /><Fit>{pseudo(name)}</Fit><Lives left={game.lives[i]} max={max} />
          </li>
        ))}
      </ol>
      <div className="vol__duo" aria-live="polite">
        <p className="is-target"><Fit>{toBeat ? `À battre, ${pseudo(names[toBeat.player])}` : 'À battre'}</Fit><b>{toBeat ? toBeat.score : '–'}</b></p>
        <p className={safe ? 'is-safe' : undefined}><Fit>{pseudo(names[p])}</Fit><b>{total}</b></p>
      </div>
    </>
  );
}

/** Roi de la cible : le duel en cours, les points de chacun, et la file. */
function RoiTop({ game, total, thrown }) {
  const { king, challenger, toBeat, currentPlayer: p, playerNames: names, streak } = game;
  const score = i => (i === p ? (thrown || toBeat !== null ? total : '') : i === challenger ? toBeat : '');
  return (
    <>
      <div className="reign">
        {[king, challenger].map((i, at) => (
          <div key={at} className={i === p ? 'is-on' : undefined} style={{ ...seat(i), ...headVars(storedFighter(names[i]), at ? 'left' : 'right') }}>
            <img alt="" src={fighterImage(storedFighter(names[i]))} />
            <p><small>{at ? (i === p ? 'Lance en premier' : 'À battre') : streak ? `Roi, ${streak} de suite` : 'Roi'}</small><Fit>{pseudo(names[i])}</Fit><b>{score(i)}</b></p>
          </div>
        ))}
        <Crown />
      </div>
      <ol className="vol__points">
        {names.map((name, i) => <li key={name} className={i === king ? 'is-king' : undefined}><Fit>{pseudo(name)}</Fit><b>{game.points[i]}</b></li>)}
      </ol>
      {game.queue.length > 0 && <p className="vol__queue">Ensuite {game.queue.map(i => <Face key={i} fighter={storedFighter(names[i])} seat={i} />)}<span>{pseudo(names[game.queue[0]])}</span></p>}
    </>
  );
}
const Crown = () => <svg className="reign__crown" viewBox="0 0 100 74" aria-hidden="true"><path d="M8 68 L2 18 L27 38 L50 4 L73 38 L98 18 L92 68 Z" /></svg>;

const byName = (names, list) => Object.fromEntries(names.map((n, i) => [n, list[i]]));

// Ce qui change d'un jeu à l'autre. `scores` : ce que voient les gradins et l'historique.
const PLAY = {
  '/patate': {
    id: 'patate', title: 'Patate chaude', mode: 'PatateChaude', Top: PatateTop,
    initial: (players, nav) => patate.initialPatateState(players, nav?.lives || patate.PATATE_LIVES),
    play: patate.playTurn,
    podium: patate.podium,
    scores: g => g.lives,
    detail: g => ({ kind: 'patate', toBeat: g.toBeat?.score ?? null }),
    hurt: (g, total) => !patate.beats(g, total),
    save: (g, players, nav) => ({ extra: { lives: nav?.lives || patate.PATATE_LIVES, bests: byName(players, g.best) } }),
    row: (g, i) => [g.best[i], 'sa meilleure volée'],
  },
  '/roi': {
    id: 'roi', title: 'Roi de la cible', mode: 'RoiDeLaCible', Top: RoiTop,
    initial: (players, nav) => roi.initialRoiState(players, roi.ROI_TARGETS[nav?.variant]),
    play: roi.playTurn,
    podium: roi.podium,
    scores: g => g.points,
    detail: g => ({ kind: 'roi', king: g.playerNames[g.king], then: g.playerNames[roi.thenPlayer(g)], toBeat: g.toBeat, target: g.target }),
    round: g => g.duel,
    hurt: (g, total) => g.toBeat !== null && total < g.toBeat,
    save: (g, players) => ({ variant: `En ${g.target}`, extra: { reigns: byName(players, g.reign) } }),
    row: (g, i) => [g.points[i], g.reign[i] > 1 ? `${g.reign[i]} de suite au mieux` : g.points[i] > 1 ? 'duels gagnés' : 'duel gagné'],
  },
};

/** Les jeux à la volée : trois fléchettes, un total. Patate chaude et Roi de la cible. */
export default function VolleyGame() {
  const { state, pathname } = useLocation();
  const navigate = useNavigate();
  const rules = PLAY[pathname];
  const players = state?.players ?? ['Joueur 1', 'Joueur 2', 'Joueur 3'];
  const liveId = state?.liveId ?? null;
  const remote = state?.remote ?? false;

  const resume = remote ? null : loadResume(pathname, players);
  const [game, setGame] = useState(() => resume?.game ?? rules.initial(players, state));
  const [darts, setDarts] = useState(resume?.darts ?? []); // [{ value, ring }] du tour
  const [history, setHistory] = useState([]); // les tables d'avant chaque geste
  const [showExit, setShowExit] = useState(false);
  const startedAt = useRef(state?.startedAt ?? Date.now());

  const finished = game.winner !== null;
  const table = { game, darts };
  const { emit, emote, chatMessage, crowd, myTurn, leave, regroup, again, voices, bar } = useTable(state, {
    players,
    current: players[game.currentPlayer],
    table,
    history,
    finished,
    load(t, past) {
      setGame(t.game);
      setDarts(t.darts);
      setHistory(past);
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
    if (!remote && !finished) saveResume(pathname, players, { game, darts, nav: state });
  }, [game, darts]); // eslint-disable-line react-hooks/exhaustive-deps

  const player = game.currentPlayer;
  const total = darts.reduce((sum, hit) => sum + hitPoints(hit), 0);
  const full = darts.length >= MAX_DARTS;
  const canThrow = myTurn && !full && !finished;

  const tellScore = g => emit({ event: 'SCORE_UPDATED', scores: byName(players, rules.scores(g)), round: rules.round?.(g), detail: rules.detail(g) });
  const tellTurn = g => emit({ event: 'TURN_CHANGED', player: players[g.currentPlayer], round: rules.round?.(g) });

  function throwDart(hit) {
    if (!canThrow) return;
    emit({ event: 'DART_THROWN', player: players[player], dart_index: darts.length, score_hit: { multiplier: MULT[hit.ring] ?? 0, zone: hit.value } });
    setHistory(h => [...h, table]);
    setDarts(d => [...d, hit]);
  }

  function confirm() {
    if (!myTurn || finished) return;
    // À distance le tour passe tout seul après trois fléchettes : ce n'est pas une étape à annuler.
    if (!remote || !full) setHistory(h => [...h, table]);
    if (rules.hurt(game, total)) vibrate([60, 40, 60]);
    const next = rules.play(game, total);
    tellScore(next);
    if (next.winner !== null) {
      emit({ event: 'MATCH_FINISHED', winner: players[next.winner] });
      postGame({
        mode: rules.mode, players, scores: rules.scores(next), winner: players[next.winner],
        startedAt: startedAt.current, isCasual: true, liveId, id: state?.gameId, ...rules.save(next, players, state),
      });
    } else tellTurn(next);
    setGame(next);
    setDarts([]);
  }

  function undo() {
    if (!history.length) return;
    const prev = history.at(-1);
    emit({ event: 'MOMENT', kind: 'undo', player: players[prev.game.currentPlayer] });
    if (prev.game !== game) { tellScore(prev.game); tellTurn(prev.game); }
    setGame(prev.game);
    setDarts(prev.darts);
    setHistory(h => h.slice(0, -1));
  }

  const passing = remote && myTurn && full && rules.play(game, total).winner === null;
  useAutoPass(passing, confirm);

  if (finished) {
    return (
      <div className="vol vol--finished" data-game={rules.id}>
        <VictoryOverlay winner={players[game.winner]} losers={players.filter((_, i) => i !== game.winner)} />
        <p className="vol__eyebrow">Fin de partie, {rules.title}</p>
        <ol className="vol__podium">
          {rules.podium(game).map((i, rank) => {
            const [n, what] = rules.row(game, i);
            return <li key={players[i]} className={rank ? undefined : 'is-first'}><Face fighter={storedFighter(players[i])} seat={i} /><Fit>{pseudo(players[i])}</Fit><p><b>{n}</b>{what}</p></li>;
          })}
        </ol>
        <Tribunes liveId={liveId} />
        <div className="vol__end">
          <button className="vol__quiet" onClick={() => navigate('/setup', { state: { mode: rules.id, variant: state?.variant, lives: state?.lives, isCasual: true, again } })}>Rejouer</button>
          <button className="u-go" onClick={() => navigate('/', { state: { again } })}>{again ? 'Autre jeu' : 'Accueil'}</button>
        </div>
      </div>
    );
  }

  return (
    <div className={`vol vol--${rules.id}`} data-game={rules.id}>
      <ExitConfirmModal open={showExit} remote={remote} onRegroup={regroup} onConfirm={leave} onCancel={() => setShowExit(false)} />
      <EmoteSplash emote={focusMode ? null : emote} />
      <CrowdOverlay crowd={crowd} message={chatMessage} current={players[player]} muted={focusMode} />

      <header className="vol__bar">
        <button className="vol__back" aria-label="Quitter" onClick={() => setShowExit(true)}>←</button>
        {liveId && <CrowdButton className="vol__back" crowd={crowd} current={players[player]} authors={voices} muted={focusMode} onToggle={toggleFocus} emit={emit} />}
        {game.target && <span>Premier à {plural(game.target, 'point')}</span>}
        <ElapsedTimer startedAt={startedAt.current} />
        <RemoteBar {...bar} />
      </header>

      <div className="vol__top"><rules.Top game={game} total={total} thrown={darts.length > 0} /></div>
      <div className="vol__board"><SvgBoard onHit={throwDart} darts={darts} interactive={canThrow} /></div>
      <div className="vol__turn">
        <Fit className="vol__name">{pseudo(players[player])}</Fit>
        <ol>{Array.from({ length: MAX_DARTS }, (_, i) => <li key={i} className={darts[i] && 'is-in'}>{darts[i] ? hitLabel(darts[i]) : ''}</li>)}</ol>
      </div>
      <div className="vol__end">
        <button className="vol__quiet" onClick={undo} disabled={!history.length}>Annuler</button>
        <button className={`u-go${passing ? ' passing' : ''}`} onClick={confirm} disabled={!myTurn}>{darts.length ? `Valider ${total}` : 'Tout à côté'}</button>
      </div>
    </div>
  );
}
