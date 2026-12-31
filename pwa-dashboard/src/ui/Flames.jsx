// La série en cours : trois victoires d'affilée et le joueur prend feu.
// 3 = des flammes, 5 = un brasier, 8 = la flamme bleue.
export const heat = streak => (streak >= 8 ? 3 : streak >= 5 ? 2 : streak >= 3 ? 1 : 0);

// Une langue de feu : pied en (x, y), largeur w, hauteur h, penchée à droite ou à gauche.
function tongue(x, y, w, h, side = 1) {
  const curve = (...p) => `C${p.map((v, i) => (i % 2 ? y - v * h : x + side * v * w).toFixed(1)).join(' ')}`;
  return `M${(x - side * 0.42 * w).toFixed(1)} ${y}`
    + curve(-0.72, 0.2, -0.5, 0.4, -0.36, 0.54) + curve(-0.24, 0.68, -0.3, 0.84, -0.08, 1)
    + curve(-0.06, 0.84, 0.16, 0.76, 0.2, 0.58) + curve(0.23, 0.47, 0.18, 0.41, 0.24, 0.33)
    + curve(0.34, 0.4, 0.38, 0.5, 0.34, 0.62) + curve(0.6, 0.46, 0.68, 0.2, 0.42, 0) + 'Z';
}
const OUTER = tongue(29, 79, 46, 76), INNER = tongue(30, 79, 22, 36);

export function Flame({ off }) {
  return (
    <svg className={`flame${off ? ' flame--off' : ''}`} viewBox="0 0 60 80" aria-hidden="true">
      <path className="fire-1" d={OUTER} /><path className="fire-2" d={INNER} />
    </svg>
  );
}

// Hautes sur les côtés et derrière la tête, jamais régulières.
const TONGUES = [[2, 0.84], [58, 1], [118, 0.74], [196, 0.9], [268, 0.78], [338, 1], [396, 0.86]];
const LAYERS = [[1, 104, 0], [0.7, 72, 10], [0.42, 44, 0]]; // hauteur, largeur, décalage : rouge, orange, paille
const EMBERS = [[36, 0.8], [122, 0.95], [182, 1.12], [268, 1.14], [322, 0.92], [372, 0.78]];
const HEIGHT = [0, 235, 325, 395], SPREAD = [0, 1, 1.16, 1.3];
const side = i => (i % 2 ? 1 : -1);

/** Le feu derrière un perso. Rien sous trois victoires. */
export function Flames({ streak }) {
  const k = heat(streak);
  if (!k) return null;
  return (
    <svg className={`flames flames--${k}`} viewBox="0 0 400 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      {LAYERS.map(([tall, wide, shift], c) => (
        <g key={c} className={`fire-${c}`}>
          {TONGUES.map(([x, h], i) => (
            <path key={i} style={{ '--d': `${-((i * 37) % 11) / 10}s` }} d={tongue(x + shift * side(i), 404, wide * SPREAD[k], HEIGHT[k] * h * tall, side(i))} />
          ))}
        </g>
      ))}
      <g className="fire-1">
        {EMBERS.map(([x, h], i) => (
          <path key={i} className="flames__ember" style={{ '--d': `${-i * 0.4}s` }} d={tongue(x, 400 - HEIGHT[k] * h * 0.96, 9 + (i % 3) * 3, 20 + (i % 3) * 6, side(i))} />
        ))}
      </g>
    </svg>
  );
}

/** Une victoire, une flamme. Au-delà de dix, le nombre à côté suffit. */
export function Streak({ n }) {
  return (
    <span className={`streak streak--${heat(n)}${n > 4 ? ' streak--long' : ''}`}>
      {Array.from({ length: Math.min(10, Math.max(3, n)) }, (_, i) => <Flame key={i} off={i >= n} />)}
    </span>
  );
}
