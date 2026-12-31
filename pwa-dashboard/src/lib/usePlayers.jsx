import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { parseFighter } from '../../../shared/ui/fighters.js';
import { fetchPlayers } from '../api/players.js';
import { censorName } from './censor.js';
import { useReturn } from './fresh.js';

const PlayersContext = createContext(null);

const COLOR = {
  knight: '--mx-pink', ranger: '--mx-orange', engineer: '--ck-5', barbarian: '--mx-violet', mage: '--ice',
  'skeleton-mage': '--ck-1', rogue: '--neon', 'skeleton-minion': '--ck-3', 'rogue-hooded': '--ck-9',
  'skeleton-rogue': '--mx-pink', 'skeleton-warrior': '--mx-violet', druid: '--ck-1', bull: '--neon',
  chat: '--ck-9',
};
const channel = v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
/** Trop sombre pour écrire avec : on garde la couleur du perso. */
const readable = hex => {
  const [r, g, b] = [1, 3, 5].map(i => channel(parseInt(hex.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.16;
};
const OLD_DEFAULT = '#e61e2a'; // l'ancien site l'enregistrait sans qu'on l'ait choisie
/** La couleur que le joueur a choisie, ou null. */
export const chosen = hex => (hex && hex.toLowerCase() !== OLD_DEFAULT && readable(hex) ? hex : null);
export const fighterColor = fighter => `var(${COLOR[parseFighter(fighter).id] ?? '--accent'})`;
const colorOf = p => chosen(p.accent_color) ?? fighterColor(p.fighter);

/** Les joueurs par nom : pseudo affiché (censuré), perso et couleur. Le nom reste la clé partout. */
export function PlayersProvider({ children }) {
  const [rows, setRows] = useState([]);
  const refresh = useCallback(() => fetchPlayers().then(setRows).catch(() => {}), []);
  useEffect(() => { refresh(); }, [refresh]);
  useReturn(refresh);
  const value = useMemo(() => {
    const byName = new Map(rows.map(p => [p.name, {
      ...p, label: censorName(p.display_name || p.name), color: colorOf(p),
    }]));
    const of = name => byName.get(name) ?? { name, label: censorName(name), fighter: 'engineer', color: 'var(--accent)' };
    return { of, refresh, ready: rows.length > 0, seat: name => ({ '--seat': of(name).color }) };
  }, [rows, refresh]);
  return <PlayersContext.Provider value={value}>{children}</PlayersContext.Provider>;
}

export const usePlayers = () => useContext(PlayersContext);
export const playerPath = name => `/joueur/${encodeURIComponent(name)}`;
