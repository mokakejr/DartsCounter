// Habillage de saison des cibles (tous les jeux sauf le Mexicain, qui garde le
// sien). S'active et se retire tout seul selon la date.
const WINTER_MONTHS = [11, 0, 1, 2]; // décembre → fin mars (mois JS : 0 = janvier)

export function seasonalTheme(date = new Date()) {
  return WINTER_MONTHS.includes(date.getMonth()) ? 'hiver' : null;
}
