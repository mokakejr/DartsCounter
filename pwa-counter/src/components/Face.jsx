import { fighterImage } from '../../../shared/ui/fighters.js';
import './Face.css';

/** La tête du perso d'un joueur, à la couleur de sa place (0 = premier à jouer). */
export default function Face({ fighter, seat }) {
  return (
    <span className="face" style={{ '--seat': `var(--seat-${(seat % 8) + 1})` }} aria-hidden="true">
      <img src={fighterImage(fighter)} alt="" />
    </span>
  );
}
