// Golf — un trou par numéro, du 1 au 9 (ou au 18). Jusqu'à trois fléchettes par
// trou, et c'est la DERNIÈRE lancée qui compte : on peut s'arrêter avant.
// Triple = 1 coup, double = 2, simple = 3 (le par), à côté = 5. Le moins de
// coups gagne.

export const HOLES = { nine: 9, eighteen: 18 };
export const PAR = 3;
export const MAX_DARTS = 3;
const STROKES = [5, 3, 2, 1]; // par multiplicateur : raté, simple, double, triple

export const strokesOf = zone => STROKES[zone];

export function initialGolfState(playerNames, holes = 9) {
  return {
    playerNames,
    holes,
    card: playerNames.map(() => Array(holes).fill(null)), // coups par joueur et par trou
    darts: playerNames.map(() => 0),
    currentHole: 0,
    currentPlayer: 0,
    finished: false,
  };
}

/** Le joueur garde sa dernière fléchette : zones = ses fléchettes sur ce trou. */
export function playHole(s, zones) {
  const p = s.currentPlayer;
  const card = s.card.map((row, i) => (i === p ? row.map((n, h) => (h === s.currentHole ? strokesOf(zones.at(-1)) : n)) : row));
  const darts = s.darts.map((n, i) => (i === p ? n + zones.length : n));
  const next = (p + 1) % s.playerNames.length;
  const hole = next === 0 ? s.currentHole + 1 : s.currentHole;
  const finished = hole >= s.holes;
  return { ...s, card, darts, finished, currentPlayer: finished ? p : next, currentHole: finished ? s.currentHole : hole };
}

export const strokes = (s, p) => s.card[p].reduce((a, n) => a + (n ?? 0), 0);
/** L'écart au par, sur les seuls trous joués : il compare même quand l'un a un trou d'avance. */
export const toPar = (s, p) => s.card[p].reduce((a, n) => a + (n === null ? 0 : n - PAR), 0);
export const parLabel = n => (n === 0 ? 'Par' : n > 0 ? `+${n}` : `−${-n}`);

/** Le vainqueur, ou null si la partie n'est pas finie ou à égalité. */
export function leader(s) {
  if (!s.finished) return null;
  const totals = s.playerNames.map((_, i) => strokes(s, i));
  const best = Math.min(...totals);
  return totals.filter(t => t === best).length === 1 ? totals.indexOf(best) : null;
}
