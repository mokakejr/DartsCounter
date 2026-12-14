import { postGameToServer } from './api/games.js';
import { enqueueGame } from './offlineQueue.js';
import { registerBackgroundSync } from './sync.js';
import { clearResume } from './resume.js';

/**
 * Send a finished game to the backend. If the network is down, queue it in
 * IndexedDB instead of losing the result — see offlineQueue.js/sync.js for
 * the retry-on-reconnect side (Background Sync, with a focus/visibility
 * fallback for browsers that don't support it). The backend dispatches the
 * Google Chat/Discord notification itself once the game is actually
 * persisted — including for games that synced later from the offline queue.
 *
 * @param {object} opts
 * @param {string}   opts.mode      – 'Shanghai' | 'Cricket' | 'SuperCricket' | 'FiftyOne' | '301' | '501' | 'Mexicain'
 * @param {string}   opts.variant   – 'Normal' | 'Shanghai Kill' | 'CutThroat' | 'Double Out' | 'Straight Out'
 * @param {string[]} opts.players   – player names in original order
 * @param {number[]} opts.scores    – parallel to players
 * @param {string}   opts.winner    – winning player name, or '' for a tie
 * @param {number}   opts.startedAt – Date.now() captured when the game screen mounted
 * @param {boolean}  [opts.isCasual] – excluded from Elo when true (default false)
 * @param {object}   [opts.extra]    – generic per-mode metadata (e.g. Bob's 27 bust info)
 * @param {string}   [opts.liveId]   – id du match live, pour que le backend poste le
 *                                     résultat en réponse à la carte « ça commence »
 */
// Dernier match joué sur cet appareil — nourrit la "Revanche Rapide" 1-clic
// du PlayHome (Epics 5.1 / 7.4).
export const LAST_GAME_KEY = 'dartsLastGame';

export async function postGame({ mode, variant, players, scores, winner, startedAt, isCasual = false, extra, liveId }) {
  const now = Date.now();
  clearResume(); // partie terminee : plus rien a reprendre apres un reload
  try {
    localStorage.setItem(LAST_GAME_KEY, JSON.stringify({
      mode, variant, players, isCasual, playedAt: now,
    }));
  } catch { /* stockage plein/désactivé : la revanche est un bonus */ }
  const duration = Math.round((now - startedAt) / 1000);
  const payload = {
    date: new Date(startedAt).toISOString(),
    mode,
    variant,
    players,
    scores,
    winner: winner || null,
    duration,
    is_casual: isCasual,
    ...(extra ? { extra } : {}),
    ...(liveId ? { live_match_id: liveId } : {}),
  };

  try {
    await postGameToServer(payload);
  } catch {
    await enqueueGame(payload);
    await registerBackgroundSync();
  }
}
