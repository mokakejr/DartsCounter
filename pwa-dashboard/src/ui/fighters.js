import { parseFighter, tintedImage } from '../../../shared/ui/fighters.js';
export { fighterImage, headAt, headVars } from '../../../shared/ui/fighters.js';

const facing = import.meta.glob('../../../shared/fighters/*@duel.webp', { eager: true, query: '?url', import: 'default' });
/** La pose de face-à-face, tournée vers la droite. */
export const duelImage = fighter => {
  if (fighter.includes('~')) return tintedImage(fighter, '@duel');
  const { id, look } = parseFighter(fighter);
  return facing[`../../../shared/fighters/${look === 1 ? id : `${id}.${look}`}@duel.webp`];
};
