import { useEffect, useState } from 'react';
import { apiGet } from '../api/client.js';

const EVERY = 10_000;

/** Les parties en cours où joue quelqu'un de la ligue (tout le monde sans ligue). */
export function useLive(players) {
  const [matches, setMatches] = useState([]);
  useEffect(() => {
    let alive = true;
    const poll = () => {
      if (document.hidden) return; // onglet caché : on économise l'API et la batterie
      apiGet('/live/matches').then(rows => alive && setMatches(rows)).catch(() => alive && setMatches([]));
    };
    poll();
    const t = setInterval(poll, EVERY);
    return () => { alive = false; clearInterval(t); };
  }, []);
  return matches.filter(m => m.started && !m.finished && (!players || m.players.some(p => players.includes(p))));
}
