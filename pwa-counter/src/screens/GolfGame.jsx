import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Fit from '../../../shared/ui/Fit.jsx';
import CrowdButton from '../components/CrowdButton.jsx';
import CrowdOverlay from '../components/CrowdOverlay.jsx';
import ElapsedTimer from '../components/ElapsedTimer.jsx';
import EmoteSplash from '../components/EmoteSplash.jsx';
import RemoteBar from '../components/RemoteBar.jsx';
import SvgBoard from '../components/SvgBoard.jsx';
import Tribunes from '../components/Tribunes.jsx';
import VictoryOverlay from '../components/VictoryOverlay.jsx';
import { bigHit, smallHit } from '../juice.js';
import { HOLES, MAX_DARTS, initialGolfState, leader, parLabel, playHole, strokes, strokesOf, toPar } from '../modes/golf.js';
import { pseudo } from '../names.js';
import { postGame } from '../postGame.js';
import { loadResume, saveResume } from '../resume.js';
import { turnsOf } from '../turnLog.js';
import { useAutoPass, useTable } from '../useTable.js';
import { plural } from '../watch/labels.js';
import ExitConfirmModal from './ExitConfirmModal.jsx';
import './GolfGame.css';

const ROUTE = '/golf';
const ZONES = [{ zone: 3, label: 'Triple' }, { zone: 2, label: 'Double' }, { zone: 1, label: 'Simple' }, { zone: 0, label: 'À côté' }];
const ZONE_OF = { S: 1, D: 2, T: 3 };
const RING = [null, 'S', 'D', 'T'];
const NINE = 9; // trous affichés d'un coup sur la carte

