import { useEffect, useRef, useState } from 'react';
import { speak } from '../speech.js';
import { censorName } from '../censor.js';
import Mascot, { mascotFor } from '../watch/Mascot.jsx';
import { campColor, online } from '../watch/labels.js';
import './CrowdOverlay.css';

const MESSAGE_MS = 5000;
const MAX_HEADS = 6;

/**
 * Les gradins vus par les joueurs : les mascottes se penchent au bord droit,
 * dans une marge que l'écran leur laisse. Celles qui supportent le joueur en
 * cours s'avancent, celle qui parle a sa bulle. Jamais interactif : on joue
 * dessous. Rien en Mode Focus.
 */
export default function CrowdOverlay({ crowd, message, current, muted }) {
  const { fans, players } = crowd;
  const [messages, setMessages] = useState([]);
  const lastKey = useRef(null);
  const timers = useRef(new Set());

  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    // Un message déjà traité, ou reçu cloche coupée, ne ressort jamais.
    if (!message || message.key === lastKey.current) return;
    lastKey.current = message.key;
    if (muted || message.from_player) return;
    // Lecture vocale façon Twitch — les mains du joueur sont occupées.
    speak(`${censorName(message.sender_id)} dit : ${message.message}`);
    setMessages(list => [...list.filter(m => m.sender_id !== message.sender_id), message]);
    const t = setTimeout(() => {
      timers.current.delete(t);
      setMessages(list => list.filter(m => m.key !== message.key));
    }, MESSAGE_MS);
    timers.current.add(t);
  }, [message, muted]);

  if (muted) return null;
  const here = online(fans);
  const heads = here.slice(0, MAX_HEADS);
  // Qui parle se montre, même s'il était au deuxième rang.
  for (const m of messages) {
    if (!heads.some(([name]) => name === m.sender_id)) {
      heads.splice(-1, heads.length < MAX_HEADS ? 0 : 1, [m.sender_id, fans[m.sender_id] ?? { avatar: m.avatar }]);
    }
  }
  if (!heads.length) return null;

  return (
    <ul className="crowd-side" aria-live="polite">
      {heads.map(([name, fan]) => {
        const said = messages.find(m => m.sender_id === name);
        const cheering = fan.side === current;
        return (
          <li key={name} className={said ? 'crowd-side__talk' : cheering ? 'crowd-side__cheer' : ''}>
            {said && <p key={said.key}><b>{censorName(name)}</b>{said.message}</p>}
            <span><Mascot id={mascotFor(name, fan.avatar)} scarf={campColor(players, fan.side)} mood={said ? 'talk' : cheering ? 'cheer' : 'idle'} /></span>
          </li>
        );
      })}
    </ul>
  );
}
