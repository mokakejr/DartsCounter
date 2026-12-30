import { useEffect, useRef, useState } from 'react';
import { censorName } from '../censor.js';
import Mascot, { mascotFor } from './Mascot.jsx';
import { CHAT_COOLDOWN_MS } from './useStands.js';
import { campColor } from './labels.js';
import './Chat.css';

const MAX_LEN = 60;

/** Tout ce qui s'est dit, le plus récent en bas. Les joueurs qui répondent
 *  ont leur couleur ; `isMine` dit quels messages passent à droite. */
export function ChatList({ chat, fans, players, isMine = () => false }) {
  const list = useRef(null);
  useEffect(() => { list.current?.scrollTo(0, list.current.scrollHeight); }, [chat.length]);
  return (
    <ol className="chat__list" ref={list}>
      {chat.map((m, i) => (
        <li key={m.key ?? i} className={`chat__msg${isMine(m) ? ' chat__msg--me' : ''}${m.from_player ? ' chat__msg--player' : ''}`} style={{ '--side': campColor(players, m.sender_id) }}>
          {!m.from_player && <span className="chat__face"><Mascot id={mascotFor(m.sender_id, m.avatar)} scarf={campColor(players, fans[m.sender_id]?.side)} /></span>}
          <p><small>{censorName(m.sender_id)}</small>{m.message}</p>
        </li>
      ))}
    </ol>
  );
}

/** Des répliques prêtes, ou la sienne. `lines(tirage)` donne les répliques. */
export function ChatForm({ lines, placeholder, onSend }) {
  const [draft, setDraft] = useState('');
  const [shuffle, setShuffle] = useState(() => Math.floor(Math.random() * 50));
  const [ready, setReady] = useState(true);
  useEffect(() => {
    if (ready) return undefined;
    const id = setTimeout(() => setReady(true), CHAT_COOLDOWN_MS);
    return () => clearTimeout(id);
  }, [ready]);

  function say(message) {
    if (!ready || !message.trim()) return;
    onSend(message.trim());
    setDraft('');
    setReady(false);
    setShuffle(n => n + 1);
  }

  return (
    <>
      <div className="chat__taunts">
        {lines(shuffle).map(line => (
          <button key={line} className="chat__taunt" disabled={!ready} onClick={() => say(line)}>{line}</button>
        ))}
        <button className="chat__taunt chat__taunt--more" onClick={() => setShuffle(n => n + 1)}>D’autres</button>
      </div>
      <form className="chat__form" onSubmit={e => { e.preventDefault(); say(draft); }}>
        <input value={draft} maxLength={MAX_LEN} placeholder={placeholder} aria-label="Ton message" onChange={e => setDraft(e.target.value)} />
        <button type="submit" disabled={!ready || !draft.trim()}>{ready ? 'ENVOYER' : 'SOUFFLE'}</button>
      </form>
    </>
  );
}

/** Le panneau qui monte du bas ; un tap à côté le referme. */
export function Sheet({ title, action, onClose, children }) {
  useEffect(() => {
    const esc = e => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div className="chat" onClick={onClose}>
      <section className="chat__sheet" role="dialog" aria-label={title} onClick={e => e.stopPropagation()}>
        <header className="chat__head">
          <h2>{title}</h2>
          {action}
          <button className="chat__close" aria-label="Fermer" onClick={onClose}>✕</button>
        </header>
        {children}
      </section>
    </div>
  );
}
