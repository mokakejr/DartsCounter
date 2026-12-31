import { useCallback, useEffect, useState } from 'react';
import { fetchTournaments } from '../api/tournaments.js';

const EVERY = 15_000;

/** Parmi ces ligues, celles où ce joueur peut lancer un challenge. */
export const captainOf = (leagues, player) => leagues.filter(
  l => player && l.owner_id !== null && (l.owner_id === player.id || l.members.find(m => m.name === player.name)?.role === 'admin'),
);

/** Les challenges de ces ligues, rechargés tant que la page est visible. rows vaut
 *  null avant la première réponse. */
export function useChallenges(leagueIds, watch = false) {
  const key = leagueIds.join();
  const [state, setState] = useState({ key: null, rows: null });
  const reload = useCallback(() => {
    const ids = key ? key.split(',') : [];
    return Promise.all(ids.map(fetchTournaments))
      .then(lists => setState({ key, rows: lists.flat() }))
      .catch(() => setState(s => (s.key === key ? s : { key, rows: [] })));
  }, [key]);
  useEffect(() => {
    reload();
    if (!watch) return undefined;
    const t = setInterval(() => { if (!document.hidden) reload(); }, EVERY);
    return () => clearInterval(t);
  }, [reload, watch]);
  return { rows: state.key === key ? state.rows : null, reload };
}
