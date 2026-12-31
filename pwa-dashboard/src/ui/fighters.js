export { fighterImage } from '../../../shared/ui/fighters.js';

const facing = import.meta.glob('../../../shared/fighters/*@duel.webp', { eager: true, query: '?url', import: 'default' });
/** La pose de face-à-face, tournée vers la droite. */
export const duelImage = id => facing[`../../../shared/fighters/${id}@duel.webp`];

// Le centre de la tête dans l'image, en fractions.
export const HEAD = {
  engineer: [0.51, 0.39], mage: [0.48, 0.4], 'skeleton-warrior': [0.47, 0.43], 'rogue-hooded': [0.5, 0.41],
  barbarian: [0.49, 0.36], druid: [0.5, 0.43], ranger: [0.52, 0.38], knight: [0.46, 0.41],
  'skeleton-mage': [0.51, 0.42], rogue: [0.52, 0.41], 'skeleton-rogue': [0.48, 0.42], 'skeleton-minion': [0.53, 0.42],
};
