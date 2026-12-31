/** Les persos, dans l'ordre de backend/app/models/player.py.
 *  Images : shared/fighters, rendues par tools/avatars. */
export const FIGHTERS = [
  'engineer', 'rogue', 'skeleton-warrior', 'rogue-hooded', 'barbarian', 'druid',
  'ranger', 'knight', 'skeleton-mage', 'mage', 'skeleton-rogue', 'skeleton-minion',
];
const portraits = import.meta.glob(['../fighters/*.webp', '!../fighters/*@duel.webp'], { eager: true, query: '?url', import: 'default' });
export const fighterImage = id => portraits[`../fighters/${id}.webp`];
