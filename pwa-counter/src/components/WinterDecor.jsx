import { memo } from 'react';
import { RADII } from '../modes/board.js';

// Habillage d'hiver de <SvgBoard theme="hiver" /> (cf. season.js).
// Purement décoratif : rien ici ne capte les taps (pointer-events: none).

const SNOW = '#f7fcff';
const ICE = '#a9dcf5';

export const HIVER = {
  rim: '#0a1c33',
  dark: '#123a63',
  light: '#e6f2fa',
  ring: i => (i % 2 === 0 ? '#5cc3f0' : '#1c6db5'),
};

// Point à `r` du centre, 0° = en haut, sens des aiguilles.
function at(angleDeg, r) {
  const a = ((angleDeg - 90) * Math.PI) / 180;
  return [r * Math.cos(a), r * Math.sin(a)].map(n => n.toFixed(2)).join(' ');
}

// Flocon à six branches, chacune avec deux barbules.
function Flake({ r, x = 0, y = 0, turn = 0, color, width = 1, opacity }) {
  const d = [0, 60, 120, 180, 240, 300]
    .map(a => `M 0 0 L ${at(a, r)} M ${at(a - 22, r * 0.86)} L ${at(a, r * 0.52)} L ${at(a + 22, r * 0.86)}`)
    .join(' ');
  return (
    <path
      d={d}
      transform={`translate(${x} ${y}) rotate(${turn})`}
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={opacity}
    />
  );
}

// Neige posée sur le haut de la cible : plus épaisse au sommet, elle s'affine
// en descendant sur les côtés.
const SNOW_SPAN = 66;
const LUMPS = 11;
const snowCap = (() => {
  const step = (2 * SNOW_SPAN) / LUMPS;
  let d = `M ${at(-SNOW_SPAN, RADII.rim - 1)}`;
  for (let k = 0; k < LUMPS; k++) {
    const mid = -SNOW_SPAN + (k + 0.5) * step;
    const end = -SNOW_SPAN + (k + 1) * step;
    const depth = 1 - Math.abs(mid) / (SNOW_SPAN + 14);
    d += ` Q ${at(mid, RADII.rim + 4 + depth * (k % 2 ? 9 : 12))} ${at(end, RADII.rim + (k === LUMPS - 1 ? -1 : 1 + depth * 2))}`;
  }
  return `${d} A ${RADII.rim - 1} ${RADII.rim - 1} 0 0 0 ${at(-SNOW_SPAN, RADII.rim - 1)} Z`;
})();

// Glaçons : ils pendent droit vers le bas, sous la moitié basse du disque.
const ICICLES = Array.from({ length: 21 }, (_, k) => {
  const angle = 110 + k * 7;
  const [x, y] = at(angle, RADII.rim - 2).split(' ').map(Number);
  const side = Math.abs(Math.sin((angle * Math.PI) / 180));
  const len = (6 + side * 14) * [1.15, 0.65, 0.9][k % 3];
  const w = k % 2 ? 2 : 2.8;
  return `M ${x - w} ${y - 2} L ${x + w} ${y - 2} L ${x} ${(y + len).toFixed(2)} Z`;
}).join(' ');

// Derrière le disque : seul ce qui en dépasse se voit, les chiffres restent nets.
export const Icicles = memo(function Icicles() {
  return (
    <g className="hiver__decor">
      <Flake x={-101} y={-99} r={13} turn={12} color={ICE} width={1.4} opacity={0.55} />
      <Flake x={103} y={-95} r={9} turn={-8} color={ICE} width={1.2} opacity={0.4} />
      <Flake x={101} y={102} r={11} turn={20} color={ICE} width={1.3} opacity={0.5} />
      <path d={ICICLES} fill={ICE} opacity="0.9" />
    </g>
  );
});

export const SnowCap = memo(function SnowCap() {
  return <path className="hiver__decor" d={snowCap} fill={SNOW} stroke="#b9ddf2" strokeWidth="0.8" />;
});

// Bull : glace bleue autour, neige au centre (50).
export function FrozenBull() {
  return (
    <>
      <circle r={RADII.outerBull} fill="#1c6db5" stroke={SNOW} strokeWidth="1" />
      <circle r={RADII.innerBull} fill={SNOW} />
      <Flake r={5.4} color="#1c6db5" width={1} />
    </>
  );
}

// Flocons qui tombent derrière la cible, pour qu'elle reste lisible : du HTML animé en `transform`, pas du
// SVG, pour ne pas redessiner la cible à chaque image. [position %, taille %
// de la cible, durée s, avance s, dérive en tailles de flocon]
const FALLING = [
  [4, 1.5, 11, 0, 3], [15, 1, 15, -5, -3], [25, 1.8, 12, -8, 3], [36, 1.1, 16, -2, 2],
  [47, 1.3, 13, -11, -4], [58, 1, 15, -4, 4], [69, 1.8, 11, -6, -3], [80, 1.2, 16, -13, 3], [92, 1.6, 12, -3, -2],
];
export const Snowfall = memo(function Snowfall() {
  return (
    <div className="hiver__snow" aria-hidden="true">
      {FALLING.map(([x, size, duration, delay, drift]) => (
        <i
          key={x}
          style={{
            left: `${x}%`,
            width: `${size}%`,
            '--drift': `${drift * 100}%`,
            animationDuration: `${duration}s`,
            animationDelay: `${delay}s`,
          }}
        />
      ))}
    </div>
  );
});
