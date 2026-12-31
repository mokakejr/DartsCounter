import { useId } from 'react';
import { usePlayers } from '../lib/usePlayers.jsx';
import { fmt } from '../lib/format.js';
import Head from './Head.jsx';
import { path, sample, smooth } from './curve.js';

/** La course : une ligne par joueur, qui finit sur sa tête et son Elo. */
export default function Race({ curves, me, width, height, head, label }) {
  const { seat } = usePlayers();
  const id = useId();
  const last = curves[0].points.length - 1;
  const lines = curves.map(c => ({ name: c.name, elo: c.points.at(-1), points: sample(smooth(c.points, 3), 12) }));
  const values = lines.flatMap(l => l.points.map(p => p[1]));
  const lo = Math.min(...values) - 120, hi = Math.max(...values) + 160;
  const margin = head + label;
  const x = i => (i / last) * (width - margin - 14);
  const y = elo => height - 10 - ((elo - lo) / (hi - lo)) * (height - 24);

  // Les têtes ne se chevauchent jamais : on les écarte vers le bas, puis on remonte si ça dépasse.
  const gap = head + 8;
  const ends = lines.map(l => ({ ...l, y: y(l.elo) })).sort((a, b) => a.y - b.y);
  ends.forEach((e, i) => { if (i) e.y = Math.max(e.y, ends[i - 1].y + gap); });
  for (let i = ends.length - 1, limit = height - head / 2; i >= 0; i--, limit = ends[i + 1].y - gap) ends[i].y = Math.min(ends[i].y, limit);

  // La fin de la ligne glisse vers sa tête.
  const drawn = e => {
    const shift = e.y - y(e.elo);
    return path([
      ...e.points.map(([i, elo]) => {
        const t = Math.max(0, (i / last - 0.64) / 0.36);
        return [x(i), y(elo) + shift * t * t * (3 - 2 * t)];
      }),
      [width - margin + 14, e.y],
    ]);
  };
  const order = [...ends].sort((a, b) => (a.name === me) - (b.name === me) || a.elo - b.elo); // moi par-dessus
  return (
    <div className="race" style={{ aspectRatio: `${width}/${height}` }}>
      <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <defs>
          {order.map((e, i) => (
            <linearGradient key={e.name} id={`${id}${i}`} x1="0" x2={width * 0.4} y1="0" y2="0" gradientUnits="userSpaceOnUse" style={seat(e.name)}>
              <stop offset="0" stopColor="var(--seat)" stopOpacity="0" /><stop offset="1" stopColor="var(--seat)" />
            </linearGradient>
          ))}
        </defs>
        {order.map((e, i) => <path key={e.name} className={e.name === me ? 'is-me' : undefined} stroke={`url(#${id}${i})`} d={drawn(e)} />)}
      </svg>
      {ends.map(e => (
        <span key={e.name} className={`race__end${e.name === me ? ' race__end--me' : ''}`}
          style={{ ...seat(e.name), left: `${((width - margin) / width) * 100}%`, top: `${(e.y / height) * 100}%` }}>
          <Head name={e.name} size={head} /><b>{fmt(e.elo)}</b>
        </span>
      ))}
    </div>
  );
}
