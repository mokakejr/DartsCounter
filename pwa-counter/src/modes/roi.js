// Roi de la cible — le roi reste à la cible. Le premier de la file lance trois
// fléchettes, le roi répond : le plus gros total garde ou prend la couronne (à
// égalité, le roi la garde). Chaque duel gagné vaut un point, et le perdant
// repart au bout de la file. Le dernier à jouer commence sur le trône.

export const ROI_TARGETS = { normal: 7, short: 4, long: 10 };

export function initialRoiState(playerNames, target = ROI_TARGETS.normal) {
  const king = playerNames.length - 1;
  return {
    playerNames,
    target,
    king,
    challenger: 0,
    queue: playerNames.map((_, i) => i).slice(1, king), // qui entre ensuite
    points: playerNames.map(() => 0),
    streak: 0, // duels gagnés de suite par le roi
    reign: playerNames.map(() => 0), // le plus long règne de chacun
    toBeat: null, // le total du challenger, quand c'est au roi de répondre
    last: null, // le duel d'avant : { winner, loser, scores: [vainqueur, perdant] }
    duel: 1,
    currentPlayer: 0,
    winner: null,
  };
}

export function playTurn(s, total) {
  if (s.toBeat === null) return { ...s, toBeat: total, currentPlayer: s.king };
  const held = total >= s.toBeat;
  const [winner, loser] = held ? [s.king, s.challenger] : [s.challenger, s.king];
  const streak = held ? s.streak + 1 : 1;
  const points = s.points.map((n, i) => (i === winner ? n + 1 : n));
  const [challenger, ...queue] = [...s.queue, loser];
  return {
    ...s, points, streak, challenger, queue,
    king: winner,
    reign: s.reign.map((n, i) => (i === winner ? Math.max(n, streak) : n)),
    toBeat: null,
    last: { winner, loser, scores: held ? [total, s.toBeat] : [s.toBeat, total] },
    duel: s.duel + 1,
    currentPlayer: challenger,
    winner: points[winner] >= s.target ? winner : null,
  };
}

/** Qui lancera après celui qui joue ; seuls, à deux, on ne le sait qu'à la fin du duel. */
export const thenPlayer = s => (s.toBeat === null ? s.king : s.queue[0] ?? s.challenger);

export const podium = s => s.playerNames.map((_, i) => i).sort((a, b) => (b === s.winner) - (a === s.winner) || s.points[b] - s.points[a] || s.reign[b] - s.reign[a]);
