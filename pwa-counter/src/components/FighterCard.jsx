import { fighterImage } from '../../../shared/ui/fighters.js';
import CricketMark from '../../../shared/ui/CricketMark.jsx';
import Decor from '../../../shared/ui/Decor.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import './FighterCard.css';

const LONG = 12;
/** Un long pseudo se coupe en deux lignes, au séparateur le plus proche du milieu. */
function lines(name) {
  if (name.length <= LONG) return [name];
  const cuts = [...name.matchAll(/[\s\-_.]/g)].map(m => m.index + 1).filter(i => i > 1 && i < name.length - 1);
  const mid = name.length / 2;
  const at = cuts.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0] ?? Math.ceil(mid);
  return [name.slice(0, at).trim(), name.slice(at)];
}

/** La carte d'un joueur : une brique, comme celles des jeux. Elle prend la couleur
 *  de sa place et la coche du Cricket quand il joue (seat ≥ 0). `tag` : sa place,
 *  pour les lecteurs d'écran. */
export default function FighterCard({ name, fighter, decor, seat, tag, disabled, onToggle }) {
  const on = seat >= 0;
  return (
    <button
      className={`fighter${on ? ' fighter--on' : ''}`}
      style={{ '--seat': on ? `var(--seat-${(seat % 8) + 1})` : undefined }}
      aria-pressed={on}
      aria-label={on ? `${name}, ${tag}` : name}
      disabled={disabled}
      onClick={onToggle}
    >
      {on && <Decor id={decor} />}
      <img src={fighterImage(fighter)} alt="" />
      <b>{lines(name).map(l => <Fit key={l}>{l}</Fit>)}</b>
      {on && <CricketMark marks={3} />}
    </button>
  );
}
