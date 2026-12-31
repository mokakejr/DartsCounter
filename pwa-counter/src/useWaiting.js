import { useEffect, useState } from 'react';
import { apiGet } from './api/client.js';

const EVERY = 5000;

/** Les parties à distance qui attendent un joueur, pour l'accueil. `known` : ceux
 *  qui jouent sur cet appareil ; les parties d'une autre ligue ne sortent pas. */
export default function useWaiting(known) {
  const [matches, setMatches] = useState([]);
  const query = known.map(p => `player=${encodeURIComponent(p)}`).join('&');
  useEffect(() => {
    let alive = true;
    // Rien de neuf : on garde la même liste, l'accueil ne se redessine pas.
    const keep = list => alive && setMatches(old => (JSON.stringify(old) === JSON.stringify(list) ? old : list));
    const ask = () => { if (!document.hidden) apiGet(`/live/waiting?${query}`).then(keep).catch(() => keep([])); };
    ask();
    const timer = setInterval(ask, EVERY);
    document.addEventListener('visibilitychange', ask);
    return () => { alive = false; clearInterval(timer); document.removeEventListener('visibilitychange', ask); };
  }, [query]);
  return matches;
}
