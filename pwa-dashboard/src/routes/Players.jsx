import { useState } from 'react';
import { Link } from 'react-router-dom';
import Decor from '../../../shared/ui/Decor.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import { fetchOverview } from '../api/stats.js';
import dart from '../assets/dart.webp';
import { fmt, plural } from '../lib/format.js';
import { useApi } from '../lib/useApi.js';
import { useLeague } from '../lib/useLeague.jsx';
import { playerPath, usePlayers } from '../lib/usePlayers.jsx';
import { Flames } from '../ui/Flames.jsx';
import { RankRing } from '../ui/Rank.jsx';
import { Note } from '../ui/bricks.jsx';
import { fighterImage } from '../ui/fighters.js';
import './Players.css';

const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function Card({ player, position, minGames }) {
  const { of, seat } = usePlayers();
  const { label, fighter, decor } = of(player.name);
  return (
    <Link to={playerPath(player.name)} className="card" style={seat(player.name)}>
      <Decor id={decor} />
      {player.placed && <Flames streak={player.win_streak} />}
      <img alt="" src={fighterImage(fighter)} />
      {player.placed && <i className="disc">{position}</i>}
      <div>
        <b><Fit>{label}</Fit></b>
        <span><Fit>{player.title ?? player.level.name}</Fit></span>
        {player.placed
          ? <strong><RankRing rank={player.rank} />{fmt(player.elo)}</strong>
          : <em>{player.is_active ? `classé dans ${plural(minGames - player.games, 'partie')}` : 'parti de la ligue'}</em>}
      </div>
    </Link>
  );
}

/** Le casting de la ligue : tout le monde, du premier au dernier arrivé. */
export default function Players() {
  const { scope } = useLeague();
  const { of } = usePlayers();
  const [query, setQuery] = useState('');
  const { data, error, reload } = useApi(scope.join(), () => fetchOverview(scope));
  if (!data) {
    return error
      ? <main className="page"><Note onRetry={reload}>Impossible de charger les joueurs.</Note></main>
      : <main className="page page--wait" aria-busy="true"><span className="spinner" /></main>;
  }
  const wanted = plain(query.trim());
  const all = data.players.map((player, i) => ({ player, position: i + 1 }));
  const shown = all.filter(({ player }) => plain(`${of(player.name).label} ${player.name}`).includes(wanted));
  return (
    <main className="page players">
      <header className="players__head">
        <h1>{plural(all.length, 'joueur')}</h1>
        <label className="search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></svg>
          <input type="search" placeholder="Chercher" aria-label="Chercher un joueur" value={query} onChange={e => setQuery(e.target.value)} />
        </label>
      </header>
      <section className="cast">
        {shown.map(p => <Card key={p.player.id} {...p} minGames={data.min_games} />)}
        {!wanted && <Link to="/ligues" className="card card--invite" data-game="fiftyOne"><img alt="" src={dart} /><div><b>Inviter</b><span>avec le code de la ligue</span></div></Link>}
      </section>
      {shown.length === 0 && <Note>Personne ne s’appelle « {query.trim()} ».</Note>}
    </main>
  );
}
