import { useState } from 'react';
import { Link } from 'react-router-dom';
import Fit from '../../../shared/ui/Fit.jsx';
import * as api from '../api/leagues.js';
import { dayOf, fmt } from '../lib/format.js';
import { opensAt } from '../lib/hours.js';
import { useApi } from '../lib/useApi.js';
import { useAuth } from '../lib/useAuth.jsx';
import { playerPath, usePlayers } from '../lib/usePlayers.jsx';
import Head from '../ui/Head.jsx';
import { Title } from '../ui/bricks.jsx';
import { fighterImage } from '../ui/fighters.js';
import './LeagueLog.css';

const TITLES = {
  USURPATION: 'Coup d’État', CLEAN_SWEEP: 'Contrat rempli', STREAK_BROKEN: 'Fin de série', PHENIX: 'Le phénix',
  REMONTADA: 'La remontada', SEASON_END: 'Fin de saison', TOURNAMENT_END: 'Challenge terminé',
};

function Entry({ event, league, token, me }) {
  const { seat } = usePlayers();
  const [respects, setRespects] = useState(event.respect_count);
  const [thanked, setThanked] = useState(false);
  const [provoked, setProvoked] = useState(null); // ce que le bouton dit une fois touché
  const provoke = () => api.provokeEvent(token, league.id, event.id).then(() => setProvoked('Provoqué'))
    .catch(e => setProvoked(e.status === 409 ? 'Pas de salon' : e.detail?.closed ? opensAt() ?? 'À 9 h' : e.status === 429 ? 'Une fois par jour' : null));
  const who = event.actor?.name ?? event.target?.name;
  return (
    <article className="log__row" style={who ? seat(who) : undefined}>
      {who && <Link to={playerPath(who)}><Head name={who} size={52} /></Link>}
      <div>
        <b>{TITLES[event.event_type] ?? 'Dans la ligue'}</b>
        <p>{event.story_text}</p>
        <small>{dayOf(event.created_at)}</small>
      </div>
      <footer>
        <button type="button" disabled={thanked} onClick={() => api.respectEvent(token, league.id, event.id).then(r => { setRespects(r.respect_count); setThanked(true); }).catch(() => {})}>Respect{respects > 0 && <i>{respects}</i>}</button>
        {event.target && event.target.id !== me.id && (
          <button type="button" disabled={provoked !== null || opensAt() !== null} onClick={provoke}>{provoked ?? 'Provoquer'}</button>
        )}
      </footer>
    </article>
  );
}

/** Ce qui s'est passé dans la ligue, raconté par le serveur. */
export default function LeagueLog({ league }) {
  const { player, token } = useAuth();
  const { data } = useApi(league && token ? league.id : null, () => api.fetchLeagueEvents(token, league.id, { limit: 6 }));
  if (!player || !data?.length) return null;
  return <section className="log"><Title>Dans la ligue</Title><div>{data.map(e => <Entry key={e.id} event={e} league={league} token={token} me={player} />)}</div></section>;
}

const RECORDS = [
  ['REGNE', 'Le règne', 'jours au sommet', 'mexicain'], ['TUEUR_A_GAGES', 'Tueur à gages', 'parties parfaites', 'killer'],
  ['STAKHANOVISTE', 'Stakhanoviste', 'parties jouées', 'fiftyOne'], ['REMONTADA', 'La remontada', 'points renversés', 'x501'],
];

/** Les records de la ligue. Un record sans tenant reste à prendre. */
export function Records({ league }) {
  const { token } = useAuth();
  const { of } = usePlayers();
  const { data } = useApi(league && token ? league.id : null, () => api.fetchPantheon(token, league.id));
  if (!data?.length) return null;
  const held = Object.fromEntries(data.map(r => [r.pillar, r]));
  return (
    <section><Title>Records</Title>
      <div className="tiles">
        {RECORDS.map(([id, name, unit, game]) => {
          const holder = held[id]?.holder?.name;
          return (
            <article key={id} className="record" data-game={game}>
              {holder && <img alt="" src={fighterImage(of(holder).fighter)} />}
              <div><strong>{holder ? fmt(held[id].value) : '?'}</strong><b><Fit>{name}</Fit></b><span>{holder ? `${unit}, ${of(holder).label}` : 'à prendre'}</span></div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
