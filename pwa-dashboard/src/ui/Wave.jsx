import { useId } from 'react';
import Head from './Head.jsx';
import { tierName } from './Rank.jsx';
import { path, sample, smooth } from './curve.js';

/** L'Elo d'un joueur : une vague pleine à sa couleur, posée sur les paliers. */
export default function Wave({ name, points, tiers, width, height, head }) {
  const id = useId();
  const kept = sample(smooth(points, 1.8), 18);
  const values = kept.map(p => p[1]);
  const lo = Math.min(...values) - 500, hi = Math.max(...values) + 520;
  const x = i => (i / (points.length - 1)) * (width - head / 2 - 14);
  const y = elo => height - ((elo - lo) / (hi - lo)) * height;
  const line = kept.map(([i, elo]) => [x(i), y(elo)]);
  const [endX, endY] = line.at(-1);
  const top = `${path(line)} L${width} ${endY.toFixed(1)}`;
  return (
    <div className="wave" style={{ aspectRatio: `${width}/${height}` }}>
      <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--seat)" stopOpacity=".95" /><stop offset="1" stopColor="var(--seat)" stopOpacity=".08" />
          </linearGradient>
        </defs>
        <path d={`${top} L${width} ${height} L0 ${height} Z`} fill={`url(#${id})`} />
        <path className="wave__line" d={top} />
        {tiers.map(([tier, floor]) => [tier, y(floor)]).filter(([, at]) => at > 18 && at < height - 6).map(([tier, at]) => {
          const left = Math.abs(at + 14 - endY) < head; // la tête est à droite, au même niveau
          return (
            <g key={tier} className="wave__tier">
              <line x1="0" x2={width} y1={at} y2={at} />
              <text x={left ? 16 : width - 14} y={at + 20} textAnchor={left ? 'start' : 'end'}>{tierName(tier)}</text>
            </g>
          );
        })}
      </svg>
      <span className="wave__end" style={{ left: `${(endX / width) * 100}%`, top: `${(endY / height) * 100}%` }}><Head name={name} size={head} /></span>
    </div>
  );
}
