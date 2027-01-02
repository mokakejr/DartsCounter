import { Suspense, useEffect } from 'react';
import { page } from '../lib/fresh.js';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import Decor from '../../../shared/ui/Decor.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import { PapelPicado } from '../../../shared/ui/MuertosDecor.jsx';
import { fetchProfile } from '../api/players.js';
import { fetchAchievements } from '../api/stats.js';
import LevelBrick from '../components/LevelBrick.jsx';
import TrophyBrick from '../components/TrophyBrick.jsx';
import YearBrick from '../components/YearBrick.jsx';
import { fmt, hours, monthName, pct, plural } from '../lib/format.js';
import { modeLabel } from '../lib/modes.js';
import { useApi } from '../lib/useApi.js';
import { useAuth } from '../lib/useAuth.jsx';
import { useLeague } from '../lib/useLeague.jsx';
import { usePlayers } from '../lib/usePlayers.jsx';
import { useWide } from '../lib/useWide.js';
import { storyYear } from '../lib/year.js';
import Calendar from '../ui/Calendar.jsx';
import Dartboard from '../ui/Dartboard.jsx';
import { Flame, Flames, Streak, heat } from '../ui/Flames.jsx';
import { RankRing, nextName, rankName } from '../ui/Rank.jsx';
import Tally from '../ui/Tally.jsx';
import Wave from '../ui/Wave.jsx';
import { Duel, GameBrick, Note, Title } from '../ui/bricks.jsx';
import LiveFighter from '../ui/LiveFighter.jsx';
import { prepare } from '../ui/live.js';
import { rowColor } from './League.jsx';
import './Player.css';

// La fléchette en 3D est lourde : chargée seulement pour qui en a une.
const Dart = page(() => import('../components/Dart.jsx'));

const DAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const RARITY = ['legendary', 'epic', 'rare', 'common'];

