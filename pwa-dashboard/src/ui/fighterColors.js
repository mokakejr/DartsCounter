import zones from '../../../shared/fighters/zones.json';

/** Les parties d'un perso, dans l'ordre de son code : { nom, looks: [sa couleur dans chaque look] }. La fléchette est la dernière. */
export const partsOf = id => zones[id].parties;

// Le rôle de chaque partie dans un style. Sans rôle (les yeux, la peau), elle garde sa couleur.
const ROLES = {
  main: ['Tenue', 'Tunique', 'Capuche', 'Capuche et tunique', 'Capuche et cape', 'Robe', 'Robe et chapeau', 'Chapeau', 'Casque', 'Armure', 'Ours', 'Chemise', 'Pelage', 'Poils'],
  second: ['Cape', 'Masque et tunique', 'Masque', 'Écharpe', 'Foulard et cape', 'Calotte', 'Jambes', 'Pantalon', 'Ourlet', 'Tissu', 'Fourrure', 'Taches', 'Sac'],
  accent: ['Fléchette', 'Marques et livre', 'Ruban', 'Collier', 'Anneaux', 'Lunettes', 'Métal'],
  hair: ['Cheveux', 'Barbe', 'Crinière', 'Rayures'],
  leather: ['Cuir', 'Ceinture'],
  bone: ['Os', 'Bois', 'Cornes'],
  eyes: ['Yeux'],
  skin: ['Peau', 'Mufle'],
};
const roleOf = Object.fromEntries(Object.entries(ROLES).flatMap(([role, names]) => names.map(n => [n, role])));

export const STYLES = [
  { name: 'Nuit', main: '#262B52', second: '#12142A', accent: '#8FA2FF', hair: '#16161F', leather: '#34323F', bone: '#C9D2EA', eyes: '#8FA2FF' },
  { name: 'Braise', main: '#B3261E', second: '#2A1517', accent: '#FF9F1C', hair: '#2A1517', leather: '#4A2A20', bone: '#E9D8C4', eyes: '#FF9F1C' },
  { name: 'Glace', main: '#5CB8EA', second: '#E6F4FD', accent: '#2A62B8', hair: '#DCEBF5', leather: '#6F8DA8', bone: '#D4ECFA', eyes: '#2A62B8' },
  { name: 'Forêt', main: '#2F6B3C', second: '#C9B458', accent: '#F2C230', hair: '#6B3A1E', leather: '#5C4029', bone: '#E7DBBE', eyes: '#F2C230' },
  { name: 'Bonbon', main: '#FF79B0', second: '#9BE3F2', accent: '#FFE066', hair: '#C77DFF', leather: '#B06AA8', bone: '#FFEAF3', eyes: '#C77DFF' },
  { name: 'Néon', main: '#1B1428', second: '#FF2E88', accent: '#D6F95A', hair: '#3FE0A5', leather: '#3A2A57', bone: '#B9F7E4', eyes: '#D6F95A' },
  { name: 'Bleu blanc rouge', main: '#23408E', second: '#F4F3EF', accent: '#E1263A', hair: '#3A2A22', leather: '#8E1F2C', bone: '#F4F3EF', eyes: '#E1263A' },
  { name: 'Tout en or', main: '#D9A62E', second: '#B9801E', accent: '#FFE08A', hair: '#B9801E', leather: '#96651A', bone: '#F0CC6A', eyes: '#FFF3C4', skin: '#E6B84A' },
];
export const styleColors = (style, id) => partsOf(id).map(({ nom }) => style[roleOf[nom]] ?? null);

/** Les couleurs à proposer pour une partie : les siennes dans les quatre looks, puis
 *  celles des autres parties du perso. Les presque pareilles ne comptent qu'une fois. */
export function swatches(id, part, count = 11) {
  const parts = partsOf(id), kept = [];
  const far = hex => kept.every(k => [1, 3, 5].reduce((sum, i) => sum + Math.abs(parseInt(k.slice(i, i + 2), 16) - parseInt(hex.slice(i, i + 2), 16)), 0) > 48);
  for (const hex of [part, ...parts.filter(p => p !== part)].flatMap(p => p.looks)) if (kept.length < count && far(hex)) kept.push(hex);
  return kept;
}
