// 301 / 501 (famille « X01 ») — chaque joueur part de 301 ou 501 et descend
// à zéro. Le premier à tomber pile à 0 gagne.
//
// Règles :
//  - Sortie (outRule) : 'double' = la dernière fléchette doit être un double
//    (ou le bull 50) ; 'single' = n'importe quelle fléchette finit.
//  - Bust : le tour ferait passer sous 0, ou laisserait 1 en double out, ou
//    finirait à 0 sans double en double out. Le tour ne compte pas : le score
//    revient à sa valeur de début de tour, les fléchettes lancées sont perdues.
//
// Ce module ne connaît que les impacts {value, ring} de board.js (saisie sur
// cible) ou un total de tour (saisie clavier) — l'écran décide lequel passer.

import { hitPoints, hitLabel } from '../../../shared/ui/board.js';

export const X01_STARTS = [301, 501];
export const OUT_RULES = ['double', 'single'];

// Libellés backend (Game.variant) de la règle de sortie.
export const OUT_LABEL = { double: 'Double Out', single: 'Straight Out' };

const count = s => s.playerNames.length;

export function initialX01State(playerNames, start = 501, outRule = 'double', starts = playerNames.map(() => start)) {
  return {
    playerNames,
    start,
    outRule,
    starts, // Handicap : chacun le sien ; `start` est alors le plus haut
    remaining: starts.slice(),
    darts: playerNames.map(() => 0),
    turns: 0, // tours joués, tous joueurs confondus
    // Dernier tour de chaque joueur : points marqués, 'BUST' ou null.
    lastTurn: playerNames.map(() => null),
    currentPlayer: 0,
    winner: null,
  };
}

export const isDoubleHit = hit => hit?.ring === 'D' || hit?.ring === 'DBULL';

// Résout un tour fléchette par fléchette (saisie sur cible). S'arrête à la
// première fléchette qui fait bust ou qui termine.
// status: 'open' (le tour peut continuer), 'bust' ou 'checkout'.
export function resolveDarts(remaining, darts, outRule = 'double') {
  let left = remaining;
  for (let i = 0; i < darts.length; i++) {
    const hit = darts[i];
    const after = left - hitPoints(hit);
    const busted =
      after < 0 ||
      (outRule === 'double' && after === 1) ||
      (outRule === 'double' && after === 0 && !isDoubleHit(hit));
    if (busted) {
      return { status: 'bust', remaining, scored: 0, dartsUsed: i + 1 };
    }
    left = after;
    if (left === 0) {
      return { status: 'checkout', remaining: 0, scored: remaining, dartsUsed: i + 1 };
    }
  }
  return { status: 'open', remaining: left, scored: remaining - left, dartsUsed: darts.length };
}

// Même chose pour un total de tour saisi au clavier (3 fléchettes). Sans le
// détail des fléchettes, une arrivée pile à 0 est acceptée si elle est
// faisable en 3 fléchettes avec la règle de sortie (le joueur est cru sur
// parole pour le double) — un 169 « checkout » est une faute de frappe : bust.
export function resolveTotal(remaining, total, outRule = 'double') {
  const after = remaining - total;
  if (after < 0 || (outRule === 'double' && after === 1)) {
    return { status: 'bust', remaining, scored: 0, dartsUsed: 3 };
  }
  if (after === 0) {
    if (!suggestCheckout(remaining, 3, outRule)) {
      return { status: 'bust', remaining, scored: 0, dartsUsed: 3 };
    }
    return { status: 'checkout', remaining: 0, scored: remaining, dartsUsed: 3 };
  }
  return { status: 'open', remaining: after, scored: total, dartsUsed: 3 };
}

// Applique un tour résolu au joueur `player`. Un bust laisse le score
// intact ; les fléchettes lancées comptent quand même (moyenne).
export function applyTurn(s, player, result) {
  const remaining = s.remaining.slice();
  const darts = s.darts.slice();
  const lastTurn = s.lastTurn.slice();
  darts[player] += result.dartsUsed;
  if (result.status === 'bust') {
    lastTurn[player] = 'BUST';
  } else {
    remaining[player] = result.remaining;
    lastTurn[player] = result.scored;
  }
  return {
    ...s,
    remaining,
    darts,
    lastTurn,
    turns: (s.turns ?? 0) + 1,
    winner: remaining[player] === 0 ? player : s.winner,
  };
}

