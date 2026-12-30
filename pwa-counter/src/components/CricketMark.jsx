import './CricketMark.css';

/* Marque de Cricket : un anneau en trois parts, une par touche. À la troisième
   le numéro est fermé : le centre se remplit et porte une coche.
   La couleur vient de --mark-on / --mark-off, la taille de --mark. */
const RADIUS = 38;
const GAP = 7; // degrés laissés libres de chaque côté d'une part

const at = deg => {
  const a = (deg - 90) * Math.PI / 180;
  return `${(50 + RADIUS * Math.cos(a)).toFixed(1)} ${(50 + RADIUS * Math.sin(a)).toFixed(1)}`;
};
const PARTS = [0, 120, 240].map(
  from => `M ${at(from + GAP)} A ${RADIUS} ${RADIUS} 0 0 1 ${at(from + 120 - GAP)}`
);

export default function CricketMark({ marks = 0 }) {
  const n = Math.min(marks, 3);
  return (
    <svg className="cmark" viewBox="0 0 100 100" role="img" aria-label={n === 3 ? 'Fermé' : `${n} sur 3`}>
      {PARTS.map((d, i) => (
        <path key={d} d={d} className={`cmark__part${i < n ? ' cmark__part--on' : ''}`} />
      ))}
      {n === 3 && (
        <g className="cmark__closed">
          <circle cx="50" cy="50" r="20" />
          <path d="M 41 51 L 48 58 L 60 43" />
        </g>
      )}
    </svg>
  );
}
