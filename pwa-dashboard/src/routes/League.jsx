import { useState } from 'react';
import { Link } from 'react-router-dom';
import Fit from '../../../shared/ui/Fit.jsx';
import { fetchYear } from '../api/players.js';
import { fetchLatestTrophies, fetchOverview } from '../api/stats.js';
import LeagueLog, { Records } from '../components/LeagueLog.jsx';
import TopBricks from '../components/TopBricks.jsx';
import YearBrick from '../components/YearBrick.jsx';
import TrophyBrick from '../components/TrophyBrick.jsx';
import { fmt, pct } from '../lib/format.js';
import { storySeason, storyYear, yearSeen } from '../lib/year.js';
import { artOf, modeLabel } from '../lib/modes.js';
import { useApi } from '../lib/useApi.js';
import { useAuth } from '../lib/useAuth.jsx';
import { useLeague } from '../lib/useLeague.jsx';
import { playerPath, usePlayers } from '../lib/usePlayers.jsx';
import { useWide } from '../lib/useWide.js';
import { Flame, heat } from '../ui/Flames.jsx';
import Head from '../ui/Head.jsx';
import Race from '../ui/Race.jsx';
import { RankRing, rankName } from '../ui/Rank.jsx';
import { Duel, FighterBrick, Form, GameBrick, Note, Title } from '../ui/bricks.jsx';
import './League.css';

// Une couleur de ligne par place, celles du tableau du Cricket.
const ROW = [1, 3, 4, 5, 6, 7, 8, 9, 10];
export const rowColor = i => ({ '--row': `var(--ck-${ROW[Math.min(i, ROW.length - 1)]})` });

/** Le classement, comme le tableau du Cricket : une ligne par joueur. */
function Ladder({ players, season, minGames, me }) {
  const { of } = usePlayers();
  const [all, setAll] = useState(false);
  const placed = players.filter(p => p.placed), rest = players.filter(p => !p.placed);
  return (
    <section className="board ladder">
      <header className="board__head">
        <h2>Classement</h2><i>Elo</i>
        {['Rang', 'Forme', 'Victoires', 'Record'].map(t => <i key={t} className="board__wide">{t}</i>)}
      </header>
      {placed.map((p, i) => (
        <Link key={p.id} to={playerPath(p.name)} className={`board__row${p.name === me ? ' board__row--me' : ''}`} style={rowColor(i)}>
          <span className="board__place">{i + 1}</span><Head name={p.name} size={48} />
          <b className="board__name">
            <span className="board__line">
              <Fit>{of(p.name).label}</Fit>
              {heat(p.win_streak) > 0 && <span className={`board__fire heat--${heat(p.win_streak)}`} title={`${p.win_streak} victoires d’affilée`}><Flame />{p.win_streak}</span>}
            </span>
            <small className="board__narrow"><RankRing rank={p.rank} />{rankName(p.rank)}</small>
          </b>
          <strong className="board__elo">{fmt(p.elo)}</strong>
          <span className="board__wide"><RankRing rank={p.rank} size={40} />{rankName(p.rank)}</span>
          <span className="board__wide"><Form results={p.form} /></span>
          <span className="board__wide board__num">{pct(p.wins, p.games)} %</span>
          <span className="board__wide board__num">{fmt(p.record)}</span>
        </Link>
      ))}
      {rest.length > 0 && !all && (
        <button type="button" className="board__rest" onClick={() => setAll(true)}>
          <span>{rest.slice(0, 5).map(p => <Head key={p.id} name={p.name} size={36} />)}</span>
          <em>{rest.length === 1 ? 'Un joueur' : `${rest.length} joueurs`} à moins de {minGames} parties</em>
        </button>
      )}
      {all && rest.map(p => (
        <Link key={p.id} to={playerPath(p.name)} className="board__row board__row--out">
          <span className="board__place" /><Head name={p.name} size={48} />
          <b className="board__name"><Fit>{of(p.name).label}</Fit></b>
          <em>{p.is_active ? `encore ${minGames - p.games} partie${minGames - p.games > 1 ? 's' : ''}` : 'parti de la ligue'}</em>
        </Link>
      ))}
      <p className="ladder__season">{season && <span>{season}</span>}<Link to="/palmares">Saisons passées</Link></p>
    </section>
  );
}

