import { usePlayers } from '../lib/usePlayers.jsx';
import { HEAD, fighterImage } from './fighters.js';

/** Une tête dans un carré à la couleur du joueur. */
export default function Head({ name, size = 44 }) {
  const { of } = usePlayers();
  const { fighter, color } = of(name);
  const [x, y] = HEAD[fighter] ?? [0.5, 0.4];
  const width = size * 1.75;
  return (
    <span className="head" style={{ '--seat': color, width: size, height: size }}>
      <img alt="" src={fighterImage(fighter)} style={{ width, left: size / 2 - width * x, top: size / 2 - width * y }} />
    </span>
  );
}
