import { useEffect, useState } from 'react';
import { ping } from '../api/players.js';

// « Qui joue ? » : un appel toutes les 15 minutes par compte, de 9 h à 18 h 30. Le serveur fait foi ;
// ici on retient l'heure du dernier pour afficher l'attente.
const COOLDOWN = 15 * 60 * 1000;
const KEY = 'dartsCalloutLastSent';
const left = () => Math.max(0, COOLDOWN - (Date.now() - Number(localStorage.getItem(KEY) || 0)));

export function usePing(token) {
  const [wait, setWait] = useState(left);
  const [state, setState] = useState('idle'); // idle | sending | sent | failed
  useEffect(() => {
    if (!wait) return undefined;
    const t = setInterval(() => setWait(left()), 1000);
    return () => clearInterval(t);
  }, [wait > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  function hold(ms) {
    localStorage.setItem(KEY, String(Date.now() - (COOLDOWN - ms)));
    setWait(ms);
  }
  async function send() {
    setState('sending');
    try {
      await ping(token);
      hold(COOLDOWN);
      setState('sent');
    } catch (e) {
      if (e.detail?.closed) setState('idle');
      else if (e.status === 429) { hold((e.detail?.retry_after_seconds ?? 0) * 1000); setState('idle'); } else setState('failed');
    }
  }
  return { wait, state, send };
}
