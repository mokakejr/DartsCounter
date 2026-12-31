import { useState } from 'react';
import { Link } from 'react-router-dom';
import Fit from '../../../shared/ui/Fit.jsx';
import { fetchPalmares } from '../api/leagues.js';
import { fmt, pct, plural } from '../lib/format.js';
import { useApi } from '../lib/useApi.js';
import { useAuth } from '../lib/useAuth.jsx';
import { useLeague } from '../lib/useLeague.jsx';
import { playerPath, usePlayers } from '../lib/usePlayers.jsx';
import Head from '../ui/Head.jsx';
import { RankRing, parseRank, rankName } from '../ui/Rank.jsx';
import { Note } from '../ui/bricks.jsx';
import { fighterImage } from '../ui/fighters.js';
import { rowColor } from './League.jsx';
import './Seasons.css';

const day = d => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ');
const SHORT = 5;

function Season({ season }) {
  const { of, seat } = usePlayers();
  const [all, setAll] = useState(false);
  const { season_name: name, start_date: from, end_date: to, champion, standings } = season;
  const month = to?.slice(0, 7); // sa page s'ouvre sur ce mois-là
  const page = name => `${playerPath(name)}${month ? `?mois=${month}` : ''}`;
  const rows = all || standings.length === SHORT + 1 ? standings : standings.slice(0, SHORT);
  return (
    <section className="season">
      {champion && (
        <Link to={page(champion.name)} className="season__champion" style={seat(champion.name)}>
          <img alt="" src={fighterImage(of(champion.name).fighter)} /><div><span>Champion</span><b><Fit>{of(champion.name).label}</Fit></b></div>
        </Link>
      )}
      <div className="board season__board">
        <header className="board__head"><h2>{name}</h2>{from && to && <i>du {day(from)} au {day(to)}</i>}</header>
        {!champion && <p className="season__none">Personne n’a joué assez de parties pour être champion.</p>}
        {rows.map((r, i) => {
          const rank = r.rank && parseRank(r.rank);
          return (
            <Link key={r.player.id} to={page(r.player.name)} className="board__row" style={rowColor(i)}>
              <span className="board__place">{r.position}</span><Head name={r.player.name} size={48} />
              <b className="board__name"><Fit>{of(r.player.name).label}</Fit><small>{rank && <><RankRing rank={rank} /><span className="season__wide">{rankName(rank)}</span></>}<span className="season__phone">{pct(r.wins, r.games)} % gagnées</span><span className="season__wide season__wins">{plural(r.wins, 'victoire')} sur {r.games}</span></small></b>
              <span className="season__wide season__pct"><b>{pct(r.wins, r.games)} %</b><small>de victoires</small></span>
              <strong className="board__elo">{fmt(r.rating)}</strong>
            </Link>
          );
        })}
        {standings.length > SHORT + 1 && <button type="button" className="go go--small season__more" onClick={() => setAll(!all)}>{all ? 'Réduire' : `Les ${standings.length - SHORT} autres`}</button>}
      </div>
    </section>
  );
}

/** Les classements figés, mois après mois. */
export default function Seasons() {
  const { token } = useAuth();
  const { activeLeague, leagues } = useLeague();
  const league = activeLeague ?? leagues.find(l => l.owner_id !== null) ?? leagues[0] ?? null;
  const { data, error, reload } = useApi(league && token ? league.id : null, () => fetchPalmares(token, league.id));
  return (
    <main className="page seasons">
      <h1>Saisons</h1>
      <p>Chaque mois, le classement est figé et la course repart.</p>
      {!league ? <Note>Il te faut une ligue pour voir ses saisons. <Link className="go go--small" to="/ligues">Trouver une ligue</Link></Note>
        : error ? <Note onRetry={reload}>Impossible de charger les saisons.</Note>
          : !data ? <span className="spinner" />
            : data.length === 0 ? <Note>Aucune saison terminée pour l’instant. La première sera figée au début du mois prochain.</Note>
              : data.map(s => <Season key={s.season_id} season={s} />)}
    </main>
  );
}
