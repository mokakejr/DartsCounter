// Petits textes partagés par les écrans des gradins.

export const place = i => `n° ${i + 1}`;
/** La place d'un joueur dans un classement, ou « à égalité » si personne ne mène. */
export const standing = (order, name) =>
  (order.length > 1 && order.every(r => r.place === 0) ? 'à égalité' : place(order.find(r => r.name === name)?.place ?? 0));
export const plural = (n, word) => `${n} ${word}${Math.abs(n) > 1 ? 's' : ''}`;

export function scoreLabel(story, score) {
  if (typeof score !== 'number') return '';
  if (story.kind === 'killer' || story.kind === 'mexicain') return score > 0 ? plural(score, 'vie') : 'éliminé';
  if (story.kind === 'x01') return `reste ${score}`;
  if (story.kind === 'fiftyOne') return `${score} / 51`;
  return plural(score, 'point');
}
