/** Les persos, dans l'ordre de backend/app/models/player.py.
 *  Images : shared/fighters, rendues par tools/avatars. */
export const FIGHTERS = [
  'engineer', 'rogue', 'skeleton-warrior', 'rogue-hooded', 'barbarian', 'druid',
  'ranger', 'knight', 'skeleton-mage', 'mage', 'skeleton-rogue', 'skeleton-minion',
  'bull', 'chat',
];
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const portraits = import.meta.glob(['../fighters/*.webp', '!../fighters/*@duel.webp'], { eager: true, query: '?url', import: 'default' });

// « knight » tout court, « knight.23 » : son 2e look dans sa 3e pose, ou
// « knight.23~FF0000--00FF00 » : ses couleurs à lui, une par partie (zones.json),
// rien pour celles qui gardent la couleur du look.
export const LOOKS = [1, 2, 3, 4];
export const POSES = [1, 2, 3, 4];
export const parseFighter = fighter => {
  const [id, rest = '11'] = fighter.split('.');
  const [worn, colors] = rest.split('~');
  return { id, look: +worn[0], pose: +worn[1], colors: colors?.split('-').map(c => (c ? `#${c}` : null)) ?? [] };
};
export const fighterOf = ({ id, look, pose, colors = [] }) => {
  if (colors.some(Boolean)) return `${id}.${look}${pose}~${colors.map(c => c?.slice(1).toUpperCase() ?? '').join('-')}`;
  return look === 1 && pose === 1 ? id : `${id}.${look}${pose}`;
};
const stock = ({ id, look, pose }) => portraits[`../fighters/${fighterOf({ id, look, pose })}.webp`] ?? portraits[`../fighters/${id}.webp`];
/** L'image d'un perso. Avec des couleurs à lui, c'est le serveur qui la dessine. */
export const fighterImage = fighter => (fighter.includes('~') ? tintedImage(fighter) : stock(parseFighter(fighter)));
export const tintedImage = (fighter, view = '') => `${API_URL}/fighters/${fighter}${view}.webp`;

// Serveur injoignable, au sous-sol : le perso revient dans les couleurs de son look.
document.addEventListener('error', ({ target }) => {
  const [, fighter] = target.tagName === 'IMG' ? target.src.match(/\/fighters\/([\w.~-]+?~[\w-]*)(@duel)?\.webp$/) ?? [] : [];
  if (fighter) target.src = stock(parseFighter(fighter));
}, true);

// Le centre de la tête dans l'image, en fractions.
const HEAD = {
  engineer: [0.51, 0.39], mage: [0.48, 0.4], 'skeleton-warrior': [0.47, 0.43], 'rogue-hooded': [0.5, 0.41],
  barbarian: [0.49, 0.36], druid: [0.5, 0.43], ranger: [0.52, 0.38], knight: [0.46, 0.41],
  'skeleton-mage': [0.51, 0.42], rogue: [0.52, 0.41], 'skeleton-rogue': [0.48, 0.42], 'skeleton-minion': [0.53, 0.42],
  bull: [0.51, 0.42], chat: [0.53, 0.4],
};
/** Dans les autres poses, la caméra est centrée sur la tête. */
export const headAt = fighter => {
  const { id, pose } = parseFighter(fighter);
  return (pose === 1 && HEAD[id]) || [0.5, 0.41];
};
// Les poses où il regarde vers la droite de l'image ; dans les autres, vers la gauche.
const RIGHT = {
  engineer: [1, 3, 4], rogue: [1, 2], 'skeleton-warrior': [2], 'rogue-hooded': [1], barbarian: [2], druid: [1, 3, 4],
  ranger: [1, 2], knight: [2], 'skeleton-mage': [1, 3, 4], mage: [3, 4], 'skeleton-rogue': [2], 'skeleton-minion': [1, 3, 4],
  bull: [1, 3, 4], chat: [4],
};
/** Un visage en gros plan : où est sa tête, pour le CSS (`.duel`). `toward` : de quel
 *  côté il doit regarder ('left', 'right') ; l'image se retourne s'il le faut (--flip). */
export const headVars = (fighter, toward) => {
  const [x, y] = headAt(fighter), { id, pose } = parseFighter(fighter);
  const flip = !!toward && (toward === 'right') !== !!RIGHT[id]?.includes(pose);
  return { '--hx': flip ? 1 - x : x, '--hy': y, '--flip': flip ? -1 : 1 };
};