function Modes({ modes, value, onPick }) {
  if (modes.length < 2 && !value) return null;
  return (
    <div className="modes" role="group" aria-label="Classement par jeu">
      <button type="button" className={value ? '' : 'is-on'} aria-pressed={!value} onClick={() => onPick(null)}>Général</button>
      {modes.map(({ mode }) => (
        <button key={mode} type="button" data-game={artOf(mode)} className={value === mode ? 'is-on' : ''} aria-pressed={value === mode} onClick={() => onPick(mode)}>{modeLabel(mode)}</button>
      ))}
    </div>
  );
}

export default function League() {
  const { player } = useAuth();
  const { scope, activeLeague, leagues } = useLeague();
  const wide = useWide();
  const [mode, setMode] = useState(null);
  const key = scope.join();
  const year = storyYear();
  const { data: myYear } = useApi(player && storySeason() && !yearSeen(player.name, year) ? `${player.name}:${year}` : null, () => fetchYear(player.name, year));
  const { data, error, reload } = useApi(`${key}:${mode ?? ''}`, () => fetchOverview(scope, mode));
  const { data: trophies } = useApi(key, () => fetchLatestTrophies(scope));

  if (!data) {
    return error
      ? <main className="page"><Note onRetry={reload}>Impossible de charger la ligue.</Note></main>
      : <main className="page page--wait" aria-busy="true"><span className="spinner" /></main>;
  }
  const { players, curves, duel, recent } = data;
  const podium = players.filter(p => p.placed).slice(0, 3);
  const me = player?.name;
  return (
    <main className="page league">
      <TopBricks />
      {myYear?.games > 0 && <YearBrick name={me} year={year} mine />}
      {podium.length > 0
        ? <section className={`podium podium--${podium.length}`}>{podium.map((p, i) => <FighterBrick key={p.id} player={p} position={i + 1} big={i === 0} live />)}</section>
        : <Note>Personne n’est encore classé{mode ? ` au ${modeLabel(mode)}` : ''} cette saison : il faut {data.min_games} parties.</Note>}
      <Modes modes={data.modes} value={mode} onPick={setMode} />
      <Ladder players={mode ? players.filter(p => p.games > 0) : players} season={data.season} minGames={data.min_games} me={me} />
      {curves.length > 1 && curves[0].points.length > 2 && (
        <section className={`race-brick${duel ? '' : ' race-brick--full'}`} data-game="x501">
          <h2>La course</h2>
          <Race curves={curves} me={me} width={wide ? (duel ? 590 : 1220) : 358} height={wide ? 420 : 320} head={wide ? 46 : 38} label={wide ? 104 : 72} />
        </section>
      )}
      {duel && <section className="closest"><Title>Le duel serré</Title><Duel a={duel.a} b={duel.b} scores={[duel.a_wins, duel.b_wins]} /></section>}
      {recent.length > 0 && <section><Title more="Tout voir" to="/parties">Dernières parties</Title><div className="tiles">{recent.slice(0, 4).map(g => <GameBrick key={g.id} game={g} />)}</div></section>}
      {trophies?.length > 0 && <section><Title more="Tous" to="/trophees">Derniers trophées</Title><div className="tiles">{trophies.map(t => <TrophyBrick key={t.id + t.player} trophy={t} />)}</div></section>}
      <LeagueLog league={activeLeague ?? (leagues.length === 1 ? leagues[0] : null)} />
      <Records league={activeLeague ?? (leagues.length === 1 ? leagues[0] : null)} />
    </main>
  );
}
