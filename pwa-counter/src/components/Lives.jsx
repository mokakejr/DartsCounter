import { Calavera } from '../../../shared/ui/MuertosDecor.jsx';
import './Lives.css';

const ROW = 5; // au-delà, un cœur et le nombre

function Heart({ lost }) {
  return (
    <svg className={`life${lost ? ' life--lost' : ''}`} viewBox="0 0 24 22" aria-hidden="true">
      <path d="M12 21.4C5.2 16.3 1 12.3 1 7.3 1 3.6 3.8 1 7 1c2 0 3.9 1 5 2.7C13.1 2 15 1 17 1c3.2 0 6 2.6 6 6.3 0 5-4.2 9-11 14.1z" />
      {!lost && <ellipse cx="7" cy="6.4" rx="2.5" ry="1.7" transform="rotate(-38 7 6.4)" />}
    </svg>
  );
}

/** Les vies d'un joueur : des cœurs pleins, l'empreinte de ceux qu'il a perdus
 *  (`max`), et une calavera quand il n'en reste plus. */
export default function Lives({ left, max = left, className }) {
  const label = left > 0 ? `${left} vie${left > 1 ? 's' : ''}` : 'Plus de vie';
  return (
    <span className={`lives${left === 1 && max > 1 ? ' lives--last' : ''}${className ? ` ${className}` : ''}`} role="img" aria-label={label}>
      {left <= 0 ? <svg className="life life--out" viewBox="-16 -16 32 32" aria-hidden="true"><Calavera /></svg>
        : max > ROW ? <><Heart /><b>{left}</b></>
          : Array.from({ length: max }, (_, i) => <Heart key={i} lost={i >= left} />)}
    </span>
  );
}
