import { useCallback, useEffect, useState } from 'react';
import { apiGet } from './api/client.js';
import { fetchPlayers } from './api/players.js';
import { censorName } from './censor.js';
import { loadSetup, saveSetup } from './setup.js';

// Deux listes séparées, pour qu'un joueur renommé côté serveur ne laisse pas de
// fantôme : les prénoms ajoutés ici à la main (jamais nettoyés), et la dernière
// réponse du serveur (remplacée en entier, gardée pour le hors-ligne).
const LOCAL_KEY = 'dartsKnownPlayers';
const SERVER_KEY = 'dartsServerPlayers';
const read = key => { try { return JSON.parse(localStorage.getItem(key)) ?? []; } catch { return []; } };
const write = (key, names) => { try { localStorage.setItem(key, JSON.stringify(names)); } catch { /* bonus */ } };

/** La table (qui joue, réglages) et le carnet de joueurs, pour l'accueil et la
 *  préparation. Chaque changement est gardé aussitôt. */
export default function useSetup() {
  const [setup, setSetup] = useState(loadSetup);
  const [local, setLocal] = useState(() => read(LOCAL_KEY));
  const [server, setServer] = useState(() => read(SERVER_KEY));
  const [profiles, setProfiles] = useState({});
  const [games, setGames] = useState({}); // parties jouées, pour mettre les habitués devant

  const update = useCallback(patch => setSetup(s => saveSetup({ ...s, ...patch })), []);

  useEffect(() => {
    fetchPlayers().then(players => {
      const names = players.map(p => p.name);
      setProfiles(Object.fromEntries(players.map(p => [p.name, p])));
      setServer(names);
      write(SERVER_KEY, names);
      // Un joueur supprimé ou renommé quitte la table.
      const known = new Set([...names, ...read(LOCAL_KEY)]);
      setSetup(s => (s.players.every(n => known.has(n)) ? s : saveSetup({ ...s, players: s.players.filter(n => known.has(n)) })));
    }).catch(() => {});
    apiGet('/stats/leaderboard')
      .then(rows => setGames(Object.fromEntries(rows.map(r => [r.name, r.games]))))
      .catch(() => {});
  }, []);

  function add(name) {
    const names = [...new Set([...local, name])];
    setLocal(names);
    write(LOCAL_KEY, names);
  }

  const names = [...new Set([...local, ...server, ...setup.players])]
    .sort((a, b) => (games[b] ?? 0) - (games[a] ?? 0) || a.localeCompare(b, 'fr'));

  return {
    setup, update, names, add,
    label: name => censorName(profiles[name]?.display_name || name),
    avatar: name => profiles[name]?.avatar_url,
  };
}
