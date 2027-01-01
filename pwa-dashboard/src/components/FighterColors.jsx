import { useState } from 'react';
import Fit from '../../../shared/ui/Fit.jsx';
import { fighterOf, parseFighter } from '../../../shared/ui/fighters.js';
import { partsOf, swatches } from '../ui/fighterColors.js';
import './FighterColors.css';

/** Les couleurs d'un perso, partie par partie : celles de ses looks, ou n'importe laquelle. */
export default function FighterColors({ fighter, onPick }) {
  const [at, setAt] = useState(0);
  const worn = parseFighter(fighter), parts = partsOf(worn.id);
  const index = Math.min(at, parts.length - 1), part = parts[index];
  const now = i => (worn.colors[i] ?? parts[i].looks[worn.look - 1]).toUpperCase();
  const paint = hex => {
    const own = part.looks[worn.look - 1].toUpperCase() === hex.toUpperCase();
    onPick(fighterOf({ ...worn, colors: parts.map((_, i) => (i === index ? (own ? null : hex) : worn.colors[i] ?? null)) }));
  };
  const offered = swatches(worn.id, part), free = !offered.some(c => c.toUpperCase() === now(index));
  return (
    <div className="tint">
      <div className="tint__parts" role="radiogroup" aria-label="Partie">
        {parts.map(({ nom }, i) => (
          <button key={nom} type="button" role="radio" aria-checked={i === index} onClick={() => setAt(i)}><i style={{ background: now(i) }} />{nom}</button>
        ))}
      </div>
      <div className="tint__colors" role="radiogroup" aria-label={`Couleur : ${part.nom}`}>
        {offered.map((c, i) => {
          const on = c.toUpperCase() === now(index);
          return <button key={c} type="button" role="radio" aria-checked={on} aria-label={`Couleur ${i + 1}`} style={{ background: c }} onClick={() => paint(c)}>{on && <Check />}</button>;
        })}
        <label className={`tint__free${free ? ' is-on' : ''}`} style={free ? { '--mine': now(index) } : undefined}>
          <Fit>Autre</Fit>
          <input type="color" aria-label={`Ma couleur : ${part.nom}`} value={now(index).toLowerCase()} onChange={e => paint(e.target.value)} />
        </label>
      </div>
      {worn.colors.some(Boolean) && <button type="button" className="tint__reset" onClick={() => onPick(fighterOf({ ...worn, colors: [] }))}>Remettre les couleurs du look</button>}
    </div>
  );
}
const Check = () => <svg viewBox="0 0 100 100" aria-hidden="true"><path d="M 28 52 L 44 67 L 73 34" /></svg>;
