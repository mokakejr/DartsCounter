import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import CricketMark from '../../../shared/ui/CricketMark.jsx';
import Decor from '../../../shared/ui/Decor.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import { fetchOverview } from '../api/stats.js';
import Bracket, { useRoom } from '../components/Bracket.jsx';
import { fmt } from '../lib/format.js';
import { modeLabel } from '../lib/modes.js';
import { useApi } from '../lib/useApi.js';
import { useCups } from '../lib/useCups.js';
import { useLive } from '../lib/useLive.js';
import { usePlayers } from '../lib/usePlayers.jsx';
import { useMedia } from '../lib/useWide.js';
import Head from '../ui/Head.jsx';
import Race from '../ui/Race.jsx';
import LiveFighter from '../ui/LiveFighter.jsx';
import { GameBrick } from '../ui/bricks.jsx';
import { headVars } from '../ui/fighters.js';
import { rowColor } from './League.jsx';
import './Tele.css';

const LIVE_EVERY = 2500;
const EVERY = 15_000; // le temps d'un écran
const JUST_NOW = 20 * 60_000; // une partie finie depuis moins longtemps passe en premier
const LIVES = new Set(['Killer', 'Mexicain', 'Patate chaude']);

/** L'écran ne s'éteint pas tant que la page est ouverte. */
function useAwake() {
  useEffect(() => {
    let lock = null;
    const hold = () => { if (!document.hidden) navigator.wakeLock?.request('screen').then(l => { lock = l; }).catch(() => {}); };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => { document.removeEventListener('visibilitychange', hold); lock?.release(); };
  }, []);
}

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 10_000); return () => clearInterval(t); }, []);
  return now;
}

/** Avant la première fléchette, le compteur n'a rien envoyé : chacun est à son départ. */
function scoreOf(match, name, i) {
  return match.scores[name] ?? match.detail?.starts?.[i] ?? match.options?.starts?.[i]
    ?? (/^\d01$/.test(match.mode) ? Number(match.mode) : LIVES.has(match.mode) ? match.options?.lives ?? 3 : 0);
}

const SIZE = { 1: [135, 15, 34], 2: [135, 8, 34], 3: [118, 6.6, 26], 4: [100, 5.4, 20] }; // visage, nom, score, en centièmes de la hauteur

/** Une partie en cours : une tranche par joueur, coupée en biais. */
function Live({ match }) {
  const { of, seat } = usePlayers();
  const n = match.players.length, w = 100 / n, lean = n === 1 ? 0 : n === 2 ? 6 : 3.4;
  const [zoom, name, score] = SIZE[n] ?? [84, 4.4, 15];
  const marks = match.detail?.kind === 'cricket' ? match.detail : null;
  // À 2 contre 2, les partenaires côte à côte, et les deux camps se font face.
  const duo = match.options?.teams && n === 4;
  const order = duo ? [0, 2, 1, 3] : match.players.map((_, i) => i);
  return order.map((who, i) => {
    const player = match.players[who], left = i * w, right = left + w;
    const [lt, lb] = i ? [left + lean, left - lean] : [-1, -1], [rt, rb] = i < n - 1 ? [right + lean, right - lean] : [101, 101];
    const on = player === (match.turn_player ?? match.players[0]), points = scoreOf(match, player, who);
    return (
      <article key={player} className={`slice${on ? ' slice--on' : ''}`} style={{
        ...seat(player), ...headVars(of(player).fighter, n === 1 ? undefined : i < n / 2 ? 'right' : 'left'), clipPath: `polygon(calc(${lt}% + 2px) 0, calc(${rt}% - 2px) 0, calc(${rb}% - 2px) 100%, calc(${lb}% + 2px) 100%)`,
        '--x': left + w / 2 + (n === 2 ? 2 : 0), '--y': marks ? 30 : 40, '--w': w, '--lean': lean * 0.75 + (n === 2 ? 2 : 0), '--zoom': marks ? zoom * 0.85 : zoom,
        '--name': `${name}cqh`, '--score': `${marks ? score * 0.8 : score}cqh`, '--solid': marks ? '40%' : '20%',
      }}>
        <Decor id={of(player).decor} />
        <LiveFighter fighter={of(player).fighter} turn={i} auto cue={on} />
        <div className="slice__text">
          <b><Fit>{of(player).label}</Fit></b>
          <strong key={points}>{points}</strong>
          {LIVES.has(match.mode) && <small>{points > 1 ? 'vies' : 'vie'}</small>}
          {marks && (
            <div className="slice__marks">
              {marks.labels.map((l, t) => <span key={l} style={{ '--mark-on': `var(--ck-${t + 1})` }}>{{ BULL: 'B', DOUBLE: 'D', TRIPLE: 'T', BED: 'BED' }[l] ?? l}<CricketMark marks={marks.marks[who]?.[t]} /></span>)}
            </div>
          )}
        </div>
      </article>
    );
  });
}

function Winner({ game }) {
  const { of, seat } = usePlayers();
  const names = game.winners?.length > 1 ? game.winners : [game.winner];
  const beaten = game.players.filter(p => !names.includes(p)).map(p => of(p).label);
  const fighter = of(game.winner).fighter;
  return (
    <section className="tv__win" style={{ ...seat(game.winner), ...headVars(fighter) }}>
      <Decor id={of(game.winner).decor} />
      <LiveFighter fighter={fighter} turn={0} auto />
      <p>
        <span>{modeLabel(game.mode)}</span>
        <b><Fit>{names.map(n => of(n).label).join(' et ')}</Fit></b>
        <span>{beaten.length > 0 ? `${names.length > 1 ? 'battent' : 'bat'} ${beaten.join(', ')}` : 'en solo'}{game.gain > 0 && `, +${game.gain} Elo`}</span>
      </p>
    </section>
  );
}

