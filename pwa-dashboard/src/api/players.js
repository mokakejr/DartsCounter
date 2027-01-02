import { apiFile, apiGet, apiPatch, apiPost, apiUpload } from './client.js';

export function fetchPlayers() {
  return apiGet('/players');
}

export function fetchMe(token) {
  return apiGet('/players/me', {}, token);
}

export function signup(name, password) {
  return apiPost('/auth/signup', { name, password });
}

export function login(name, password) {
  return apiPost('/auth/login', { name, password });
}

export function updateProfile(token, updates) {
  return apiPatch('/players/me', updates, token);
}

// slot: 'avatar' | 'flight'
export function uploadImage(token, slot, file) {
  return apiUpload('/players/me/image', { slot }, file, token);
}

export function ping(token) {
  return apiPost('/players/ping', {}, token);
}

export function fetchPlayerRatings(name) {
  return apiGet(`/players/${encodeURIComponent(name)}/ratings`);
}

// scope: omit for every scope (global + each mode), or pass one to filter.
export function fetchPlayerEloHistory(name, scope) {
  return apiGet(`/players/${encodeURIComponent(name)}/elo-history`, scope ? { scope } : {});
}

// scope: omit to default to 'global' server-side.
export function fetchPlayerEloExtremes(name, scope) {
  return apiGet(`/players/${encodeURIComponent(name)}/elo-extremes`, scope ? { scope } : {});
}

/** Toute la page d'un joueur. leagueId : la ligue où compter sa place ; month : ses
 *  chiffres d'un seul mois (« 2026-12 »). */
export const fetchProfile = (name, leagueId, month) => apiGet(`/players/${encodeURIComponent(name)}/profile`, { league_id: leagueId, month });

const yearOf = (name, year) => `/players/${encodeURIComponent(name)}/year/${year}`;
/** La rétro d'un joueur : son année en chiffres, et la même en une image. */
export const fetchYear = (name, year) => apiGet(yearOf(name, year));
export const fetchYearCard = (name, year) => apiFile(`${yearOf(name, year)}.jpg`);

/** Ce qu'ouvre chaque niveau ; avec un nom, le niveau de ce joueur. */
export const fetchRewards = player => apiGet('/rewards', player ? { player } : {});
