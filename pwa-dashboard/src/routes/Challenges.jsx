import { useState } from 'react';
import { Link } from 'react-router-dom';
import Fit from '../../../shared/ui/Fit.jsx';
import { PapelPicado } from '../../../shared/ui/MuertosDecor.jsx';
import { createTournament, enterTournament } from '../api/tournaments.js';
import dart from '../assets/dart.webp';
import { useAction } from '../components/LeagueSheets.jsx';
import { COUNTER_URL } from '../components/Shell.jsx';
import { plural } from '../lib/format.js';
import { useAuth } from '../lib/useAuth.jsx';
import { useChallenges } from '../lib/useChallenges.js';
import { useCountdown } from '../lib/useCountdown.js';
import { useLeague } from '../lib/useLeague.jsx';
import { playerPath, usePlayers } from '../lib/usePlayers.jsx';
import Dartboard from '../ui/Dartboard.jsx';
import Head from '../ui/Head.jsx';
import Picks from '../ui/Picks.jsx';
import Sheet from '../ui/Sheet.jsx';
import Tally from '../ui/Tally.jsx';
import { Title } from '../ui/bricks.jsx';
import { duelImage, fighterImage } from '../ui/fighters.js';
import { rowColor } from './League.jsx';
import './Challenges.css';

const RULE = 'Finir un 51 avec le moins de fléchettes possible';
const ordinal = n => (n === 1 ? '1er' : `${n}e`);
const Dart = ({ off }) => <img className={`shaft${off ? ' shaft--off' : ''}`} alt="" src={dart} />;

function Clock({ challenge }) {
  const { title, starts_at: from, ends_at: to } = challenge;
  const left = useCountdown(to);
  return (
    <section className="clock" data-game="killer">
      <Dartboard part={Math.max(0, Math.min(1, (new Date(to) - Date.now()) / (new Date(to) - new Date(from))))} />
      <div className="clock__text"><h1><Fit>{title}</Fit></h1><p>{RULE}</p></div>
      <div className="clock__left"><b>{left}</b><span>avant la fin</span></div>
    </section>
  );
}

/** Mes essais : le meilleur, et ceux qui restent. */
function Tries({ challenge, me }) {
  const { of, seat } = usePlayers();
  const { id, max_tickets: max, entries } = challenge;
  if (!me) return <section className="tries tries--out" style={{ '--seat': 'var(--mx-orange)' }}><div><h2>À toi de jouer</h2><span>Connecte-toi pour avoir tes essais.</span></div><div className="tries__go"><Link className="go" to="/login?next=/tournois">Connexion</Link></div></section>;
  const mine = entries.find(e => e.name === me), left = mine?.tickets_left ?? max;
  const scored = entries.filter(e => e.best_value !== null).length;
  return (
    <section className="tries" style={seat(me)}>
      <img className="tries__me" alt="" src={duelImage(of(me).fighter)} />
      <div className="tries__best">
        {mine?.best_value != null
          ? <><span>Mon meilleur essai</span><strong>{mine.best_value}</strong><span>fléchettes, {ordinal(mine.rank)} sur {scored}</span></>
          : <><span>Il me reste</span><strong>{left}</strong><span>{left > 1 ? 'essais' : 'essai'}, le meilleur compte</span></>}
      </div>
      <div className="tries__go">
        <p>{Array.from({ length: Math.min(max, 6) }, (_, i) => <Dart key={i} off={i >= left} />)}</p>
        {left > 0
          ? <a className="go" href={`${COUNTER_URL}/essai/${id}?name=${encodeURIComponent(me)}`}>{left === 1 ? 'Dernier essai' : 'Lancer un essai'}</a>
          : <span className="go is-spent">Plus d’essai</span>}
      </div>
    </section>
  );
}

function Standing({ challenge, me }) {
  const { of } = usePlayers();
  const rows = challenge.entries.filter(e => e.best_value !== null || e.attempt_in_progress || e.tickets_used > 0);
  return (
    <section className="board standing">
      <header className="board__head"><h2>Classement</h2><i>Fléchettes</i></header>
      {rows.map((e, i) => (
        <Link key={e.player_id} to={playerPath(e.name)} className={`board__row${e.name === me ? ' board__row--me' : ''}`} style={rowColor(i)}>
          <span className="board__place">{e.rank ?? ''}</span><Head name={e.name} size={48} />
          <b className="board__name"><Fit>{of(e.name).label}</Fit><small>{e.attempt_in_progress ? <span className="is-trying">essai en cours</span> : e.tickets_left ? `encore ${plural(e.tickets_left, 'essai')}` : 'plus d’essai'}</small></b>
          <span className="board__wide">{e.best_value !== null && <Tally n={e.best_value} row={6} />}</span>
          <strong className="board__elo">{e.best_value ?? ''}</strong>
        </Link>
      ))}
      {rows.length === 0 && <p className="standing__none">Personne n’a encore essayé.</p>}
    </section>
  );
}

function Next({ challenge, me, onChange }) {
  const { of } = usePlayers();
  const [error, busy, run] = useAction();
  const left = useCountdown(challenge.starts_at);
  const names = challenge.entries.map(e => e.name), going = names.includes(me);
  return (
    <section className="next" data-game="mexicain"><PapelPicado className="next__papel" />
      <div className="next__row" aria-hidden="true">{names.slice(0, 3).map(n => <img key={n} alt="" src={fighterImage(of(n).fighter)} />)}</div>
      <div><h2><Fit>{challenge.title}</Fit></h2><strong>{left}</strong><span>avant le départ</span></div>
      <p>{names.slice(0, 5).map(n => <Head key={n} name={n} size={44} />)}<em>{names.length ? plural(names.length, 'inscrit') : 'personne pour l’instant'}</em></p>
      {error && <p className="fail">{error}</p>}
      {me && <button type="button" className="go" disabled={busy || going} onClick={() => run(() => enterTournament(challenge.id, me).then(onChange))}>{going ? 'Tu en es' : 'J’en suis'}</button>}
    </section>
  );
}

