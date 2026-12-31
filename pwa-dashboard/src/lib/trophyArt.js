// Un objet par trophée, une couleur par famille.
const small = import.meta.glob('../trophies/*.webp', { eager: true, query: '?url', import: 'default' });
const large = import.meta.glob('../trophies/hd/*.webp', { eager: true, query: '?url', import: 'default' });

export const trophyImage = id => small[`../trophies/${id}.webp`] ?? small['../trophies/first_blood.webp'];
export const trophyImageLarge = id => large[`../trophies/hd/${id}.webp`] ?? trophyImage(id);

export const FAMILIES = [
  ['wins', 'Victoires', '--mx-orange'], ['loss', 'Défaites', '--neon'], ['modes', 'Modes de jeu', '--ck-5'],
  ['perf', 'Performance', '--ice'], ['volume', 'Assiduité', '--mx-violet'], ['special', 'Jours spéciaux', '--mx-pink'], ['xp', 'Niveaux', '--ck-1'],
];
export const tone = cat => ({ '--tone': `var(${FAMILIES.find(f => f[0] === cat)?.[2] ?? '--accent'})` });
