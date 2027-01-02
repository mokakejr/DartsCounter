import { headVars, fighterImage } from '../../../shared/ui/fighters.js';
import Fit from '../../../shared/ui/Fit.jsx';
import { sidesOf } from '../modes/teams.js';
import './Teams.css';

/** Les deux équipes, face à face. Toucher quelqu'un l'échange avec celui d'en face. */
export default function TeamPick({ players, label, fighter, onSwap }) {
  return (
    <div className="teams">
      {sidesOf(players).map((side, at) => (
        <div key={at} className="teams__side" style={{ '--one': `var(--seat-${at + 1})`, '--two': `var(--seat-${at + 3})` }}>
          {side.map(name => (
            <button key={name} aria-label={`Changer ${label(name)} d’équipe`} onClick={() => onSwap(name)}>
              <img alt="" src={fighterImage(fighter(name))} style={headVars(fighter(name), at ? 'left' : 'right')} />
            </button>
          ))}
          <p>{side.map(name => <Fit key={name}>{label(name)}</Fit>)}</p>
        </div>
      ))}
    </div>
  );
}
