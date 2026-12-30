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
  const [crowd, setCrowd] = useState({ fans: {}, players: [], news: null });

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
          setChatMessage({ ...payload, key: Date.now() + Math.random() });
        }
        if (payload.event === 'STATE') {
          setCrowd({ fans: payload.match.fans ?? {}, players: payload.match.players, news: null });
        }
        if (payload.event === 'FAN') {
          const { name: who, avatar, side, online } = payload;
          setCrowd(({ fans, players, news }) => {
            // Une nouvelle tête ou un camp choisi, ça s'annonce ; un téléphone
            // qui se réveille, non.
            const isNews = online && (!fans[who] || (side && side !== fans[who].side));
            return {
              players,
              fans: { ...fans, [who]: { avatar, side, online } },
              news: isNews ? { name: who, side, key: Date.now() + Math.random() } : news,
            };
          });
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
