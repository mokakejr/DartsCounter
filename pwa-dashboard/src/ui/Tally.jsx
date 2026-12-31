/** Les bâtons du 51 : une partie, un bâton. Sur une ligne avec `row` paquets, sinon sept de front.
 *  Au-delà de vingt paquets, on s'arrête : le nombre est écrit à côté. */
export default function Tally({ n, row }) {
  const count = Math.min(n, (row ?? 20) * 5);
  const groups = Math.ceil(count / 5), wide = row ?? 7;
  return (
    <svg className="tally" preserveAspectRatio={row ? 'xMinYMid' : 'xMaxYMin'} aria-hidden="true"
      viewBox={`0 0 ${(row ?? Math.min(groups, wide)) * 56} ${Math.ceil(groups / wide) * 50}`}>
      {Array.from({ length: groups }, (_, g) => {
        const size = Math.min(5, count - g * 5);
        return (
          <g key={g} transform={`translate(${8 + (g % wide) * 56} ${7 + Math.floor(g / wide) * 50}) rotate(${((g * 7) % 5) - 2})`}>
            {Array.from({ length: Math.min(4, size) }, (_, i) => <path key={i} d={`M ${i * 9} ${(i * g) % 3} L ${i * 9 - (g % 2)} ${36 - ((i + g) % 3)}`} />)}
            {size === 5 && <path d="M -6 29 L 35 9" />}
          </g>
        );
      })}
    </svg>
  );
}
