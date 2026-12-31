// Dernier match joué sur cet appareil, écrit par postGame().
export const LAST_GAME_KEY = 'dartsLastGame';

// Revanche 1-clic (Epics 5.1 / 7.4): reconstruit l'état de navigation d'un
// écran de jeu depuis le dernier match stocké en local — bypass complet de
// /modes et /setup.
const SHANGHAI_VARIANT = {
  Shanghai: 'classic',
  ShanghaiBull: 'bull',
  ShanghaiRandom: 'random',
  ShanghaiCrazy: 'crazy',
};

export function lastGame(maxAgeHours = 24) {
  try {
    const raw = localStorage.getItem(LAST_GAME_KEY);
    if (!raw) return null;
    const g = JSON.parse(raw);
    if (Date.now() - g.playedAt > maxAgeHours * 3600 * 1000) return null;
    return g;
  } catch {
    return null;
  }
}

export function replayTarget(g) {
  if (!g || !Array.isArray(g.players) || g.players.length < 2) return null;
  const base = { players: g.players, isCasual: !!g.isCasual };
  if (g.mode in SHANGHAI_VARIANT) {
    return {
      route: '/shanghai',
      label: 'Shanghai',
      state: { ...base, mode: 'shanghai', variant: SHANGHAI_VARIANT[g.mode] },
    };
  }
  if (g.mode === 'Cricket' || g.mode === 'SuperCricket') {
    return {
      route: g.mode === 'Cricket' ? '/cricket' : '/super-cricket',
      label: g.mode === 'Cricket' ? 'Cricket' : 'Super Cricket',
      state: {
        ...base,
        mode: g.mode === 'Cricket' ? 'cricket' : 'superCricket',
        variant: g.variant === 'CutThroat' ? 'cutthroat' : 'normal',
      },
    };
  }
  if (g.mode === 'FiftyOne') {
    return { route: '/51', label: '51', state: { ...base, mode: 'fiftyOne' } };
  }
  if (g.mode === 'Mexicain') {
    return { route: '/mexicain', label: 'Mexicain', state: { ...base, mode: 'mexicain' } };
  }
  if (g.mode === '301' || g.mode === '501') {
    return {
      route: `/${g.mode}`,
      label: g.mode,
      state: { ...base, mode: `x${g.mode}`, variant: g.variant === 'Straight Out' ? 'single' : 'double' },
    };
  }
  return null; // solo / party modes: pas de revanche express
}