function Ranking({ players }) {
  const { of, seat } = usePlayers();
  return (
    <section className="tv__ranks">
      <div className="tv__podium">
        {players.slice(0, 3).map((p, i) => (
          <article key={p.id} className="tv__first" style={{ ...seat(p.name), ...headVars(of(p.name).fighter) }}>
            <Decor id={of(p.name).decor} /><LiveFighter fighter={of(p.name).fighter} turn={i} auto /><i>{i + 1}</i>
            <p><Fit>{of(p.name).label}</Fit><strong>{fmt(p.elo)}</strong></p>
          </article>
        ))}
      </div>
      <div className="tv__rows">
        {players.slice(3, 10).map((p, i) => (
          <div key={p.id} className="tv__row" style={rowColor(i)}><i>{i + 4}</i><Head name={p.name} size={56} /><Fit>{of(p.name).label}</Fit><strong>{fmt(p.elo)}</strong></div>
        ))}
      </div>
    </section>
  );
}

/** Les briques du site sont dessinées pour un écran de 900 px de haut. */
function Site({ children }) {
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    const fit = () => setZoom(window.innerWidth > window.innerHeight ? Math.min(window.innerHeight / 900, window.innerWidth / 1440) : 1);
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  return <div className="tv__site" style={{ zoom }}>{children}</div>;
}

/** Ce qui défile quand personne ne joue : [titre, contenu]. */
function useScenes(data, cups, tall) {
  const room = useRoom();
  if (!data) return [];
  const { players, curves, recent } = data;
  const ranked = players.filter(p => p.placed), last = recent[0];
  return [
    last?.winner && Date.now() - new Date(last.date) < JUST_NOW && ['La dernière partie', <Winner key="w" game={last} />],
    ranked.length > 0 && ['Classement', <Ranking key="r" players={ranked} />],
    ...(room ? cups.map(c => [c.title, <Site key={c.id}><Bracket cup={c} /></Site>]) : []),
    curves.length > 1 && curves[0].points.length > 2 && !tall && ['La course', <Site key="c"><Race curves={curves} width={1360} height={680} head={56} label={124} /></Site>],
    recent.length > 3 && ['Dernières parties', <Site key="g"><div className="tiles">{recent.slice(0, tall ? 4 : 8).map(g => <GameBrick key={g.id} game={g} />)}</div></Site>],
  ].filter(Boolean);
}

/** Mode télé : une partie en cours prend tout l'écran ; sinon la ligue défile. L'adresse suffit, sans compte. */
export default function Tele() {
  const { id } = useParams();
  const { of } = usePlayers();
  const now = useNow();
  const tall = useMedia('(orientation: portrait)');
  const [turn, setTurn] = useState(0);
  const [copied, setCopied] = useState(false);
  const { data, error, reload } = useApi(id, () => fetchOverview([id]));
  const cups = (useCups([id], EVERY).cups ?? []).filter(c => !c.champion);
  useAwake();

  // Une partie de la ligue : ses joueurs en sont, ou sont des invités que le site ne connaît pas.
  const members = new Set(data?.players.map(p => p.name));
  const live = useLive(LIVE_EVERY).filter(m => m.players.some(p => members.has(p)) && m.players.every(p => members.has(p) || !of(p).id));
  const scenes = useScenes(data, cups, tall);

  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) setTurn(n => n + 1); }, EVERY);
    return () => clearInterval(t);
  }, []);
  // Le classement bouge à la fin d'une partie : on relit, et on repart du début.
  const playing = live.length;
  const before = useRef(playing);
  useEffect(() => {
    if (playing < before.current) setTurn(0);
    before.current = playing;
    const t = setTimeout(reload, 3000);
    return () => clearTimeout(t);
  }, [playing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (turn && turn % 4 === 0) reload(); }, [turn]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = live.length ? live.map(m => [`${modeLabel(m.mode)}, en direct`, <Live key={m.id} match={m} />]) : scenes;
  const shown = list.length ? turn % list.length : 0;
  const [title, scene] = list[shown] ?? [error ? 'Impossible de joindre la ligue' : 'Un instant…', null];
  const clock = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

  async function copy() {
    try { await navigator.clipboard.writeText(window.location.href); setCopied(true); } catch { window.prompt('Copie ce lien', window.location.href); }
  }
  return (
    <>
      <main className="tv" onClick={() => { if (!tall) document.documentElement.requestFullscreen?.().catch(() => {}); }}>
        <div className="tv__scene" key={live.length ? live[shown].id : title}>{scene}</div>
        <p className="tv__top"><span>{live.length > 0 && <i />}{title}</span><span>{clock}</span></p>
        {list.length > 1 && <div className="tv__bar" key={turn} style={{ '--every': `${EVERY}ms` }} />}
      </main>
      <section className="tv__send">
        <h1>Mets-la sur la télé</h1>
        <p>Ouvre ce lien dans le navigateur de la télé ou de l’ordinateur branché dessus. Pas besoin de compte.</p>
        <button type="button" className="go" onClick={copy}>{copied ? 'Lien copié' : 'Copier le lien'}</button>
        <Link to="/">Retour à la ligue</Link>
      </section>
    </>
  );
}
