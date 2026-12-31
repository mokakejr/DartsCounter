// Le salon de la ligue dort de 18 h 30 à 9 h, heure de Paris : le serveur refuse
// d'y écrire, ici on le dit avant que le bouton soit touché.
const PARIS = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });

/** null si le salon est ouvert, sinon « À 9 h » ou « Demain à 9 h ». */
export function opensAt(now = new Date()) {
  const part = Object.fromEntries(PARIS.formatToParts(now).map(p => [p.type, Number(p.value)]));
  const minutes = part.hour * 60 + part.minute;
  if (minutes < 9 * 60) return 'À 9 h';
  return minutes < 18 * 60 + 30 ? null : 'Demain à 9 h';
}