export const nextPlayer = s => ({ ...s, currentPlayer: (s.currentPlayer + 1) % count(s) });

// Points marqués par joueur (départ - reste) — c'est le score envoyé au
// backend : le vainqueur a 301/501, plus c'est haut mieux c'est, comme le 51.
// Au Handicap aussi : l'avance reçue au départ y est comptée.
export const pointsScored = s => s.remaining.map(r => s.start - r);

// Moyenne aux 3 fléchettes (convention fléchettes), 1 décimale.
export function threeDartAverage(s, player) {
  const d = s.darts[player];
  if (!d) return 0;
  return Math.round((((s.starts?.[player] ?? s.start) - s.remaining[player]) / d) * 3 * 10) / 10;
}

// ── Suggestion de checkout ─────────────────────────────────────────────
// Cherche la finition en le moins de fléchettes possible, puis la plus
// « confortable » (préparation en simple plutôt qu'en triple, sortie sur
// D16/D20 de préférence). Renvoie une liste de libellés ['T20', 'T20',
// 'BULL'] ou null s'il n'y a pas de finition (> 170, 169, 168, 166…).

const SINGLES = Array.from({ length: 20 }, (_, i) => ({ value: 20 - i, ring: 'S' }));
const TRIPLES = Array.from({ length: 20 }, (_, i) => ({ value: 20 - i, ring: 'T' }));
const DOUBLES = Array.from({ length: 20 }, (_, i) => ({ value: 20 - i, ring: 'D' }));
const OUTER_BULL = { value: 25, ring: 'BULL' };
const INNER_BULL = { value: 25, ring: 'DBULL' };

const SETUP_PENALTY = { S: 0, T: 1, D: 2, BULL: 2, DBULL: 3 };
const SETUP_THROWS = [...SINGLES, ...TRIPLES, ...DOUBLES, OUTER_BULL, INNER_BULL];

// Doubles de sortie préférés : ceux qui se divisent bien en cas de raté.
const PREFERRED_DOUBLES = [16, 20, 8, 18, 12, 10];
const DOUBLE_FINISHES = [
  ...PREFERRED_DOUBLES.map(v => ({ value: v, ring: 'D' })),
  ...DOUBLES.filter(d => !PREFERRED_DOUBLES.includes(d.value)),
  INNER_BULL,
];
function finishPenalty(hit, outRule) {
  if (outRule !== 'double') return SETUP_PENALTY[hit.ring];
  if (hit.ring === 'DBULL') return 2;
  const rank = PREFERRED_DOUBLES.indexOf(hit.value);
  return rank === -1 ? 2 : rank < 2 ? 0 : 1;
}

const checkoutCache = new Map();

export function suggestCheckout(remaining, dartsLeft = 3, outRule = 'double') {
  const key = `${remaining}|${dartsLeft}|${outRule}`;
  if (checkoutCache.has(key)) return checkoutCache.get(key);

  const finishes = outRule === 'double' ? DOUBLE_FINISHES : SETUP_THROWS;
  let best = null;
  const consider = (setup, finish) => {
    const n = setup.length + 1;
    const penalty = setup.reduce((p, h) => p + SETUP_PENALTY[h.ring], 0) + finishPenalty(finish, outRule);
    if (!best || n < best.n || (n === best.n && penalty < best.penalty)) {
      best = { n, penalty, throws: [...setup, finish] };
    }
  };

  if (remaining > 0 && remaining <= 180 && dartsLeft > 0) {
    for (const finish of finishes) {
      const beforeFinish = remaining - hitPoints(finish);
      if (beforeFinish < 0) continue;
      if (beforeFinish === 0) { consider([], finish); continue; }
      if (dartsLeft >= 2) {
        for (const a of SETUP_THROWS) {
          const rest = beforeFinish - hitPoints(a);
          if (rest === 0) { consider([a], finish); continue; }
          if (rest < 0 || dartsLeft < 3) continue;
          for (const b of SETUP_THROWS) {
            if (hitPoints(b) === rest) consider([a, b], finish);
          }
        }
      }
    }
  }

  const result = best ? best.throws.map(hitLabel) : null;
  checkoutCache.set(key, result);
  return result;
}
