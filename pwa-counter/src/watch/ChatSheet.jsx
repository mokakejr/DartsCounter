import { useEffect, useRef, useState } from 'react';
import { censorName } from '../censor.js';
import Mascot, { mascotFor } from './Mascot.jsx';
import { taunts } from './commentary.js';
import { CHAT_COOLDOWN_MS } from './useStands.js';
import './ChatSheet.css';

const MAX_LEN = 60;

/** Lancer une vanne : des répliques prêtes selon ce qui vient de se passer,
 *  ou la sienne. L'historique est au-dessus. */
export default function ChatSheet({ chat, fans, me, about, colorOf, onSend, onClose }) {
  const [draft, setDraft] = useState('');
  const [shuffle, setShuffle] = useState(() => Math.floor(Math.random() * 50));
  const [ready, setReady] = useState(true);
  const list = useRef(null);

  useEffect(() => { list.current?.scrollTo(0, list.current.scrollHeight); }, [chat.length]);
  useEffect(() => {
    if (ready) return undefined;
    const id = setTimeout(() => setReady(true), CHAT_COOLDOWN_MS);
    return () => clearTimeout(id);
  }, [ready]);
  useEffect(() => {
    const esc = e => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  function say(message) {
    if (!ready || !message.trim()) return;
    onSend(message.trim());
    setDraft('');
    setReady(false);
    setShuffle(n => n + 1);
  }

  return (
    <div className="chat" onClick={onClose}>
      <section className="chat__sheet" role="dialog" aria-label="Lancer une vanne" onClick={e => e.stopPropagation()}>
        <header className="chat__head">
          <h2>Lance une vanne</h2>
          <button className="chat__close" aria-label="Fermer" onClick={onClose}>✕</button>
        </header>
        {chat.length > 0 && (
          <ol className="chat__list" ref={list}>
            {chat.map(m => (
              <li key={m.key} className={`chat__msg${m.sender_id === me ? ' chat__msg--me' : ''}`}>
                <span className="chat__face"><Mascot id={mascotFor(m.sender_id, m.avatar)} scarf={colorOf(fans[m.sender_id]?.side)} /></span>
                <p><small>{censorName(m.sender_id)}</small>{m.message}</p>
              </li>
            ))}
          </ol>
        )}
        <div className="chat__taunts">
          {taunts(censorName(about.player), about.level, shuffle).map(line => (
            <button key={line} className="chat__taunt" disabled={!ready} onClick={() => say(line)}>{line}</button>
          ))}
          <button className="chat__taunt chat__taunt--more" onClick={() => setShuffle(n => n + 1)}>D’autres</button>
        </div>
        <form className="chat__form" onSubmit={e => { e.preventDefault(); say(draft); }}>
          <input value={draft} maxLength={MAX_LEN} placeholder="Ou la tienne" aria-label="Ton message" onChange={e => setDraft(e.target.value)} />
          <button type="submit" disabled={!ready || !draft.trim()}>{ready ? 'ENVOYER' : 'SOUFFLE'}</button>
        </form>
      </section>
    </div>
  );
}
