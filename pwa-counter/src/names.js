import { useEffect, useState } from 'react';
import { fetchPlayers } from './api/players.js';
import { censorName } from './censor.js';

// Une partie ne connaît ses joueurs que par leur nom de compte. À l'écran, on
// montre le pseudo choisi sur le profil ; la dernière liste reçue sert hors ligne.
const KEY = 'dartsPseudos';
let pseudos = new Map();
try { pseudos = new Map(JSON.parse(localStorage.getItem(KEY)) ?? []); } catch { /* bonus */ }

// Ce que chacun a gagné avec ses niveaux et choisi de montrer : [décor, effet, couleur].
const WORN_KEY = 'dartsRecompenses';
let worn = new Map();
try { worn = new Map(JSON.parse(localStorage.getItem(WORN_KEY)) ?? []); } catch { /* bonus */ }

export function rememberPseudos(players) {
  worn = new Map(players.filter(p => p.decor || p.victory).map(p => [p.name, [p.decor, p.victory, p.accent_color]]));
  try { localStorage.setItem(WORN_KEY, JSON.stringify([...worn])); } catch { /* bonus */ }
  pseudos = new Map(players.filter(p => p.display_name).map(p => [p.name, p.display_name]));
  try { localStorage.setItem(KEY, JSON.stringify([...pseudos])); } catch { /* bonus */ }
}

/** Le nom à afficher pour un joueur. */
export const pseudo = name => censorName(pseudos.get(name) ?? name);

export const decorOf = name => worn.get(name)?.[0] ?? null;
/** L'effet d'un gagnant et sa couleur ; pour une équipe, celui du premier qui en a un. */
export function winEffectOf(winner) {
  const names = worn.has(winner) ? [winner] : [...worn.keys()].filter(n => winner?.split(' et ').includes(pseudo(n)));
  const [, effect, color] = names.map(n => worn.get(n)).find(w => w[1]) ?? [];
  return effect ? { effect, color } : null;
}

/** « Théo et Nina » : une équipe. */
export const teamName = side => side.map(pseudo).join(' et ');

/** Pour les écrans ouverts par un lien, sans passer par l'accueil. */
export function usePseudos() {
  const [, refresh] = useState(0);
  useEffect(() => { fetchPlayers().then(rememberPseudos).then(() => refresh(1)).catch(() => {}); }, []);
}
