import { createLiveMatch } from './live.js';
import { knownRatings, startsFor } from './modes/handicap.js';
import { assignNumbers } from './modes/killer.js';
import { drawTargets } from './modes/mexicain.js';
import { MODE_LABEL } from './modes/registry.js';
import { TARGET_GENERATOR } from './modes/shanghaiVariants.js';

export const MAX_REMOTE = 8; // la limite d'une partie en direct

const MINE_KEY = 'dartsMine'; // qui joue d'habitude à distance sur cet appareil
export const lastMine = () => { try { return JSON.parse(localStorage.getItem(MINE_KEY)) ?? []; } catch { return []; } };
export const keepMine = names => { try { localStorage.setItem(MINE_KEY, JSON.stringify(names)); } catch { /* bonus */ } };

/**
 * Ouvre une partie à distance ; null sans réseau. Tout ce que les autres
 * téléphones doivent connaître passe par le serveur : le mode, ses réglages, et
 * l'aléatoire tiré UNE fois ici pour que tous jouent la même partie.
 * `follows` : la partie d'avant. Tout le monde suit, et son lien mène à celle-ci.
 */
export function openRemote({ mode, variant, lives, isCasual, players, follows }) {
  const options = { mode, variant, isCasual, lives };
  if (mode === 'shanghai') options.targets = TARGET_GENERATOR[variant]();
  if (mode === 'killer') options.numbers = assignNumbers(players.length);
  if (mode === 'handicap') options.starts = startsFor(players, knownRatings(), variant);
  if (mode === 'mexicain') options.targets = drawTargets();
  return createLiveMatch({ mode: MODE_LABEL[mode], variant, players, remote: true, options, follows, timeoutMs: 8000 });
}
