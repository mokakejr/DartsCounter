import { useState } from 'react';
import { createPortal } from 'react-dom';
import { censorName } from '../censor.js';
import Mascot, { mascotFor } from '../watch/Mascot.jsx';
import './CrowdButton.css';

const colorOf = (players, name) => (players.includes(name) ? `var(--cat-${(players.indexOf(name) % 8) + 1})` : null);

/**
 * La cloche des joueurs : combien de monde regarde et, au tap, qui est là et
 * pour qui — par-dessus la partie. C'est aussi là qu'on coupe les gradins.
 */
export default function CrowdButton({ className, crowd, muted, onToggle }) {
  const [open, setOpen] = useState(false);
  const { players } = crowd;
  const here = Object.entries(crowd.fans).filter(([, f]) => f.online);
  const camps = [...players, null]
    .map(name => ({ name, crew: here.filter(([, f]) => (f.side ?? null) === name) }))
    .filter(c => c.crew.length)
    .sort((a, b) => (a.name === null) - (b.name === null) || b.crew.length - a.crew.length);

  return (
    <>
      <button className={`${className} crowd-bell`} aria-label={`Les gradins : ${here.length} fans`} onClick={() => setOpen(true)}>
        {muted ? '🔕' : '🔔'}
        {here.length > 0 && <span className="crowd-bell__count">{here.length}</span>}
      </button>
      {open && createPortal(
        <div className="crowd-sheet" onClick={() => setOpen(false)}>
          <section className="crowd-sheet__panel" role="dialog" aria-label="Qui vous regarde" onClick={e => e.stopPropagation()}>
            <h2>{here.length ? 'Ils vous regardent' : 'Personne dans les gradins'}</h2>
            <div className="crowd-sheet__camps">
              {camps.map(({ name, crew }) => (
                <div key={name ?? 'neutre'} className="crowd-sheet__camp" style={{ '--side': colorOf(players, name) ?? 'var(--ck-soft)' }}>
                  <h3>{name ? `Pour ${name}` : 'Pas de favori'}</h3>
                  <ul>
                    {crew.map(([who, f]) => (
                      <li key={who}>
                        <Mascot id={mascotFor(who, f.avatar)} scarf={colorOf(players, f.side)} />
                        {censorName(who)}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <div className="crowd-sheet__actions">
              <button onClick={onToggle}>{muted ? '🔔 REMETTRE LES GRADINS' : '🔕 COUPER LES GRADINS'}</button>
              <button className="crowd-sheet__back" onClick={() => setOpen(false)}>JOUER</button>
            </div>
          </section>
        </div>, document.body)}
    </>
  );
}
