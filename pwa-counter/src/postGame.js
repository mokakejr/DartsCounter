import { postGameToServer } from './api/games.js';
import { reportCrowd } from './crowdReport.js';
import { enqueueGame } from './offlineQueue.js';
import { registerBackgroundSync } from './sync.js';
import { clearResume } from './resume.js';
import { LAST_GAME_KEY } from './replay.js';

/** La partie est partie au serveur (`sent`), ou attend le réseau : { id, winner, sent, capsules },
 *  ces dernières étant les gains de chacun (backend/app/services/capsules.py). */
export const GAME_SAVED = 'darts-game-saved';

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
 * @param {string}   [opts.id]       – à distance ou en tournoi, l'id connu d'avance : la partie
 *                                     n'est enregistrée qu'une fois
 */
export async function postGame({ mode, variant, players, scores, winner, startedAt, isCasual = false, extra, liveId, id }) {
  const now = Date.now();
  clearResume(); // partie terminee : plus rien a reprendre apres un reload
  try {
    localStorage.setItem(LAST_GAME_KEY, JSON.stringify({
      mode, variant, players, isCasual, playedAt: now, teams: !!extra?.teams,
    }));
  } catch { /* stockage plein/désactivé : la revanche est un bonus */ }
  const duration = Math.round((now - startedAt) / 1000);
  const payload = {
    ...(id ? { id } : {}),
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

  let sent = true, capsules;
  try {
    const game = await postGameToServer(payload);
    capsules = game.capsules;
    if (liveId) reportCrowd(game.id, liveId); // en arrière-plan
  } catch {
    sent = false;
    await enqueueGame(payload);
    await registerBackgroundSync();
  }
  window.dispatchEvent(new CustomEvent(GAME_SAVED, { detail: { id, winner: winner || null, sent, capsules } }));
}
