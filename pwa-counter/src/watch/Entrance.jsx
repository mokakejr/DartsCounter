import { useState } from 'react';
import Mascot, { MASCOT_IDS, mascotLabel } from './Mascot.jsx';
import './Entrance.css';

const guestName = () => `Spectateur-${Math.floor(100 + Math.random() * 900)}`;

/** La porte des gradins : une mascotte, un pseudo, et on entre. */
export default function Entrance({ initial, onEnter, onLeave }) {
  const [mascot, setMascot] = useState(() => initial.avatar ?? MASCOT_IDS[Math.floor(Math.random() * MASCOT_IDS.length)]);
  const [name, setName] = useState(initial.name ?? '');

  return (
    <form className="entrance" onSubmit={e => { e.preventDefault(); onEnter(name.trim() || guestName(), mascot); }}>
      <button type="button" className="entrance__back" onClick={onLeave}>← Retour</button>
      <div className="entrance__me"><Mascot id={mascot} mood="cheer" /></div>
      <h1 className="entrance__title">Qui es-tu dans les gradins ?</h1>
      <div className="entrance__grid">
        {MASCOT_IDS.map(id => (
          <button
            key={id}
            type="button"
            aria-label={mascotLabel(id)}
            aria-pressed={id === mascot}
            className={`entrance__pick${id === mascot ? ' entrance__pick--on' : ''}`}
            onClick={() => setMascot(id)}
          >
            <Mascot id={id} />
          </button>
        ))}
      </div>
      <input
        className="entrance__name"
        value={name}
        maxLength={20}
        placeholder="Ton pseudo"
        aria-label="Ton pseudo"
        onChange={e => setName(e.target.value)}
      />
      <button type="submit" className="entrance__go">{name.trim() ? 'ENTRER' : 'ENTRER EN ANONYME'}</button>
    </form>
  );
}
