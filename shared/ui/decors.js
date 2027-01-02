// Les décors gagnés avec les niveaux : des motifs à plat, tirés des fléchettes,
// qu'on voit derrière le perso. Carré de 200, tout en currentColor.
const at = (r, a, x = 100, y = 100) => `${(x + r * Math.sin(a * Math.PI / 180)).toFixed(1)} ${(y - r * Math.cos(a * Math.PI / 180)).toFixed(1)}`;
const grid = (dx, dy, draw, shift = 0) => {
  let out = '';
  for (let row = 0, y = 0; y <= 200 + dy; y += dy, row++) for (let x = row % 2 ? shift : 0; x <= 200 + dx; x += dx) out += draw(x, y, row);
  return out;
};
const star = (x, y, r) => `<path d="M${Array.from({ length: 10 }, (_, i) => at(i % 2 ? r * 0.45 : r, i * 36, x, y)).join('L')}Z"/>`;
const wedges = (r0, r1, every, x, y) => Array.from({ length: 10 }, (_, i) => `<path d="M${at(r0, i * 36 - every, x, y)}L${at(r1, i * 36 - every, x, y)}L${at(r1, i * 36 + every, x, y)}L${at(r0, i * 36 + every, x, y)}Z"/>`).join('');
const ring = (r, w, x = 112, y = 84) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="currentColor" stroke-width="${w}"/>`;

const DRAW = {
  rayons: () => wedges(0, 260, 9, 112, 84),
  craie: () => `<g fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round">${grid(64, 50, (x, y) => `<path d="M${x - 20} ${y}l-2 28M${x - 8} ${y - 1}l-1 29M${x + 4} ${y}l1 28M${x + 16} ${y - 1}l-1 29M${x - 30} ${y + 21}l56 -14"/>`, 32)}</g>`,
  anneaux: () => `<circle cx="112" cy="84" r="11"/>${[30, 56, 82, 108, 134, 160, 186].map((r, i) => ring(r, i % 2 ? 5 : 13)).join('')}`,
  vingt: () => `<g font-family="Anton, sans-serif" font-size="44" text-anchor="middle" transform="rotate(-12 100 100) translate(-30 10)">${grid(96, 54, (x, y, row) => `<text x="${x}" y="${y + 10}">${row % 2 ? 'D20' : 'T20'}</text>`, 48)}</g>`,
  damier: () => grid(50, 25, (x, y) => `<rect x="${x}" y="${y}" width="25" height="25"/>`, 25),
  losanges: () => grid(44, 33, (x, y) => `<path d="M${x} ${y - 29}l18 29l-18 29l-18 -29Z"/>`, 22),
  etoiles: () => grid(54, 44, (x, y, row) => star(x, y + 6, row % 2 ? 11 : 19), 27),
  or: () => `${wedges(36, 74, 9, 112, 84)}${wedges(84, 260, 9, 112, 84)}${ring(79, 4)}<circle cx="112" cy="84" r="22"/>`,
};
export const DECORS = Object.keys(DRAW);
/** Le dessin d'un décor, en SVG ; rien pour un décor inconnu. */
export const decorShapes = id => DRAW[id]?.() ?? '';
