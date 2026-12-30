import { useCallback, useEffect, useRef, useState } from 'react';
import { connectLive } from './live.js';

/**
 * Côté joueur : connexion à la room du match (si un liveId a été créé au
 * setup), émission de deltas + réception des emotes des gradins (Epic 12.2).
 * Tout est no-op quand liveId est null (hors-ligne, backend ancien, solo).
 */
export function useLiveMatch(liveId, name, { onEvent } = {}) {
  const connRef = useRef(null);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;
  const [emote, setEmote] = useState(null); // {emote, sender_id, key}
  const [chatMessage, setChatMessage] = useState(null); // {sender_id, message, key}
  const [crowd, setCrowd] = useState({ fans: {}, players: [], chat: [] }); // qui regarde, et ce qui se dit

  useEffect(() => {
    if (!liveId) return undefined;
    const conn = connectLive(liveId, {
      role: 'player',
      name,
      onEvent: (payload) => {
        if (payload.event === 'EMOTE') {
          setEmote({ ...payload, key: Date.now() + Math.random() });
        }
        if (payload.event === 'CHAT_MESSAGE') {
          const message = { ...payload, key: Date.now() + Math.random() };
          setChatMessage(message);
          setCrowd(c => ({ ...c, chat: [...c.chat.slice(-199), message] }));
        }
        if (payload.event === 'STATE') {
          const { fans = {}, players, chat = [] } = payload.match;
          setCrowd({ fans, players, chat: chat.map((m, i) => ({ ...m, key: `avant-${i}` })) });
        }
        if (payload.event === 'FAN') {
          const { name: who, avatar, side, online } = payload;
          setCrowd(c => ({ ...c, fans: { ...c.fans, [who]: { avatar, side, online } } }));
        }
        onEventRef.current?.(payload);
      },
    });
    connRef.current = conn;
    return () => { conn.close(); connRef.current = null; };
    // name volontairement figé à la connexion (identité du socket)
  }, [liveId]); // eslint-disable-line react-hooks/exhaustive-deps

  const emit = useCallback((event) => connRef.current?.send(event), []);

  return { emit, emote, chatMessage, crowd };
}
