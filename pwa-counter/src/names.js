import { useEffect, useState } from 'react';
import { fetchPlayers } from './api/players.js';
import { censorName } from './censor.js';

// Une partie ne connaît ses joueurs que par leur nom de compte. À l'écran, on
// montre le pseudo choisi sur le profil ; la dernière liste reçue sert hors ligne.
const KEY = 'dartsPseudos';
let pseudos = new Map();
try { pseudos = new Map(JSON.parse(localStorage.getItem(KEY)) ?? []); } catch { /* bonus */ }

export function rememberPseudos(players) {
  pseudos = new Map(players.filter(p => p.display_name).map(p => [p.name, p.display_name]));
  try { localStorage.setItem(KEY, JSON.stringify([...pseudos])); } catch { /* bonus */ }
}

/** Le nom à afficher pour un joueur. */
export const pseudo = name => censorName(pseudos.get(name) ?? name);

/** « Théo et Nina » : une équipe. */
export const teamName = side => side.map(pseudo).join(' et ');

/** Pour les écrans ouverts par un lien, sans passer par l'accueil. */
export function usePseudos() {
  const [, refresh] = useState(0);
  useEffect(() => { fetchPlayers().then(rememberPseudos).then(() => refresh(1)).catch(() => {}); }, []);
}
