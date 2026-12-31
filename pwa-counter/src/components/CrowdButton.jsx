import { useState } from 'react';
import { createPortal } from 'react-dom';
import { pseudo } from '../names.js';
import Sheet from './Sheet.jsx';
import { ChatForm, ChatList } from '../watch/Chat.jsx';
import Mascot, { mascotFor } from '../watch/Mascot.jsx';
import { comebacks } from '../watch/commentary.js';
import { campColor, online, plural } from '../watch/labels.js';
import './CrowdButton.css';

/**
 * Le bouton des gradins, côté joueurs : combien de monde regarde et, au tap,
 * qui est là et pour qui, tout ce qui s'est dit, et de quoi répondre. C'est
 * aussi là qu'on coupe les gradins (Mode Focus).
 * `authors` : ceux qui jouent sur ce téléphone, et peuvent donc répondre.
 */
export default function CrowdButton({ className, crowd, current, authors, muted, onToggle, emit }) {
  const [open, setOpen] = useState(false);
  const count = online(crowd.fans).length;
  return (
    <>
      <button className={`${className} crowd-button${muted ? ' crowd-button--muted' : ''}`} aria-label={`Les gradins : ${plural(count, 'fan')}`} onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <circle cx="12" cy="6" r="3.6" /><circle cx="4.6" cy="9" r="2.8" /><circle cx="19.4" cy="9" r="2.8" />
          <path d="M6.6 16.5c0-3.6 2.2-5.6 5.4-5.6s5.4 2 5.4 5.6zM0 16.5c0-2.6 1.6-4.1 4.2-4.1.7 0 1.2.1 1.7.3-.9 1-1.3 2.3-1.3 3.8zM24 16.5c0-2.6-1.6-4.1-4.2-4.1-.7 0-1.2.1-1.7.3.9 1 1.3 2.3 1.3 3.8z" />
          <rect x="0" y="18.3" width="24" height="3.2" rx="1.2" />
          {muted && <path d="M3 22L21 2" stroke="var(--danger)" strokeWidth="3" strokeLinecap="round" />}
        </svg>
        {count > 0 && <span className="crowd-button__count">{count}</span>}
      </button>
      {open && createPortal(
        <CrowdSheet crowd={crowd} current={current} authors={authors} muted={muted} onToggle={onToggle} emit={emit} onClose={() => setOpen(false)} />,
        document.body,
      )}
    </>
  );
}

function CrowdSheet({ crowd, current, authors, muted, onToggle, emit, onClose }) {
  const { fans, players, chat } = crowd;
  const [author, setAuthor] = useState(authors.includes(current) ? current : authors[0]);
  const here = online(fans);
  const camps = [...players, null]
    .map(name => ({ name, crew: here.filter(([, f]) => (f.side ?? null) === name) }))
    .filter(c => c.crew.length);

  return (
    <Sheet
      title={here.length ? 'Ils vous regardent' : 'Personne dans les gradins'}
      action={<button className="sheet__action" aria-pressed={muted} onClick={onToggle}>{muted ? 'Remettre' : 'Couper'}</button>}
      onClose={onClose}
    >
      {camps.length > 0 && (
        <div className="camps">
          {camps.map(({ name, crew }) => (
            <section key={name ?? 'neutre'} className="camps__one" style={{ '--side': campColor(players, name) ?? 'var(--ck-soft)' }}>
              <h3>{name ? `Pour ${pseudo(name)}` : 'Pas de favori'}</h3>
              <ul>
                {crew.map(([who, f]) => (
                  <li key={who}><Mascot id={mascotFor(who, f.avatar)} scarf={campColor(players, f.side)} />{pseudo(who)}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {chat.length > 0 && <ChatList chat={chat} fans={fans} players={players} isMine={m => m.from_player && authors.includes(m.sender_id)} />}
      {here.length > 0 && (
        <>
          {authors.length > 1 && (
            <div className="camps__authors" role="group" aria-label="Qui répond ?">
              {authors.map(name => (
                <button key={name} aria-pressed={name === author} style={{ '--side': campColor(players, name) }} onClick={() => setAuthor(name)}>{pseudo(name)}</button>
              ))}
            </div>
          )}
          <ChatForm
            lines={comebacks}
            placeholder={`${pseudo(author)} répond…`}
            onSend={message => { emit({ event: 'CHAT_MESSAGE', player: author, message }); onClose(); }}
          />
        </>
      )}
    </Sheet>
  );
}
