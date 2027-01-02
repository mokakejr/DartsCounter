import { headVars, fighterImage } from '../../../shared/ui/fighters.js';
import Fit from '../../../shared/ui/Fit.jsx';
import { pseudo } from '../names.js';
import { storedFighter } from '../useSetup.js';
import './Teams.css';

/** Les deux d'une équipe, en tête de son score : celui qui lance est allumé.
 *  Les deux équipes se font face, sauf l'une sous l'autre (`toward`). */
export default function TeamHead({ side, at, thrower, onPick, toward = at ? 'left' : 'right' }) {
  const Tag = onPick ? 'button' : 'span';
  return (
    <span className="thead">
      {side.map((name, i) => (
        <Tag key={name} className={name === thrower ? 'thead__on' : undefined} style={{ '--seat': `var(--seat-${at + i * 2 + 1})` }}
          onClick={onPick && (() => onPick(i))} aria-label={onPick && `${pseudo(name)} lance`} aria-pressed={onPick && name === thrower}>
          <i style={headVars(storedFighter(name), toward)}><img alt="" src={fighterImage(storedFighter(name))} /></i>
          <Fit>{pseudo(name)}</Fit>
        </Tag>
      ))}
    </span>
  );
}
