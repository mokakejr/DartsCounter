const DAY = 86400000;
/** L'année à raconter : celle qui finit dès la mi-décembre, sinon la dernière terminée. */
export const storyYear = (now = new Date()) => new Date(now.getTime() + 17 * DAY).getFullYear() - 1;
/** De la mi-décembre à fin janvier, la rétro s'annonce en tête de la page Ligue. */
export const storySeason = (now = new Date()) => now.getMonth() === 0 || (now.getMonth() === 11 && now.getDate() > 14);
export const yearPath = (name, year) => `/annee/${year}/${encodeURIComponent(name)}`;
