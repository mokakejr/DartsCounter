// Client live (Epic 11): création de match éphémère + room WebSocket.
// TOUT est best-effort — hors-ligne ou backend sans /live, le jeu local
// fonctionne exactement comme avant (aucune erreur ne remonte à l'UI).

import { apiPost } from './api/client.js';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const WS_URL = API_URL.replace(/^http/, 'ws');

export async function createLiveMatch({ mode, players, variant = null, remote = false, options = null, follows = null, timeoutMs = 1500 }) {
  try {
    // Le lancement d'une partie locale ne doit jamais attendre le réseau :
    // au-delà du timeout on joue sans diffusion (les retries d'apiPost
    // pourraient sinon bloquer plusieurs secondes).
    return await Promise.race([
      apiPost('/live/matches', { mode, players, variant, remote, options, follows }),
      new Promise(resolve => setTimeout(() => resolve(null), timeoutMs)),
    ]);
  } catch {
    return null;
  }
}

const HEARTBEAT_MS = 8000;
const PROBE_MS = 3000; // sans réponse d'ici là, la connexion est morte

/**
 * Room WebSocket avec reconnexion simple et file d'émission.
 * onEvent(payload) reçoit tous les événements entrants. `names()` : les joueurs
 * de ce téléphone (ou le nom du spectateur), relus à chaque connexion.
 * `keep` : partie à distance, on revient toujours — et dès que l'écran se rallume,
 * parce qu'un téléphone en veille perd sa connexion sans s'en rendre compte.
 */
export function connectLive(matchId, { role, names, keep = false, onEvent, onClose, onStatus }) {
  let socket = null;
  let closed = false;
  let retries = 0;
  let retry = null;
  let probe = null;
  const queue = [];

  function open() {
    clearTimeout(retry);
    if (closed) return;
    const query = new URLSearchParams([['role', role], ['v', '2'], ...names().map(n => ['name', n])]);
    socket?.close();
    let ws;
    try { ws = new WebSocket(`${WS_URL}/ws/live/${matchId}?${query}`); } catch { return; }
    socket = ws;
    ws.onopen = () => {
      retries = 0;
      onStatus?.(true);
      while (queue.length) ws.send(JSON.stringify(queue.shift()));
    };
    ws.onmessage = (e) => {
      clearTimeout(probe);
      onStatus?.(true);
      try { onEvent?.(JSON.parse(e.data)); } catch { /* frame illisible */ }
    };
    ws.onclose = (e) => {
      if (ws !== socket) return; // déjà remplacée
      socket = null;
      // 4404 = room inexistante/expirée : inutile d'insister.
      if (e?.code === 4404) {
        closed = true;
        onClose?.(4404);
        return;
      }
      onStatus?.(false);
      if (!closed && (keep || retries < 5)) {
        retries += 1;
        retry = setTimeout(open, Math.min(1000 * retries, 5000));
      } else if (!closed) {
        onClose?.(e?.code ?? 0);
      }
    };
    ws.onerror = () => {};
  }

  function wake() {
    if (closed || document.visibilityState === 'hidden') return;
    if (socket?.readyState !== WebSocket.OPEN) { retries = 0; open(); return; }
    socket.send(JSON.stringify({ event: 'PING' }));
    clearTimeout(probe);
    probe = setTimeout(() => { onStatus?.(false); open(); }, PROBE_MS);
  }

  // Un réseau qui lâche ne ferme pas la connexion : sans question posée de temps
  // en temps, on attendrait un tour qui n'arrivera jamais.
  const heartbeat = keep && setInterval(() => { if (socket?.readyState === WebSocket.OPEN) wake(); }, HEARTBEAT_MS);
  const lost = () => onStatus?.(false);

  open();
  if (keep) {
    window.addEventListener('offline', lost);
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
  }

  return {
    send(event) {
      if (closed) return;
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(event));
      // Une TABLE n'attend pas : au retour du réseau, useTable renvoie la dernière.
      else if (event.event !== 'TABLE' && queue.length < 50) queue.push(event);
    },
    close() {
      closed = true;
      clearTimeout(retry);
      clearTimeout(probe);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
      window.removeEventListener('offline', lost);
      clearInterval(heartbeat);
      socket?.close();
    },
  };
}
