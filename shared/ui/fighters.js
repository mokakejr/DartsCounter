/** Les persos, dans l'ordre de backend/app/models/player.py.
 *  Images : shared/fighters, rendues par tools/avatars. */
export const FIGHTERS = [
  'engineer', 'rogue', 'skeleton-warrior', 'rogue-hooded', 'barbarian', 'druid',
  'ranger', 'knight', 'skeleton-mage', 'mage', 'skeleton-rogue', 'skeleton-minion',
  'bull', 'chat',
];
const portraits = import.meta.glob(['../fighters/*.webp', '!../fighters/*@duel.webp'], { eager: true, query: '?url', import: 'default' });

// « knight » tout court, ou « knight.23 » : son 2e look dans sa 3e pose.
export const LOOKS = [1, 2, 3, 4];
export const POSES = [1, 2, 3, 4];
export const parseFighter = fighter => {
  const [id, worn = '11'] = fighter.split('.');
  return { id, look: +worn[0], pose: +worn[1] };
};
export const fighterOf = ({ id, look, pose }) => (look === 1 && pose === 1 ? id : `${id}.${look}${pose}`);
export const fighterImage = fighter => portraits[`../fighters/${fighter}.webp`] ?? portraits[`../fighters/${parseFighter(fighter).id}.webp`];
