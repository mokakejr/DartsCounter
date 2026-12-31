import { Link } from 'react-router-dom';
import Fit from '../../../shared/ui/Fit.jsx';
import { dayOf } from '../lib/format.js';
import { tone, trophyImage } from '../lib/trophyArt.js';
import { usePlayers } from '../lib/usePlayers.jsx';
import './TrophyBrick.css';

/** Un trophée en brique : l'objet, son nom, qui l'a eu et quand (ou comment l'avoir). */
export default function TrophyBrick({ trophy }) {
  const { of } = usePlayers();
  const { id, cat, name, desc, player, date } = trophy;
  return (
    <Link to={`/trophees?t=${id}`} className="tbrick" style={tone(cat)}>
      <img alt="" src={trophyImage(id)} />
      <div><b><Fit>{name}</Fit></b><span>{player ? `${of(player).label}, ${dayOf(date)}` : desc}</span></div>
    </Link>
  );
}
