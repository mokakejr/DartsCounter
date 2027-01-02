import { Link } from 'react-router-dom';
import { fmt } from '../lib/format.js';
import { trophyImage } from '../lib/trophyArt.js';
import './LevelBrick.css';

/** Le niveau : il monte à chaque partie et ne redescend jamais. */
export default function LevelBrick({ level }) {
  const { lv, name, xp, next_xp: next, pct, gift } = level;
  return (
    <Link to="/xp" className="level">
      <img alt="" src={trophyImage(`xp_lv${lv}`)} />
      <div>
        <span>Niveau {lv}</span><b>{name}</b>
        <i style={{ '--pct': `${pct}%` }} />
        <span>{next ? `${fmt(xp)} points sur ${fmt(next)}` : `${fmt(xp)} points, tout en haut`}</span>
        {gift && <span>Ensuite, {gift}</span>}
      </div>
    </Link>
  );
}
