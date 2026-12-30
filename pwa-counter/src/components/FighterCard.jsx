import { fighterImage } from '../fighters.js';
import './FighterCard.css';

/** La carte penchée d'un joueur. Allumée à la couleur de sa place quand il joue
 *  (seat ≥ 0) : son perso sort alors du cadre. `tag` : la bande du bas. */
export default function FighterCard({ name, fighter, seat, tag, onToggle }) {
  const on = seat >= 0;
  const src = fighterImage(fighter);
  return (
    <div className={`fighter${on ? ' fighter--on' : ''}`} style={{ '--seat': on ? `var(--cat-${(seat % 8) + 1})` : undefined, '--len': [...name].length }}>
      {/* Seule la forme penchée se touche : les rectangles, eux, se chevauchent. */}
      <button aria-pressed={on} aria-label={on ? `${name}, ${tag}` : name} onClick={onToggle} />
      <span className="fighter__glow" aria-hidden="true">
        <span className="fighter__card">
          <span className="fighter__inner">
            <img src={src} alt="" />
            {on && <em>{tag}</em>}
          </span>
        </span>
      </span>
      {on && <img className="fighter__pop" src={src} alt="" aria-hidden="true" />}
      <b aria-hidden="true">{name}</b>
    </div>
  );
}
