// Le score tour par tour, pour la rétro de fin d'année. On ne note rien pendant
// la partie : à la fin, on relit l'historique que l'écran garde déjà pour
// « Annuler ». Module pur, aucun effet sur le jeu.

import { toPar } from './modes/golf.js';

const sum = list => list.reduce((a, b) => a + b, 0);
const byTurn = (before, after, i) => [before.game.currentPlayer, i]; // une table par tour

/** Au tableau, la case touchée donne la main à son joueur : c'est lui dont les marques ont bougé. */
function cricketThrower(before, after) {
  const moved = after.game.marks.findIndex((row, p) => row.some((n, t) => n !== before.game.marks[p][t]));
  const p = moved >= 0 ? moved : after.dartsUsed === 0 ? before.game.currentPlayer : after.game.currentPlayer;
  return [p, p];
}

// scores : les points de chacun, dans le sens envoyé au serveur.
// turn   : [qui a lancé, à quel tour ça appartient].
// fresh  : la partie n'a pas commencé.
const KINDS = {
  x01: { scores: g => g.remaining.map(r => g.start - r), turn: byTurn, fresh: g => !sum(g.darts) },
  fiftyOne: { scores: g => g.fives, turn: byTurn, fresh: g => !sum(g.darts) },
  halveIt: { scores: g => g.scores, turn: byTurn, fresh: g => g.currentRound === 0 && g.currentPlayer === 0 },
  shanghai: {
    scores: g => g.scores.map(sum),
    turn: ({ game: g }) => [g.currentPlayer, `${g.currentRound}:${g.currentPlayer}`],
    fresh: g => g.currentRound === 0 && g.currentPlayer === 0,
  },
  // L'écart au par, pas les coups : il compare même quand l'un a un trou d'avance.
  golf: {
    scores: g => g.playerNames.map((_, i) => toPar(g, i)),
    turn: ({ game: g }) => [g.currentPlayer, `${g.currentHole}:${g.currentPlayer}`],
    fresh: g => !sum(g.darts),
  },
  cricket: { scores: g => g.points, turn: cricketThrower, fresh: g => !sum(g.marks.flat()) },
};

/**
 * tables : l'historique puis la table du dernier coup ; last : l'état final du jeu.
 * Rend [[joueur, score de chacun après son tour…], …], ou undefined si le début
 * manque (partie reprise après un rechargement) : mieux vaut rien qu'un faux récit.
 */
export function turnsOf(kind, tables, last) {
  try {
    const { scores, turn, fresh } = KINDS[kind];
    if (!tables.length || !fresh(tables[0].game)) return undefined;
    const all = [...tables, { ...tables.at(-1), game: last }];
    const turns = [];
    let open;
    for (let i = 0; i < all.length - 1; i++) {
      const [player, key] = turn(all[i], all[i + 1], i);
      const line = [player, ...scores(all[i + 1].game)];
      if (i && key === open) turns[turns.length - 1] = line;
      else turns.push(line);
      open = key;
    }
    return turns;
  } catch {
    return undefined; // un bonus : jamais au prix de la partie
  }
}
