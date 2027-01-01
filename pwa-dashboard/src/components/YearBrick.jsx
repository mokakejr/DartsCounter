import { Link } from 'react-router-dom';
import Fit from '../../../shared/ui/Fit.jsx';
import { usePlayers } from '../lib/usePlayers.jsx';
import { yearPath } from '../lib/year.js';
import { fighterImage } from '../ui/fighters.js';
import './YearBrick.css';

/** L'entrée de la rétro : le perso devant le millésime. */
export default function YearBrick({ name, year, mine }) {
  const { of, seat } = usePlayers();
  return (
    <Link className="year-brick" style={seat(name)} to={yearPath(name, year)}>
      <em>{year}</em><img alt="" src={fighterImage(of(name).fighter)} />
      <b><Fit>{mine ? 'Ton année' : `L’année de ${of(name).label}`}</Fit></b>
    </Link>
  );
}
