// Handicap — un 301 où l'écart de niveau se paie au départ : le plus fort part
// de 301, les autres de moins. Après, c'est le 301, à finir comme on veut.

export const HANDICAP_START = 301;
export const STRENGTHS = { light: 0.02, normal: 0.04, heavy: 0.06 }; // points de départ par point d'Elo d'écart
const LOWEST = 101;
const NEWCOMER = 10000; // l'Elo de départ, pour un invité que le site ne connaît pas

/** Le départ de chacun. ratings : { nom: elo }. */
export function startsFor(players, ratings, strength = 'normal') {
  const elo = players.map(p => ratings[p] ?? NEWCOMER);
  const best = Math.max(...elo);
  return elo.map(e => Math.max(LOWEST, HANDICAP_START - Math.round(((best - e) * (STRENGTHS[strength] ?? STRENGTHS.normal)) / 10) * 10));
}

// Les Elo de la dernière visite de l'accueil : ils servent hors ligne.
const KEY = 'dartsElo';
export const knownRatings = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
export function rememberRatings(players) {
  const ratings = Object.fromEntries(players.filter(p => p.elo != null).map(p => [p.name, p.elo]));
  try { localStorage.setItem(KEY, JSON.stringify(ratings)); } catch { /* bonus */ }
  return ratings;
}
