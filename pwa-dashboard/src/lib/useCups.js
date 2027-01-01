import { useEffect } from 'react';
import { apiDelete, apiGet, apiPost } from '../api/client.js';
import { COUNTER_URL } from '../components/Shell.jsx';
import { useApi } from './useApi.js';

// « Tournoi » : la soirée à élimination directe. Côté serveur : brackets.
export const createCup = (token, cup) => apiPost('/brackets', cup, token);
export const stopCup = (token, id) => apiDelete(`/brackets/${id}`, token);
export const forfeitMatch = (token, id, number, winner) => apiPost(`/brackets/${id}/matches/${number}/forfeit`, { winner }, token);
export const playUrl = (cup, match) => `${COUNTER_URL}/match/${cup.id}/${match.number}`;
export const watchUrl = match => `${COUNTER_URL}/watch/${match.live.id}`;

/** Les jeux d'un tournoi : ceux à deux. [id, nom, univers, réglages]. */
export const CUP_GAMES = [
  ['x301', '301', 'x501', [['double', 'Finir sur un double'], ['single', 'Finir comme on veut']]],
  ['x501', '501', 'x501', [['double', 'Finir sur un double'], ['single', 'Finir comme on veut']]],
  ['cricket', 'Cricket', 'cricket', [['normal', 'Normal'], ['cutthroat', 'Cut Throat']]],
  ['superCricket', 'Super Cricket', 'superCricket', [['normal', 'Normal'], ['cutthroat', 'Cut Throat']]],
  ['fiftyOne', '51', 'fiftyOne'],
  ['golf', 'Golf', 'golf', [['nine', '9 trous'], ['eighteen', '18 trous']]],
  ['shanghai', 'Shanghai', 'shanghai', [['classic', 'Classique'], ['bull', 'Bull'], ['random', 'Random'], ['crazy', 'Crazy']]],
  ['handicap', 'Handicap', 'handicap', [['normal', 'Normal'], ['light', 'Léger'], ['heavy', 'Costaud']]],
  ['mexicain', 'Mexicain', 'mexicain'],
];
export const cupGame = mode => CUP_GAMES.find(g => g[0] === mode);

/** Relit tant qu'on regarde la page : un score en direct bouge à chaque tour. */
function usePolled(key, load, every) {
  const api = useApi(key, load);
  const { reload } = api;
  useEffect(() => {
    if (!every) return undefined;
    const t = setInterval(() => { if (!document.hidden) reload(); }, every);
    return () => clearInterval(t);
  }, [every]); // eslint-disable-line react-hooks/exhaustive-deps
  return api;
}

/** Le tournoi de chacune de ces ligues, ceux en cours d'abord ; null avant la réponse. */
export function useCups(leagueIds, every = 0) {
  const ids = leagueIds.join();
  const { data, error, fresh, reload } = usePolled(ids || null, () => apiGet('/brackets', { league_id: leagueIds }), every);
  return { cups: !ids ? [] : fresh ? data : null, error, reload };
}
export const useCup = (id, every) => usePolled(id ?? null, () => apiGet(`/brackets/${id}`), every);
