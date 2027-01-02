import { useEffect, useState } from 'react';
import { apiGet } from '../api/client.js';

const EVERY = 10_000;

/** Les parties en cours. */
export function useLive(every = EVERY) {
  const [matches, setMatches] = useState([]);
  useEffect(() => {
    let alive = true;
    const poll = () => {
      if (document.hidden) return; // onglet caché : on économise l'API et la batterie
      apiGet('/live/matches').then(rows => alive && setMatches(rows)).catch(() => alive && setMatches([]));
    };
    poll();
    const t = setInterval(poll, every);
    return () => { alive = false; clearInterval(t); };
  }, [every]);
  return matches.filter(m => m.started && !m.finished);
}
