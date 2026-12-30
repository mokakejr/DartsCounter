import { useEffect, useRef, useState } from 'react';
import { speak } from '../speech.js';
import { censorName } from '../censor.js';
import Mascot, { mascotFor } from '../watch/Mascot.jsx';
import './ChatOverlay.css';

/**
 * Chat des gradins côté joueur : la mascotte de celui qui parle et sa bulle,
 * en bas de l'écran. Fugace (5 s) et jamais interactif : on joue dessous. Alimenté par les CHAT_MESSAGE
 * reçus via useLiveMatch ; muet en Mode Focus (le serveur ne les envoie
 * déjà plus, ceci est la double sécurité).
 */
const FADE_MS = 5000;
const MAX_SHOWN = 3;

export default function ChatOverlay({ message }) {
  const [messages, setMessages] = useState([]);
  const lastKey = useRef(null);

  useEffect(() => {
    if (!message) return;
    // Réactivation de la cloche : la prop repasse de null au DERNIER message
    // encore en mémoire — on ne rejoue jamais un message déjà traité, seuls
    // les nouveaux entrants comptent.
    if (message.key === lastKey.current) return;
    lastKey.current = message.key;
    // Lecture vocale façon Twitch — les mains du joueur sont occupées.
    speak(`${censorName(message.sender_id)} dit : ${message.message}`);
    const id = message.key;
    setMessages(prev => [...prev.slice(-(MAX_SHOWN - 1)), message]);
    const t = setTimeout(() => {
      setMessages(prev => prev.filter(m => m.key !== id));
    }, FADE_MS);
    return () => clearTimeout(t);
  }, [message]);

  if (messages.length === 0) return null;
  return (
    <div className="chat-overlay" aria-live="polite">
      {messages.map(m => (
        <div key={m.key} className="chat-overlay__msg">
          <Mascot id={mascotFor(m.sender_id, m.avatar)} mood="talk" />
          <p><b>{censorName(m.sender_id)}</b>{m.message}</p>
        </div>
      ))}
    </div>
  );
}