function Hero({ data, mine }) {
  const { of } = usePlayers();
  const { player, rank, position, min_games: min, season_games: games, win_streak: streak } = data;
  const hot = heat(streak);
  return (
    <section className={`hero${hot ? ` hero--fire heat--${hot}` : ''}`}>
      {player.decor ? <Decor id={player.decor} /> : <Dartboard part={rank.part} numbers />}<Flames streak={streak} /><LiveFighter fighter={player.fighter} />
      {hot > 0 && <span className="hero__streak"><Flame />{streak} d’affilée</span>}
      <div className="hero__text">
        {player.title && <span className="hero__title">{player.title}</span>}
        <h1><Fit>{of(player.name).label}</Fit>{position && <i className="disc">{position}</i>}</h1>
        <strong><Fit>{fmt(data.elo)}</Fit></strong>
        <p>
          <RankRing rank={rank} />
          <span><b>{rankName(rank)}</b>
            {!position && games < min ? `encore ${plural(min - games, 'partie')} pour être classé`
              : rank.remaining ? `encore ${plural(rank.remaining, 'point')} avant ${nextName(rank)}` : 'tout en haut'}</span>
        </p>
      </div>
      {mine && <Link to="/profile" className="hero__edit" aria-label="Changer mon perso et mon profil"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4.5L16.5 4l3.5 3.5L8.5 19 4 20Z" /></svg></Link>}
    </section>
  );
}

const Stat = ({ game, value, label, children }) => (
  <article className="stat" data-game={game}>{children}<div><strong><Fit>{value}</Fit></strong><span>{label}</span></div></article>
);

/** La période que montrent les chiffres : un mois, comme les saisons, ou tout. */
function Months({ months, value, onPick }) {
  if (months.length < 2) return null;
  return (
    <div className="modes months" role="group" aria-label="Période">
      <button type="button" className={value ? '' : 'is-on'} aria-pressed={!value} onClick={() => onPick(null)}>Depuis toujours</button>
      {months.map(m => <button key={m} type="button" className={value === m ? 'is-on' : ''} aria-pressed={value === m} onClick={() => onPick(m)}>{monthName(m)}</button>)}
    </div>
  );
}

function Stats({ data }) {
  const { games, wins, games_total: total, seconds, win_streak: streak, best_win_streak: best, month } = data;
  return (
    <section className="stats">
      <Stat game="cricket" value={`${pct(wins, games)} %`} label={`${plural(wins, 'victoire')} sur ${games} ${month ? `en ${monthName(month, true)}` : 'en tout'}`}><Dartboard part={games ? wins / games : 0} /></Stat>
      {month
        ? <Stat game="killer" value={best} label="victoires d’affilée, sa meilleure série"><Streak n={best} /></Stat>
        : <Stat game="killer" value={streak} label={`série en cours, record ${best}`}><Streak n={streak} /></Stat>}
      <Stat game="fiftyOne" value={total} label={total > 1 ? 'parties jouées' : 'partie jouée'}><Tally n={total} /></Stat>
      <Stat game="mexicain" value={hours(seconds)} label={total ? `de jeu, ${Math.round(seconds / 60 / total)} min la partie` : 'de jeu'}><PapelPicado className="stat__papel" /></Stat>
    </section>
  );
}

/** Ses jeux, dans l'ordre de son Elo : la même table que le classement. */
function Modes({ modes }) {
  return (
    <section className="board bymode">
      <header className="board__head"><h2>Par jeu</h2><i>Elo</i><i className="board__wide">Rang</i><i className="board__wide">Victoires</i></header>
      {modes.map((m, i) => (
        <div key={m.mode} className="board__row" style={rowColor(i)}>
          <b className="board__name"><Fit>{modeLabel(m.mode)}</Fit><small>{plural(m.wins, 'victoire')} sur {m.games}</small></b>
          <strong className="board__elo">{m.elo !== null && fmt(m.elo)}</strong>
          <span className="bymode__rank">{m.rank && <><RankRing rank={m.rank} size={40} /><em>{rankName(m.rank)}</em></>}</span>
          <span className="board__wide board__num">{pct(m.wins, m.games)} %</span>
        </div>
      ))}
    </section>
  );
}

/** Ce que le joueur a mis à lui : sa photo, sa fléchette. */
function Own({ player }) {
  if (!player.avatar_url && !player.flight_image_url) return null;
  return (
    <section className="own">
      {player.flight_image_url && (
        <article className="own__dart"><h2>Sa fléchette</h2>
          <Suspense fallback={null}>
            <Dart accentColor={player.accent_color} flightImageUrl={player.flight_image_url} flightCropA={player.flight_crop_a} flightCropB={player.flight_crop_b} flightMode={player.flight_mode} />
          </Suspense>
        </article>
      )}
      {player.avatar_url && <article className="own__photo"><h2>Sa photo</h2><img alt="" src={player.avatar_url} /></article>}
    </section>
  );
}

export default function Player() {
  const { name } = useParams();
  const { player: me } = useAuth();
  const { activeLeague, leagues } = useLeague();
  const { of, seat, ready: known } = usePlayers();
  const wide = useWide();
  const [query, setQuery] = useSearchParams();
  const asked = query.get('mois');
  const league = activeLeague ?? (leagues.length === 1 ? leagues[0] : null);
  const { data, error, fresh, reload } = useApi(`${name}:${league?.id ?? ''}:${asked ?? ''}`, () => fetchProfile(name, league?.id, asked));
  const fighter = known ? of(name).fighter : null;
  useEffect(() => prepare(fighter), [fighter]); // pendant que ses chiffres arrivent
  const { data: trophies } = useApi(name, () => fetchAchievements({ player: name, season: 'all' }));

  if (!data || (!fresh && data.player.name !== name)) {
    return error
      ? <main className="page"><Note onRetry={error.status === 404 ? undefined : reload}>{error.status === 404 ? `Personne ne s’appelle ${name}.` : 'Impossible de charger ce joueur.'}</Note></main>
      : <main className="page page--wait" aria-busy="true"><span className="spinner" /></main>;
  }
  const { curve, duels, calendar, recent, weekday, month, months } = data;
  const mine = me?.name === name, year = storyYear();
  const won = trophies?.filter(t => t.unlocked) ?? [];
  const best = [...won].sort((a, b) => RARITY.indexOf(a.rarity?.key ?? a.rarity) - RARITY.indexOf(b.rarity?.key ?? b.rarity)).slice(0, 4);
  const busiest = Math.max(0, ...Object.values(calendar));
  return (
    <main className="page player" style={seat(name)}>
      <Hero data={data} mine={mine} />
      {months.some(m => m.startsWith(year)) && <YearBrick name={name} year={year} mine={mine} />}
      <Months months={months} value={month} onPick={m => setQuery(m ? { mois: m } : {}, { replace: true, preventScrollReset: true })} />
      {months.length > 0 && (
        <section className="wave-brick">
          <header><h2>{mine ? 'Mon Elo' : 'Son Elo'}</h2>{curve.length > 2 && <span>Record <b>{fmt(data.record)}</b></span>}</header>
          {curve.length > 2
            ? <Wave name={name} points={curve} tiers={data.tiers} width={wide ? 740 : 358} height={wide ? 366 : 210} head={wide ? 56 : 44} />
            : <p>Pas assez de parties{month ? ` en ${monthName(month, true)}` : ''} pour une courbe.</p>}
        </section>
      )}
      <Stats data={data} />
      {data.modes.length > 0 && <Modes modes={data.modes} />}
      {duels.length > 0 && <section className="rivals"><Title>{mine ? 'Mes duels' : 'Ses duels'}</Title><div>{duels.slice(0, 4).map(d => <Duel key={d.b} small a={name} b={d.b} scores={[d.a_wins, d.b_wins]} />)}</div></section>}
      {data.games_total > 0 && (
        <section className="calendar">
          <h2>{weekday === null ? 'Ses parties' : `Plutôt le ${DAYS[weekday]}`}</h2>
          <Calendar counts={calendar} weeks={wide ? 53 : 18} />
          <p>Record : {plural(busiest, 'partie')} le même jour</p>
        </section>
      )}
      {recent.length > 0 && <section><Title more="Tout voir" to={`/parties?joueur=${encodeURIComponent(name)}`}>Dernières parties</Title><div className="tiles">{recent.slice(0, 4).map(g => <GameBrick key={g.id} game={g} />)}</div></section>}
      {trophies && <section><Title more={`${won.length} sur ${trophies.length}`} to={mine ? '/trophees' : `/trophees?joueur=${encodeURIComponent(name)}`}>Trophées</Title>
        {best.length > 0 ? <div className="tiles">{best.map(t => <TrophyBrick key={t.id} trophy={t} />)}</div> : <Note>{of(name).label} n’a pas encore de trophée.</Note>}</section>}
      <LevelBrick level={data.level} />
      <Own player={data.player} />
    </main>
  );
}
