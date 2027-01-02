// Patate chaude — trois fléchettes pour faire mieux que le joueur juste avant.
// Sinon on perd une vie. Dans tous les cas, son propre score devient celui à
// battre. Le dernier debout gagne.

export const PATATE_LIVES = 3;

export function initialPatateState(playerNames, lives = PATATE_LIVES) {
  return {
    playerNames,
    lives: playerNames.map(() => lives),
    best: playerNames.map(() => 0), // la plus grosse volée de chacun
    toBeat: null, // { player, score } ; personne avant le premier lancer
    out: [], // les éliminés, dans l'ordre
    currentPlayer: 0,
    winner: null,
  };
}

/** Il faut faire mieux : égaler ne suffit pas. */
export const beats = (s, total) => s.toBeat === null || total > s.toBeat.score;

export function playTurn(s, total) {
  const p = s.currentPlayer, n = s.playerNames.length;
  const lives = s.lives.map((l, i) => (i === p && !beats(s, total) ? l - 1 : l));
  const best = s.best.map((b, i) => (i === p ? Math.max(b, total) : b));
  const out = lives[p] ? s.out : [...s.out, p];
  const alive = lives.flatMap((l, i) => (l > 0 ? [i] : []));
  let next = (p + 1) % n;
  while (!lives[next]) next = (next + 1) % n;
  return { ...s, lives, best, out, toBeat: { player: p, score: total }, currentPlayer: next, winner: alive.length === 1 ? alive[0] : null };
}

/** Du dernier debout au premier sorti. */
export const podium = s => [...s.playerNames.map((_, i) => i).filter(i => !s.out.includes(i)), ...[...s.out].reverse()];
