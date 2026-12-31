import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { connectLive } from '../live.js';
import { applyEvent, createStory, hitFromMarks } from './story.js';

export const HYPE_GOAL = 8; // emotes en 10 s pour lancer la ola (comme le serveur)
const HYPE_WINDOW_MS = 10000;
const EMOTE_COOLDOWN_MS = 850; // un peu plus que le serveur, qui jette le surplus
export const CHAT_COOLDOWN_MS = 3000;
const BUBBLE_MS = 5000;
const FLASH_MS = 900;
// L'impact d'abord, les chiffres ensuite : l'attente crée l'anticipation.
const SCORE_DELAY_MS = 300;

let nextKey = 0;
const uid = () => ++nextKey;

function storyReducer(story, action) {
  if (action.match) return createStory(action.match);
  return story && applyEvent(story, action.event);
}

// score_hit {multiplier, zone} -> marqueur SvgBoard {value, ring}
function dartFrom({ multiplier = 0, zone = 0 } = {}) {
  if (multiplier === 0) return { value: 0, ring: 'MISS' };
  if (zone === 25) return { value: 25, ring: multiplier >= 2 ? 'DBULL' : 'BULL' };
  return { value: zone, ring: multiplier === 3 ? 'T' : multiplier === 2 ? 'D' : 'S' };
}

// Au Cricket on connaît le numéro touché, pas l'anneau : toute la zone
// s'allume. DOUBLE et TRIPLE allument leur couronne entière.
function zoneFrom(label) {
  if (label === 'DOUBLE') return { target: null, ring: 'D' };
  if (label === 'TRIPLE') return { target: null, ring: 'T' };
  const target = label === 'BULL' ? 25 : parseInt(label, 10);
  return Number.isFinite(target) ? { target, ring: null } : null;
}

/** Un match vu des gradins : son histoire, la foule, et de quoi y participer. */
export default function useStands(matchId, me, avatar) {
  const [story, dispatch] = useReducer(storyReducer, null);
  const [meta, setMeta] = useState(null); // { options, started }
  const [fans, setFans] = useState({});
  const [chat, setChat] = useState([]);
  const [throws, setThrows] = useState([]);
  const [gauge, setGauge] = useState(0);
  const [ola, setOla] = useState(null);
  const [flash, setFlash] = useState(null); // { target, ring, key }
  const [darts, setDarts] = useState([]);
  const [status, setStatus] = useState('connecting'); // live | gone | lost
  const [attempt, setAttempt] = useState(0);
  const conn = useRef(null);
  const lastEmote = useRef(0);

  useEffect(() => {
    if (!me) return undefined;
    const timers = new Set();
    const later = (fn, ms) => {
      const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
      timers.add(id);
    };
    let detail = null;
    // Rien ne double un score en attente. Une file, et non une minuterie par
    // événement : le navigateur peut exécuter dans le désordre des minuteries
    // posées dans la même milliseconde.
    let waiting = []; // [{ event, at }]
    let scoresAt = 0;

    function tell(event, delay = 0) {
      scoresAt = Math.max(scoresAt, Date.now() + delay);
      waiting.push({ event, at: scoresAt });
      drain();
    }
    function drain() {
      while (waiting.length && waiting[0].at <= Date.now()) dispatch({ event: waiting.shift().event });
      if (waiting.length) later(drain, waiting[0].at - Date.now());
    }
    function light(zone) {
      const key = uid();
      setFlash({ ...zone, key });
      later(() => setFlash(f => (f?.key === key ? null : f)), FLASH_MS);
    }

    const onEvent = e => {
      switch (e.event) {
        case 'STATE':
          detail = e.match.detail;
          waiting = []; // déjà dans le journal du match
          dispatch({ match: e.match });
          setMeta({ options: e.match.options, started: e.match.started, next: e.match.next, passed: !!e.match.next });
          setFans(e.match.fans ?? {});
          setChat((e.match.chat ?? []).map(m => ({ ...m, key: uid(), fresh: false })));
          setStatus('live');
          if (avatar) conn.current?.send({ event: 'FAN', avatar });
          break;
        case 'NEXT':
          setMeta(m => m && { ...m, next: e.match_id, passed: !m.started });
          break;
        case 'MATCH_STARTED':
          setMeta(m => m && { ...m, started: true });
          break;
        case 'DART_THROWN': {
          const dart = dartFrom(e.score_hit);
          setDarts(list => [...list.slice(-2), { ...dart, key: uid() }]);
          if (dart.ring !== 'MISS') light({ target: dart.value, ring: null });
          tell(e);
          break;
        }
        case 'SCORE_UPDATED': {
          let zone = null;
          if (e.detail?.kind === 'cricket') {
            const hit = e.hit ?? hitFromMarks(detail, e.detail);
            zone = hit && detail ? zoneFrom(hit.label) : null;
            detail = e.detail;
          }
          if (zone) light(zone);
          tell(e, zone ? SCORE_DELAY_MS : 0);
          break;
        }
        case 'TURN_CHANGED':
          setDarts([]);
          tell(e);
          break;
        case 'MATCH_FINISHED':
        case 'MOMENT':
        case 'BET':
        case 'SIDE':
          tell(e);
          if (e.event === 'SIDE') setFans(f => ({ ...f, [e.sender_id]: { ...f[e.sender_id], side: e.side } }));
          break;
        case 'FAN': {
          const { name, avatar: face, side, online, messages, throws: thrown } = e;
          setFans(f => ({ ...f, [name]: { avatar: face, side, online, messages, throws: thrown } }));
          break;
        }
        case 'CHAT_MESSAGE': {
          const key = uid();
          setChat(list => [...list.slice(-199), { ...e, key, fresh: true }]);
          setFans(f => (f[e.sender_id] && !e.from_player ? { ...f, [e.sender_id]: { ...f[e.sender_id], messages: f[e.sender_id].messages + 1 } } : f));
          later(() => setChat(list => list.map(m => (m.key === key ? { ...m, fresh: false } : m))), BUBBLE_MS);
          break;
        }
        case 'EMOTE': {
          setThrows(list => [...list.slice(-15), { key: uid(), emote: e.emote, from: e.sender_id }]);
          setFans(f => (f[e.sender_id] ? { ...f, [e.sender_id]: { ...f[e.sender_id], throws: f[e.sender_id].throws + 1 } } : f));
          setGauge(n => n + 1);
          later(() => setGauge(n => Math.max(0, n - 1)), HYPE_WINDOW_MS);
          break;
        }
        case 'CROWD_HYPE':
          setOla(uid());
          break;
        default:
      }
    };

    conn.current = connectLive(matchId, {
      role: 'spectator',
      names: () => [me],
      onEvent,
      onClose: code => setStatus(code === 4404 ? 'gone' : 'lost'),
    });
    return () => {
      timers.forEach(clearTimeout);
      conn.current?.close();
      conn.current = null;
      setGauge(0);
    };
  }, [matchId, me, avatar, attempt]);

  const send = useCallback(event => conn.current?.send(event), []);
  const throwEmote = useCallback(emote => {
    const now = Date.now();
    if (now - lastEmote.current < EMOTE_COOLDOWN_MS) return;
    lastEmote.current = now;
    send({ event: 'EMOTE', emote });
  }, [send]);
  const landed = useCallback(key => setThrows(list => list.filter(t => t.key !== key)), []);
  const retry = useCallback(() => { setStatus('connecting'); setAttempt(n => n + 1); }, []);

  return { story, meta, fans, chat, throws, landed, gauge, ola, flash, darts, status, send, throwEmote, retry };
}
