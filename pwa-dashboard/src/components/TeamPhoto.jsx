import { fighterImage } from '../ui/fighters.js';
import './TeamPhoto.css';

// Comme une photo de classe : cinq devant, quatre dans les trous, cinq au fond.
const ROWS = [[5, 1], [4, 0.9], [5, 0.82]];

export default function TeamPhoto({ fighters }) {
  let from = 0;
  return (
    <div className="photo" aria-hidden="true">
      {ROWS.map(([size, scale], row) => {
        const here = fighters.slice(from, from + size);
        from += size;
        return here.map((fighter, i) => (
          <img key={`${row}-${i}`} alt="" src={fighterImage(fighter)} style={{ '--x': (i + 0.5) / here.length, '--k': scale, '--r': row, zIndex: 3 - row }} />
        ));
      })}
    </div>
  );
}
