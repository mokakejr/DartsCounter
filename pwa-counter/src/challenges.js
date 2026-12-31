import { apiGet, apiPost } from './api/client.js';
import { loadAnyResume } from './resume.js';

export const CHALLENGE_ROUTE = '/challenge';

/** Les challenges ouverts des ligues de ces joueurs. */
export const fetchOpenChallenges = players => (players.length
  ? apiGet(`/tournaments/live?${players.map(p => `player=${encodeURIComponent(p)}`).join('&')}`)
  : Promise.resolve([]));

export const fetchChallenge = id => apiGet(`/tournaments/${id}`);

/** Prend un essai, et rend ce qu'il faut pour ouvrir l'écran de jeu. Jamais envoyé
 *  deux fois : une réponse perdue coûterait un deuxième essai. */
export async function startAttempt(challenge, name) {
  await apiPost(`/tournaments/${challenge.id}/attempts`, { name }, 0);
  return { mode: 'challenge', challenge, players: [name], startedAt: Date.now() };
}

export const whyNot = err => (err.status === 403 ? 'Ce challenge est réservé aux joueurs de sa ligue.'
  : err.status === 409 ? 'Plus d’essai, ou le challenge vient de finir.'
    : 'Pas de réseau. Réessaie dans un instant.');

/** Envoie un résultat ; le serveur garde le meilleur, le renvoyer ne change rien. */
export const submitAttempt = (challenge, name, value) => apiPost(`/tournaments/${challenge.id}/attempts/submit`, { name, value });

/** L'essai laissé en route sur cet appareil, s'il y en a un. */
export function pausedAttempt(id, name) {
  const saved = loadAnyResume();
  const nav = saved?.route === CHALLENGE_ROUTE ? saved.data.nav : null;
  return nav?.challenge.id === id && (!name || nav.players[0] === name) ? nav : null;
}

/** Le meilleur résultat des autres et le sien, à battre. */
export function toBeat(challenge, name) {
  const done = challenge.entries.filter(e => e.best_value !== null); // déjà classés
  return { best: done[0] ?? null, mine: done.find(e => e.name === name) ?? null };
}
export const beats = (challenge, value, best) => (challenge.unit === 'fléchettes' ? value < best : value > best);
