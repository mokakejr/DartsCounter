import { apiGet } from './api/client.js';
import { fetchPlayers } from './api/players.js';
import { createLiveMatch } from './live.js';
import { knownRatings, rememberRatings, startsFor } from './modes/handicap.js';
import { MODE_LABEL, MODE_ROUTE } from './modes/registry.js';
import { rememberPseudos } from './names.js';
import { clearResume, loadAnyResume } from './resume.js';

const DASHBOARD_URL = import.meta.env.VITE_DASHBOARD_URL || 'http://localhost:5174';
export const bracketUrl = id => `${DASHBOARD_URL}/#/tournoi/${id}`;
export const fetchBracket = id => apiGet(`/brackets/${id}`);

/** Ce match, laissé en route sur cet appareil. */
export function pausedMatch(match) {
  const saved = loadAnyResume();
  return saved && saved.data.nav.gameId === match.game_id ? { route: saved.route, state: saved.data.nav } : null;
}

/** L'écran de jeu d'un match, prêt à jouer. `gameId` est celui que le tournoi attend :
 *  quand la partie arrive au serveur, même plus tard, le vainqueur avance. */
export async function openMatch(bracket, match) {
  const { mode, variant } = bracket;
  const players = match.scores.length % 2 ? [...match.players].reverse() : match.players; // chacun commence à son tour
  await fetchPlayers().then(list => { rememberPseudos(list); rememberRatings(list); }).catch(() => {});
  clearResume(); // une autre partie en pause entre les deux mêmes ne doit pas revenir ici
  const starts = mode === 'handicap' ? startsFor(players, knownRatings(), variant) : undefined;
  const live = await createLiveMatch({
    mode: MODE_LABEL[mode], players, variant,
    options: { isCasual: false, starts, bracket: bracket.id, match: match.number },
  });
  return {
    route: MODE_ROUTE[mode],
    state: {
      players, variant, mode, isCasual: false, lives: 3, starts, liveId: live?.id ?? null,
      gameId: match.game_id, bracket: { id: bracket.id, match: match.number },
    },
  };
}
