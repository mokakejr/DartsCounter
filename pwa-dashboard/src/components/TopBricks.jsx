import { Link } from 'react-router-dom';
import ChallengeArt from '../../../shared/ui/ChallengeArt.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import ModeArt from '../../../shared/ui/ModeArt.jsx';
import { matchName } from '../../../shared/ui/brackets.js';
import { challengeOf } from '../../../shared/ui/challenges.js';
import dart from '../assets/dart.webp';
import { plural } from '../lib/format.js';
import { artOf, modeLabel } from '../lib/modes.js';
import { useAuth } from '../lib/useAuth.jsx';
import { useChallenges } from '../lib/useChallenges.js';
import { useCups } from '../lib/useCups.js';
import { trophyImageLarge } from '../lib/trophyArt.js';
import { useCountdown } from '../lib/useCountdown.js';
import { useLeague } from '../lib/useLeague.jsx';
import { useLive } from '../lib/useLive.js';
import { usePlayers } from '../lib/usePlayers.jsx';
import Dartboard from '../ui/Dartboard.jsx';
import { fetchEvening } from '../api/leagues.js';
import { useApi } from '../lib/useApi.js';
import { fighterImage } from '../ui/fighters.js';
import { COUNTER_URL } from './Shell.jsx';
import './TopBricks.css';

/** Une partie en cours : on la regarde depuis les gradins. */
function Live({ match }) {
  const { of } = usePlayers();
  const game = artOf(match.mode);
  return (
    <a className="tile-top tile-top--live" data-game={game} href={`${COUNTER_URL}/watch/${match.id}`}>
      <ModeArt game={game} />
      <div>
        <span><i />En direct{match.spectators > 0 && `, ${plural(match.spectators, 'spectateur')}`}</span>
        <b><Fit>{match.players.map(p => of(p).label).join(', ')}</Fit></b>
        <span>{modeLabel(match.mode)}</span>
      </div>
      <em className="go go--small">Regarder</em>
    </a>
  );
}

function Challenge({ challenge, me }) {
  const { title, mode, phase, max_tickets: max, entries } = challenge;
  const sprint = mode === 'FiftyOne';
  const live = phase === 'live';
  const until = useCountdown(live ? challenge.ends_at : challenge.starts_at);
  const left = entries.find(e => e.name === me)?.tickets_left ?? max;
  const mine = !live ? 'avant le départ' : left === 0 ? 'plus d’essai' : left === 1 ? 'dernier essai' : `encore ${left} essais`;
  const from = new Date(challenge.starts_at), to = new Date(challenge.ends_at);
  return (
    <Link className="tile-top" data-game={sprint ? 'killer' : challengeOf(mode).game} to="/tournois">
      {sprint ? <Dartboard part={live ? Math.max(0, Math.min(1, (to - Date.now()) / (to - from))) : 0} /> : <ChallengeArt mode={mode} />}
      <div><b><Fit>{title}</Fit></b><span>{live ? `encore ${until}${me ? `, ${mine}` : ''}` : `${until} ${mine}`}</span></div>
      {sprint && <img alt="" src={dart} />}
    </Link>
  );
}

/** Le tournoi en cours : ce qu'il y a à faire, d'abord pour moi. */
function Cup({ cup, me }) {
  const { of } = usePlayers();
  const ready = cup.matches.filter(m => m.game_id);
  const mine = ready.find(m => m.players.includes(me));
  const live = ready.find(m => m.live);
  const text = mine ? `À toi : ${matchName(cup, mine).toLowerCase()} contre ${of(mine.players.find(p => p !== me)).label}`
    : live ? `${matchName(cup, live)} en direct` : ready.length ? `${plural(ready.length, 'match')} à jouer` : 'Le tableau';
  return (
    <Link className="tile-top tile-top--cup" to={`/tournoi/${cup.id}`}>
      <div><b><Fit>{cup.title}</Fit></b><span>{text}</span></div>
      <img alt="" src={trophyImageLarge('dominator')} />
    </Link>
  );
}

const ENOUGH = 3; // parties, pour en faire une soirée
const FRESH = 18 * 3600_000;

/** La soirée qui vient de se jouer, ou se joue : son image à partager. */
function Evening({ league, evening }) {
  const { of, seat } = usePlayers();
  const { label, fighter } = of(evening.star);
  return (
    <Link className="tile-top tile-top--night" style={seat(evening.star)} to={`/soiree/${league}`}>
      <div><b><Fit>{evening.title.split(' ').slice(0, 3).join(' ')}</Fit></b><span>{plural(evening.games, 'partie')}, {label} en tête</span></div>
      <img alt="" src={fighterImage(fighter)} />
    </Link>
  );
}

/** Ce qui se passe maintenant, en haut de la page Ligue. Rien ne se passe : rien ne s'affiche. */
export default function TopBricks() {
  const { player } = useAuth();
  const { scope, ours, leagues, activeLeague } = useLeague();
  const league = (activeLeague ?? leagues[0])?.id;
  const evening = useApi(league, () => fetchEvening(league)).data;
  const night = evening?.games >= ENOUGH && Date.now() - new Date(evening.last) < FRESH;
  const matches = useLive().filter(m => ours(m.players));
  const { rows } = useChallenges(scope);
  const cups = useCups(scope, 10_000).cups?.filter(c => !c.champion) ?? [];
  const open = rows?.filter(t => t.phase !== 'past').sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at)) ?? [];
  if (!night && !matches.length && !open.length && !cups.length) return null;
  return (
    <section className="now">
      {cups.map(c => <Cup key={c.id} cup={c} me={player?.name} />)}
      {matches.map(m => <Live key={m.id} match={m} />)}
      {night && <Evening league={league} evening={evening} />}
      {open.map(t => <Challenge key={t.id} challenge={t} me={player?.name} />)}
    </section>
  );
}