/** La carte de score : neuf trous à la fois, l'écart au par au bout. */
function Card({ game, from, order, current }) {
  const holes = Array.from({ length: Math.min(NINE, game.holes - from) }, (_, i) => from + i);
  return (
    <table className="golf__card">
      <thead><tr><th scope="col">Trou</th>{holes.map(h => <th key={h} scope="col" className={h === game.currentHole && current != null ? 'is-on' : undefined}>{h + 1}</th>)}<th scope="col">Par</th></tr></thead>
      <tbody>
        {order.map(i => (
          <tr key={i} className={i === current ? 'is-on' : undefined}>
            <th scope="row"><Fit>{pseudo(game.playerNames[i])}</Fit></th>
            {holes.map(h => <td key={h} data-strokes={game.card[i][h] ?? undefined}>{game.card[i][h] ?? ''}</td>)}
            <td className="golf__par">{parLabel(toPar(game, i))}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function GolfGame() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const players = state?.players ?? ['Joueur 1', 'Joueur 2'];
  const variant = HOLES[state?.variant] ? state.variant : 'nine';
  const isCasual = state?.isCasual ?? false;
  const liveId = state?.liveId ?? null;
  const remote = state?.remote ?? false;

  const saved = remote ? null : loadResume(ROUTE, players);
  const resume = saved?.game.holes === HOLES[variant] ? saved : null;
  const [game, setGame] = useState(() => resume?.game ?? initialGolfState(players, HOLES[variant]));
  const [darts, setDarts] = useState(resume?.darts ?? []); // multiplicateurs du trou en cours
  const [history, setHistory] = useState([]); // les tables d'avant chaque geste
  const [showExit, setShowExit] = useState(false);
  const startedAt = useRef(state?.startedAt ?? Date.now());

  const table = { game, darts };
  const { emit, emote, chatMessage, crowd, myTurn, leave, regroup, again, voices, bar } = useTable(state, {
    players,
    current: players[game.currentPlayer],
    table,
    history,
    finished: game.finished,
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
    if (!remote && !game.finished) saveResume(ROUTE, players, { game, darts, nav: state });
  }, [game, darts]); // eslint-disable-line react-hooks/exhaustive-deps

  const player = game.currentPlayer;
  const hole = game.currentHole + 1;
  const full = darts.length >= MAX_DARTS;
  const canThrow = myTurn && !full && !game.finished;
  const from = game.holes > NINE && game.currentHole >= NINE ? NINE : 0;

  function tellScore(g) {
    emit({
      event: 'SCORE_UPDATED',
      scores: Object.fromEntries(players.map((n, i) => [n, strokes(g, i)])),
      round: g.currentHole + 1,
      detail: { kind: 'golf', card: g.card },
    });
  }

  function throwDart(zone) {
    if (!canThrow) return;
    emit({
      event: 'DART_THROWN', player: players[player], dart_index: darts.length,
      score_hit: { multiplier: zone, zone: hole },
    });
    setHistory(h => [...h, table]);
    setDarts(d => [...d, zone]);
  }
  function tapZone(zone) {
    if (!canThrow) return;
    if (zone === 3) bigHit();
    else if (zone > 0) smallHit();
    throwDart(zone);
  }

  function keep() {
    if (!myTurn || !darts.length || game.finished) return;
    // À distance le tour passe tout seul après trois fléchettes : ce n'est pas une étape à annuler.
    if (!remote) setHistory(h => [...h, table]);
    const next = playHole(game, darts);
    tellScore(next);
    if (next.finished) {
      const win = leader(next);
      emit({ event: 'MATCH_FINISHED', winner: win !== null ? players[win] : null });
      postGame({
        mode: 'Golf',
        variant: `${next.holes} trous`,
        players,
        scores: players.map((_, i) => strokes(next, i)),
        winner: win !== null ? players[win] : '',
        startedAt: startedAt.current,
        isCasual,
        liveId,
        id: state?.gameId,
        extra: {
          card: next.card,
          darts: Object.fromEntries(players.map((n, i) => [n, next.darts[i]])),
          turns: turnsOf('golf', [...history, table], next),
        },
      });
    } else {
      emit({ event: 'TURN_CHANGED', player: players[next.currentPlayer], round: next.currentHole + 1 });
    }
    setGame(next);
    setDarts([]);
  }

  function undo() {
    if (!history.length) return;
    const prev = history.at(-1);
    const back = players[prev.game.currentPlayer];
    emit({ event: 'MOMENT', kind: 'undo', player: back });
    if (prev.game !== game) {
      tellScore(prev.game);
      emit({ event: 'TURN_CHANGED', player: back, round: prev.game.currentHole + 1 });
    }
    setGame(prev.game);
    setDarts(prev.darts);
    setHistory(h => h.slice(0, -1));
  }

  const passing = remote && myTurn && full && !playHole(game, darts).finished;
  useAutoPass(passing, keep);

  if (game.finished) {
    const win = leader(game);
    const order = players.map((_, i) => i).sort((a, b) => strokes(game, a) - strokes(game, b));
    return (
      <div className="golf golf--finished" data-game="golf">
        {win !== null && <VictoryOverlay winner={players[win]} losers={players.filter((_, i) => i !== win)} dartsThrown={game.darts[win]} />}
        <p className="golf__eyebrow">{win === null ? 'Égalité' : 'Fin de partie'}, {game.holes} trous</p>
        <ol className="golf__podium">
          {order.map(i => (
            <li key={players[i]} className={i === win ? 'is-first' : undefined}>
              <Fit className="golf__name">{pseudo(players[i])}</Fit>
              <b>{parLabel(toPar(game, i))}</b>
              <span>{plural(strokes(game, i), 'coup')}</span>
            </li>
          ))}
        </ol>
        {Array.from({ length: game.holes / NINE }, (_, n) => <Card key={n} game={game} from={n * NINE} order={order} />)}
        <Tribunes liveId={liveId} />
        <div className="golf__end">
          <button className="golf__quiet" onClick={() => navigate('/setup', { state: { mode: 'golf', variant, isCasual, again } })}>Rejouer</button>
          <button className="u-go" onClick={() => navigate('/', { state: { again } })}>{again ? 'Autre jeu' : 'Accueil'}</button>
        </div>
      </div>
    );
  }

  const last = darts.at(-1);
  return (
    <div className="golf" data-game="golf">
      <ExitConfirmModal open={showExit} remote={remote} onRegroup={regroup} onConfirm={leave} onCancel={() => setShowExit(false)} />
      <EmoteSplash emote={focusMode ? null : emote} />
      <CrowdOverlay crowd={crowd} message={chatMessage} current={players[player]} muted={focusMode} />

      <header className="golf__top">
        <button className="golf__back" aria-label="Quitter" onClick={() => setShowExit(true)}>←</button>
        {liveId && <CrowdButton className="golf__back" crowd={crowd} current={players[player]} authors={voices} muted={focusMode} onToggle={toggleFocus} emit={emit} />}
        <ElapsedTimer startedAt={startedAt.current} />
        <RemoteBar {...bar} />
      </header>

      <div className="golf__hole">
        <p><span>Trou {hole} sur {game.holes}</span><b>{hole}</b></p>
        <SvgBoard
          highlightTarget={hole}
          onHit={hit => throwDart(hit.value === hole ? ZONE_OF[hit.ring] ?? 0 : 0)}
          interactive={canThrow}
          darts={darts.filter(z => z > 0).map(z => ({ value: hole, ring: RING[z] }))}
        />
      </div>

      <div className="golf__scores"><Card game={game} from={from} order={players.map((_, i) => i)} current={player} /></div>

      <div className="golf__turn" aria-live="polite">
        <Fit className="golf__name">{pseudo(players[player])}</Fit>
        <ol>{Array.from({ length: MAX_DARTS }, (_, i) => <li key={i} className={i === darts.length - 1 ? 'is-last' : undefined}>{darts[i] == null ? '' : strokesOf(darts[i])}</li>)}</ol>
      </div>

      <div className="golf__zones">
        {ZONES.map(({ zone, label }) => (
          <button key={zone} data-strokes={strokesOf(zone)} onClick={() => tapZone(zone)} disabled={!canThrow}>
            <b>{strokesOf(zone)}</b>{label}
          </button>
        ))}
      </div>

      <div className="golf__end">
        <button className="golf__quiet" onClick={undo} disabled={!history.length}>Annuler</button>
        <button className={`u-go${passing ? ' passing' : ''}`} onClick={keep} disabled={!darts.length || !myTurn}>
          {darts.length ? `${full ? 'Valider' : 'Garder'} ${plural(strokesOf(last), 'coup')}` : 'À toi de lancer'}
        </button>
      </div>
    </div>
  );
}
