import { SECTORS } from '../../../shared/ui/board.js';

const pt = (r, deg) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [(110 + r * Math.cos(a)).toFixed(2), (110 + r * Math.sin(a)).toFixed(2)];
};
function sector(inner, outer, k, gap) {
  const a = k * 18 - 9 + gap, b = k * 18 + 9 - gap;
  return `M ${pt(inner, a).join(' ')} L ${pt(outer, a).join(' ')} A ${outer} ${outer} 0 0 1 ${pt(outer, b).join(' ')} L ${pt(inner, b).join(' ')} A ${inner} ${inner} 0 0 0 ${pt(inner, a).join(' ')} Z`;
}
const WIDE = SECTORS.map((_, k) => [sector(14, 56, k, 0.4), sector(67, 94, k, 0.4)]);
const RING = SECTORS.map((_, k) => [sector(57, 66, k, 0.9), sector(95.5, 108, k, 0.9)]);

/** La cible qui se remplit : ses 20 secteurs s'allument depuis le 20, dans le sens des aiguilles. */
export default function Dartboard({ part, numbers, className = '' }) {
  const lit = Math.round(part * 20);
  return (
    <svg className={`dial ${className}`} viewBox={numbers ? '-12 -12 244 244' : '0 0 220 220'} aria-hidden="true">
      {SECTORS.map((n, k) => (
        <g key={n} className={k < lit ? 'is-on' : k % 2 ? 'is-even' : undefined}>
          {WIDE[k].map(d => <path key={d} className="dial__wide" d={d} />)}
          {RING[k].map(d => <path key={d} className="dial__ring" d={d} />)}
          {numbers && <text x={pt(116, k * 18)[0]} y={pt(116, k * 18)[1]}>{n}</text>}
        </g>
      ))}
      <circle cx="110" cy="110" r="10" />
    </svg>
  );
}
