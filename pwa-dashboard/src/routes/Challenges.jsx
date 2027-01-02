import { Link } from 'react-router-dom';
import Capsules from '../../../shared/ui/Capsules.jsx';
import ChallengeArt from '../../../shared/ui/ChallengeArt.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import { PapelPicado } from '../../../shared/ui/MuertosDecor.jsx';
import { challengeOf } from '../../../shared/ui/challenges.js';
import { enterTournament } from '../api/tournaments.js';
import dart from '../assets/dart.webp';
import { useAction } from '../components/LeagueSheets.jsx';
import { COUNTER_URL } from '../components/Shell.jsx';
import { plural } from '../lib/format.js';
import { useAuth } from '../lib/useAuth.jsx';
import { captainOf, useChallenges } from '../lib/useChallenges.js';
import { useCountdown } from '../lib/useCountdown.js';
import { useLeague } from '../lib/useLeague.jsx';
import { playerPath, usePlayers } from '../lib/usePlayers.jsx';
import Dartboard from '../ui/Dartboard.jsx';
import Head from '../ui/Head.jsx';
import Tally from '../ui/Tally.jsx';
import { Title } from '../ui/bricks.jsx';
import { duelImage, fighterImage } from '../ui/fighters.js';
import { rowColor } from './League.jsx';
import './Challenges.css';

const ordinal = n => (n === 1 ? '1er' : `${n}e`);
const Dart = ({ off }) => <img className={`shaft${off ? ' shaft--off' : ''}`} alt="" src={dart} />;

function Clock({ challenge }) {
  const { title, mode, rules, starts_at: from, ends_at: to, prizes } = challenge;
  const left = useCountdown(to);
  const sprint = mode === 'FiftyOne'; // la cible y sert de sablier
  return (
    <section className={`clock${sprint ? '' : ' clock--art'}`} data-game={sprint ? 'killer' : challengeOf(mode).game}>
      {sprint
        ? <Dartboard part={Math.max(0, Math.min(1, (new Date(to) - Date.now()) / (new Date(to) - new Date(from))))} />
        : <ChallengeArt mode={mode} />}
      <div className="clock__text"><h1><Fit>{title}</Fit></h1><p>{rules.text}</p><p className="clock__prizes">{prizes.map((n, i) => <span key={i}>{ordinal(i + 1)} <Capsules n={n} plus /></span>)}</p></div>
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
          ? <><span>Mon meilleur essai</span><strong>{mine.best_value}</strong><span>{challenge.unit}, {ordinal(mine.rank)} sur {scored}</span></>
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
  const { unit } = challenge;
  const rows = challenge.entries.filter(e => e.best_value !== null || e.attempt_in_progress || e.tickets_used > 0);
  const most = Math.max(1, ...rows.map(e => e.best_value ?? 0));
  const sticks = unit === 'fléchettes' && most <= 30; // au-delà, une barre se lit mieux que des bâtons
  return (
    <section className="board standing">
      <header className="board__head"><h2>Classement</h2><i className="standing__unit">{unit}</i></header>
      {rows.map((e, i) => (
        <Link key={e.player_id} to={playerPath(e.name)} className={`board__row${e.name === me ? ' board__row--me' : ''}`} style={rowColor(i)}>
          <span className="board__place">{e.rank ?? ''}</span><Head name={e.name} size={48} />
          <b className="board__name"><Fit>{of(e.name).label}</Fit><small>{e.attempt_in_progress ? <span className="is-trying">essai en cours</span> : e.tickets_left ? `encore ${plural(e.tickets_left, 'essai')}` : 'plus d’essai'}</small></b>
          <span className="board__wide">{e.best_value !== null && (sticks ? <Tally n={e.best_value} row={6} /> : <i className="standing__bar" style={{ width: `${(e.best_value / most) * 100}%` }} />)}</span>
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
      <span>{top.length ? `En ${challenge.unit}` : 'Personne n’a essayé'}, fini le {new Date(challenge.ends_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</span>
    </article>
  );
}

export default function Challenges() {
  const { player } = useAuth();
  const { activeLeague, leagues, scope } = useLeague();
  const { rows, reload } = useChallenges(scope, true);
  const me = player?.name;

  if (!leagues.length) {
    return <main className="page challenges"><section className="empty" data-game="killer"><img alt="" src={dart} /><h1>Challenges</h1><p>Un défi pour toute la ligue, à jouer quand tu veux. Il te faut une ligue.</p><Link className="go" to={player ? '/ligues' : '/login?next=/ligues'}>{player ? 'Trouver une ligue' : 'Connexion'}</Link></section></main>;
  }
  if (!rows) return <main className="page page--wait" aria-busy="true"><span className="spinner" /></main>;
  const phase = p => rows.filter(t => t.phase === p);
  const live = phase('live'), next = phase('upcoming'), past = phase('past');
  const canLaunch = captainOf(activeLeague ? [activeLeague] : leagues, player).length > 0;
  return (
    <main className="page challenges">
      {live.map(t => <div key={t.id} className="live-one"><Clock challenge={t} /><Tries challenge={t} me={me} /><Standing challenge={t} me={me} /></div>)}
      {!live.length && !next.length && <section className="empty" data-game="killer"><img alt="" src={dart} /><h1>Challenges</h1><p>{canLaunch ? 'Rien en cours. Choisis-en un parmi dix, ou crée le tien : chacun a ses essais, le meilleur compte.' : 'Rien en cours. Le capitaine de la ligue peut en lancer un.'}</p>{canLaunch && <Link className="go" to="/tournois/nouveau">Lancer un challenge</Link>}</section>}
      {next.map(t => <Next key={t.id} challenge={t} me={me} onChange={reload} />)}
      {past.length > 0 && <section className="past"><Title>Déjà joués</Title><div>{past.map(t => <Podium key={t.id} challenge={t} />)}</div></section>}
      {canLaunch && (live.length > 0 || next.length > 0) && <Link className="go go--launch" to="/tournois/nouveau">Lancer un challenge</Link>}
    </main>
  );
}
