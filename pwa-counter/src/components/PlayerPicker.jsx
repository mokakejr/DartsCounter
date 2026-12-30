import { useState } from 'react';
import Face from './Face.jsx';
import Sheet from './Sheet.jsx';
import './PlayerPicker.css';

const MAX_NAME = 20;
const plain = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Qui joue ? On touche les visages dans l'ordre de jeu ; un nom inconnu
 *  s'ajoute depuis la recherche. `single` : un seul joueur (jeux en solo). */
export default function PlayerPicker({ players, names, label, avatar, single = false, onChange, onAdd, onClose }) {
  const [search, setSearch] = useState('');
  const q = search.trim();
  const shown = q ? names.filter(n => plain(label(n)).includes(plain(q)) || plain(n).includes(plain(q))) : names;
  const canAdd = q && !names.some(n => plain(n) === plain(q));

  function toggle(name) {
    if (players.includes(name)) onChange(players.filter(n => n !== name));
    else onChange(single ? [name] : [...players, name]);
    setSearch('');
  }
  function submit(e) {
    e.preventDefault();
    if (canAdd) onAdd(q);
    const name = canAdd ? q : shown.length === 1 ? shown[0] : null;
    if (name) toggle(name);
  }

  return (
    <Sheet
      title="Qui joue ?"
      action={players.length > 0 && <button className="sheet__action" onClick={() => onChange([])}>Vider</button>}
      onClose={onClose}
    >
      <form className="picker__search" onSubmit={submit}>
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Chercher ou ajouter un nom"
          aria-label="Chercher ou ajouter un nom"
          maxLength={MAX_NAME}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
        />
        {canAdd && <button type="submit">Ajouter</button>}
      </form>
      <ul className="picker__faces">
        {shown.map(name => {
          const seat = players.indexOf(name);
          return (
            <li key={name}>
              <button aria-pressed={seat >= 0} onClick={() => toggle(name)}>
                <Face label={label(name)} avatar={avatar(name)} seat={seat} />
                {seat >= 0 && !single && <b>{seat + 1}</b>}
                <span>{label(name)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {!shown.length && <p className="picker__none">{q ? 'Personne à ce nom pour l’instant.' : 'Écris un premier nom pour commencer.'}</p>}
      <button className="u-go" onClick={onClose}>C’est bon</button>
    </Sheet>
  );
}
