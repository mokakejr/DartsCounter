/** 11575 → « 11 575 », avec une espace fine insécable. */
export const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u202f');
export const pct = (part, total) => (total ? Math.round((part / total) * 100) : 0);
export const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

const DAY = 86400000;
const midnight = d => new Date(d).setHours(0, 0, 0, 0);
/** « aujourd’hui », « hier », « mardi », puis « mardi 16 juin ». */
export function dayOf(date) {
  const days = Math.round((midnight(Date.now()) - midnight(date)) / DAY);
  if (days === 0) return 'aujourd’hui';
  if (days === 1) return 'hier';
  const d = new Date(date);
  if (days > 0 && days < 7) return d.toLocaleDateString('fr-FR', { weekday: 'long' });
  const year = d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric';
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year }).replaceAll(' ', '\u00a0');
}

/** « 2026-12 » → « décembre 2026 », ou « décembre » avec `short`. */
export const monthName = (month, short) => new Date(`${month}-15`).toLocaleDateString('fr-FR', { month: 'long', year: short ? undefined : 'numeric' });

/** 30859 s → « 8 h 34 ». */
export function hours(seconds) {
  const min = Math.round(seconds / 60);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
}
