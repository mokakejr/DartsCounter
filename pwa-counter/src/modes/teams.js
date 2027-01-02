// 2 contre 2 : le score est commun, et on lance à tour de rôle, un de chaque équipe.
// L'ordre de jeu dit les équipes : 1er et 3e ensemble, 2e et 4e ensemble. Le jeu,
// lui, ne connaît que deux camps : ses règles ne changent pas.

const NEWCOMER = 10000; // l'Elo de départ, pour un invité que le site ne connaît pas

export const sidesOf = players => [[players[0], players[2]], [players[1], players[3]]];

/** Les trois façons de faire deux équipes : celle où l'écart d'Elo est le plus petit. */
export function balanced(players, ratings) {
  const elo = p => ratings[p] ?? NEWCOMER;
  const [a, b, c, d] = players;
  const gap = list => { const [x, y] = sidesOf(list); return Math.abs(elo(x[0]) + elo(x[1]) - elo(y[0]) - elo(y[1])); };
  return [[a, b, c, d], [a, c, b, d], [a, b, d, c]].reduce((best, list) => (gap(list) < gap(best) ? list : best));
}

/** Toucher quelqu'un l'échange avec celui d'en face. */
export function swapped(players, name) {
  const i = players.indexOf(name);
  const list = [...players];
  [list[i], list[i ^ 1]] = [list[i ^ 1], list[i]];
  return list;
}

// ── En jeu : `rounds` compte les tours commencés par chaque camp ─────────────

export const withTeams = game => ({ ...game, rounds: [1, 0] });

/** La main passe à un camp, et dans ce camp à celui dont c'est le tour. */
export const passTo = (game, side) => ({
  ...game,
  currentPlayer: side,
  rounds: game.rounds.map((n, i) => (i === side ? n + 1 : n)),
});

/** Le tour de celui-là : on corrige qui lance, sans rien changer au score. */
export const handTo = (game, side, seat) => ({
  ...game,
  currentPlayer: side,
  rounds: game.rounds.map((n, i) => (i === side && (n + 1) % 2 !== seat ? n + 1 : n)),
});

export const throwerOf = (players, { currentPlayer, rounds }) => (
  rounds ? sidesOf(players)[currentPlayer][(rounds[currentPlayer] + 1) % 2] : players[currentPlayer]
);

/** Une valeur par camp, redonnée à chaque joueur : le site et les gradins ne connaissent que des joueurs. */
export const perPlayer = (players, values, teams) => players.map((_, i) => values[teams ? i % 2 : i]);
