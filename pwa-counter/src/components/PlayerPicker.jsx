import { useEffect, useState } from 'react';
import { decorOf } from '../names.js';
import FighterCard from './FighterCard.jsx';
import './PlayerPicker.css';

const MAX_NAME = 12; // même limite que le serveur
const plain = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Qui joue ? On touche les cartes dans l'ordre de jeu ; un nom inconnu
 *  s'ajoute depuis la recherche. `single` : un seul joueur (jeux en solo). */
export default function PlayerPicker({ players, names, label, fighter, single = false, onChange, onAdd, onClose }) {
  const [search, setSearch] = useState('');
  const q = search.trim();
  const shown = q ? names.filter(n => plain(label(n)).includes(plain(q)) || plain(n).includes(plain(q))) : names;
  const canAdd = q && !names.some(n => plain(n) === plain(q));

  useEffect(() => {
    const esc = e => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  function toggle(name) {
    if (players.includes(name)) onChange(players.filter(n => n !== name));
    else onChange(single ? [name] : [...players, name]);
    setSearch('');
  }
  function create() {
    onAdd(q);
    toggle(q);
  }
  // Entrée prend le seul joueur trouvé ; elle ne crée quelqu'un que si personne ne correspond.
  function submit(e) {
    e.preventDefault();
    if (shown.length === 1) toggle(shown[0]);
    else if (canAdd && !shown.length) create();
  }

  return (
    <section className={`picker${players.length && !q ? '' : ' picker--open'}`} role="dialog" aria-modal="true" aria-label="Qui joue ?">
      <header>
        <h2>Qui joue ?</h2>
        <form role="search" onSubmit={submit}>
          <input
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={names.length ? 'Chercher un joueur' : 'Ajouter un joueur'}
            aria-label="Chercher ou ajouter un joueur"
            maxLength={MAX_NAME}
            autoFocus={!names.length}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
          {canAdd && <button type="button" onClick={create}>Ajouter</button>}
        </form>
        {players.length > 0 && <button className="picker__clear" onClick={() => onChange([])}>Vider</button>}
      </header>
      <ul>
        {shown.map(name => {
          const seat = players.indexOf(name);
          return (
            <li key={name}>
              <FighterCard name={label(name)} fighter={fighter(name)} decor={decorOf(name)} seat={seat} tag={single ? 'Joue' : `Joueur ${seat + 1}`} onToggle={() => toggle(name)} />
            </li>
          );
        })}
      </ul>
      {!shown.length && <p>{q ? `Personne à ce nom. Touche « Ajouter » pour créer ${q}.` : 'Écris un premier nom pour commencer.'}</p>}
      <button className="u-go" onClick={onClose}>{players.length > 1 ? `C’est bon, on est ${players.length}` : 'C’est bon'}</button>
    </section>
  );
}