const STEP = [[1, 0.84], [0, 1], [2, 0.72]]; // le vainqueur au milieu
function Podium({ challenge }) {
  const { of, seat } = usePlayers();
  const top = challenge.entries.filter(e => e.rank && e.best_value !== null).sort((a, b) => a.rank - b.rank).slice(0, 3);
  return (
    <article className="podium-card">
      {top.length > 0 && <div className="podium-card__steps">{STEP.map(([i, height]) => top[i] && (
        <Link key={i} to={playerPath(top[i].name)} style={{ ...seat(top[i].name), '--h': height }}><img alt="" src={fighterImage(of(top[i].name).fighter)} /><p><b>{top[i].best_value}</b><span><Fit>{of(top[i].name).label}</Fit></span></p></Link>
      ))}</div>}
      <h3>{challenge.title}</h3>
      <span>{top.length ? '' : 'personne n’a essayé, '}fini le {new Date(challenge.ends_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</span>
    </article>
  );
}

/** Lancer un Sprint 51 : il part tout de suite. */
function Launch({ leagues, token, onDone, onClose }) {
  const [league, setLeague] = useState(leagues[0].id);
  const [title, setTitle] = useState('Sprint 51');
  const [days, setDays] = useState(2);
  const [tries, setTries] = useState(3);
  const [error, busy, run] = useAction();
  const start = async e => {
    e.preventDefault();
    const now = Date.now();
    const ok = await run(() => createTournament(token, {
      league_id: league, title: title.trim(), mode: 'FiftyOne', goal: 'fewest_darts', max_tickets: tries,
      starts_at: new Date(now).toISOString(), ends_at: new Date(now + days * 86400000).toISOString(),
    }).then(onDone));
    if (ok) onClose();
  };
  return (
    <Sheet title="Lancer un challenge" onClose={onClose}>
      <h2>Lancer un challenge</h2>
      <p className="sheet__text">{RULE}. Seul le meilleur essai compte.</p>
      <form onSubmit={start} style={{ display: 'grid', gap: 12 }}>
        {leagues.length > 1 && <div className="field"><span>Dans</span><Picks label="Ligue" options={leagues.map(l => [l.id, l.name])} value={league} onChange={setLeague} /></div>}
        <label className="field"><span>Nom</span><input value={title} maxLength={60} onChange={e => setTitle(e.target.value)} /></label>
        <div className="field"><span>Pendant</span><Picks row label="Durée" options={[[1, '1 jour'], [2, '2 jours'], [7, '1 semaine']]} value={days} onChange={setDays} /></div>
        <div className="field"><span>Essais</span><Picks row label="Essais par joueur" options={[[1, '1'], [3, '3'], [5, '5']]} value={tries} onChange={setTries} /></div>
        {error && <p className="fail">{error}</p>}
        <button className="go" disabled={busy || !title.trim()}>Lancer</button>
      </form>
    </Sheet>
  );
}

export default function Challenges() {
  const { player, token } = useAuth();
  const { activeLeague, leagues, scope } = useLeague();
  const { rows, reload } = useChallenges(scope, true);
  const [launching, setLaunching] = useState(false);
  const me = player?.name;

  if (!leagues.length) {
    return <main className="page challenges"><section className="empty" data-game="killer"><img alt="" src={dart} /><h1>Challenges</h1><p>Un défi pour toute la ligue, à jouer quand tu veux. Il te faut une ligue.</p><Link className="go" to={player ? '/ligues' : '/login?next=/ligues'}>{player ? 'Trouver une ligue' : 'Connexion'}</Link></section></main>;
  }
  if (!rows) return <main className="page page--wait" aria-busy="true"><span className="spinner" /></main>;
  const phase = p => rows.filter(t => t.phase === p);
  const live = phase('live'), next = phase('upcoming'), past = phase('past');
  const mine = (activeLeague ? [activeLeague] : leagues).filter(l => l.owner_id !== null && (l.owner_id === player.id || l.members.find(m => m.name === me)?.role === 'admin'));
  const canLaunch = mine.length > 0;
  return (
    <main className="page challenges">
      {live.map(t => <div key={t.id} className="live-one"><Clock challenge={t} /><Tries challenge={t} me={me} /><Standing challenge={t} me={me} /></div>)}
      {!live.length && !next.length && <section className="empty" data-game="killer"><img alt="" src={dart} /><h1>Challenges</h1><p>{canLaunch ? 'Rien en cours. Lance un Sprint 51 : chacun a ses essais, le meilleur compte.' : 'Rien en cours. Le capitaine de la ligue peut en lancer un.'}</p>{canLaunch && <button type="button" className="go" onClick={() => setLaunching(true)}>Lancer un challenge</button>}</section>}
      {next.map(t => <Next key={t.id} challenge={t} me={me} onChange={reload} />)}
      {past.length > 0 && <section className="past"><Title>Déjà joués</Title><div>{past.map(t => <Podium key={t.id} challenge={t} />)}</div></section>}
      {canLaunch && (live.length > 0 || next.length > 0) && <button type="button" className="go go--launch" onClick={() => setLaunching(true)}>Lancer un challenge</button>}
      {launching && <Launch leagues={mine} token={token} onDone={reload} onClose={() => setLaunching(false)} />}
    </main>
  );
}
