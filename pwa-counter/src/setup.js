import { lastGame } from './replay.js';
import { gameOf } from './modes/catalog.js';

// La config de la table, gardée d'une partie à l'autre et d'un jeu à l'autre :
// qui joue et dans quel ordre, classé ou amical, et les réglages de chaque jeu.
const KEY = 'dartsSetup';

export function loadSetup() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* illisible : on repart à neuf */ }
  if (!saved) {
    const last = lastGame(Infinity); // première ouverture : la dernière partie jouée
    saved = last ? { players: last.players, isCasual: !!last.isCasual } : {};
  }
  return { players: [], isCasual: false, games: {}, ...saved };
}

export function saveSetup(setup) {
  try { localStorage.setItem(KEY, JSON.stringify(setup)); } catch { /* stockage plein : la mémoire est un bonus */ }
  return setup;
}

/** Les réglages d'un jeu, complétés par ceux par défaut. */
export function settingsOf(setup, game) {
  const saved = setup.games[game.id] ?? {};
  const picked = Object.entries(game.options ?? {})
    .map(([key, items]) => [key, items.some(i => i.id === saved[key]) ? saved[key] : items[0].id]);
  return { lives: saved.lives ?? 3, ...(saved.teams && { teams: true }), ...Object.fromEntries(picked) };
}

/** Une partie se lance (préparation, revanche, à distance) : on s'en souvient.
 *  Un jeu toujours amical (Killer…) ou joué seul ne change pas le choix classé / amical. */
export function rememberGame({ mode, players, variant, lives, isCasual }) {
  const setup = loadSetup();
  const game = gameOf(mode);
  const settings = { ...setup.games[game.id], ...(variant && { variant }), ...(lives && { lives }) };
  if (game.options?.start) settings.start = mode;
  saveSetup({
    ...setup,
    players,
    isCasual: game.casual || players.length < 2 ? setup.isCasual : !!isCasual,
    games: { ...setup.games, [game.id]: settings },
  });
}
