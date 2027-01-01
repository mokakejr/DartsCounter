import { apiGet, apiPost } from './api/client.js';

/** Les paris des gradins, une fois la partie enregistrée. Seul le journal du
 *  direct permet de les compter. Un bonus : sans réseau, on s'en passe. */
export async function reportCrowd(gameId, liveId) {
  try {
    const match = await apiGet(`/live/matches/${liveId}`, { include: 'chat' });
    if (!Object.keys(match.fans ?? {}).length) return;
    const { createStory, crowdTable } = await import('./watch/story.js');
    const bets = crowdTable(createStory(match), Object.keys(match.fans))
      .map(({ name, won, lost, jetons }) => ({ name, won, lost, jetons }));
    await apiPost(`/games/${gameId}/crowd`, { live_match_id: liveId, bets });
  } catch { /* la partie, elle, est enregistrée */ }
}
