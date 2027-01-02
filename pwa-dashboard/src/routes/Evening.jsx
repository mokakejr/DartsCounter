import { Link, useParams } from 'react-router-dom';
import { fetchEvening, fetchEveningCard } from '../api/leagues.js';
import ShareImage from '../components/ShareImage.jsx';
import { plural } from '../lib/format.js';
import { useApi } from '../lib/useApi.js';
import './Evening.css';

const length = s => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };

/** Le bilan d'une soirée : l'image à envoyer, et les soirées d'avant. */
export default function Evening() {
  const { league, day } = useParams();
  const { data, loading, error, reload } = useApi(`${league}:${day ?? ''}`, () => fetchEvening(league, day));
  if (error) return <main className="page page--wait"><p>Impossible de lire cette soirée.</p><button type="button" className="go" onClick={reload}>Réessayer</button></main>;
  if (loading && !data) return <main className="page page--wait" aria-busy="true"><span className="spinner" /></main>;
  if (!data) return <main className="page page--wait"><p>Pas encore de partie ici. Le bilan se fait tout seul dès que vous jouez.</p><Link className="go" to="/">Retour à la ligue</Link></main>;
  const to = d => `/soiree/${league}/${d}`;
  return (
    <main className="page evening">
      <ShareImage className="evening__card" id={`${league}:${data.day}:${data.last}`} load={() => fetchEveningCard(league, data.day)} file={`soiree-${data.day}`} alt={`${data.title}, en une image`}>
        <header><h1>{data.title}</h1><p>{plural(data.games, 'partie')}, {plural(data.players, 'joueur')}, {length(data.seconds)} de jeu</p></header>
        <nav>
          {data.previous && <Link to={to(data.previous)}>La fois d’avant</Link>}
          {data.next && <Link to={to(data.next)}>La fois d’après</Link>}
        </nav>
      </ShareImage>
    </main>
  );
}
