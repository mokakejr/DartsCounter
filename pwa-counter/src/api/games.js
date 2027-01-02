import { apiGet, apiPost } from './client.js';

export function postGameToServer(payload) {
  return apiPost('/games', payload);
}

/** La meilleure partie de chacun à un 301 ou un 501 : [{ name, date, darts, left }]. */
export const fetchGhosts = (mode, variant) => apiGet('/games/ghosts', { mode, variant });
