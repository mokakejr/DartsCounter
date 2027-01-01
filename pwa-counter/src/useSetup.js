import { useCallback, useEffect, useState } from 'react';
import { fetchPlayers } from './api/players.js';
import { FIGHTERS, fighterImage } from '../../shared/ui/fighters.js';
import { knownRatings, rememberRatings } from './modes/handicap.js';
import { pseudo, rememberPseudos } from './names.js';
import { loadSetup, saveSetup } from './setup.js';

// Deux listes séparées, pour qu'un joueur renommé côté serveur ne laisse pas de
// fantôme : les prénoms ajoutés ici à la main (jamais nettoyés), et la dernière
// réponse du serveur (remplacée en entier, gardée pour le hors-ligne).
const LOCAL_KEY = 'dartsKnownPlayers';
const SERVER_KEY = 'dartsServerPlayers';
const GAMES_KEY = 'dartsGamesPlayed'; // parties jouées par prénom, pour garder l'ordre hors-ligne
const FIGHTERS_KEY = 'darts_fighters';
const read = (key, empty = []) => { try { return JSON.parse(localStorage.getItem(key)) ?? empty; } catch { return empty; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* bonus */ } };
// Du plus ancien au plus récent : le rang d'un joueur, donc son perso, ne bouge pas.
const byAge = (a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id);

// Son perso est choisi sur le site ; un invité, inconnu du serveur, en reçoit un d'office.
const wornBy = (name, fighters, known) => fighters[name] ?? FIGHTERS[Math.max(0, known.indexOf(name)) % FIGHTERS.length];

/** Le même perso, une fois la partie lancée : ce que la dernière visite de l'accueil a gardé. */
export const storedFighter = name => wornBy(name, read(FIGHTERS_KEY, {}), [...new Set([...read(SERVER_KEY), ...read(LOCAL_KEY), ...loadSetup().players])]);

/** La table (qui joue, réglages) et le carnet de joueurs, pour l'accueil et la
 *  préparation. Chaque changement est gardé aussitôt. */
export default function useSetup() {
  const [setup, setSetup] = useState(loadSetup);
  const [local, setLocal] = useState(() => read(LOCAL_KEY));
  const [server, setServer] = useState(() => read(SERVER_KEY));
  const [games, setGames] = useState(() => read(GAMES_KEY, {}));
  const [fighters, setFighters] = useState(() => read(FIGHTERS_KEY, {}));

  const [ratings, setRatings] = useState(knownRatings);

  const update = useCallback(patch => setSetup(s => saveSetup({ ...s, ...patch })), []);

  useEffect(() => {
    fetchPlayers().then(players => {
      const names = [...players].sort(byAge).map(p => p.name);
      rememberPseudos(players);
      setRatings(rememberRatings(players));
      setServer(names);
      const played = Object.fromEntries(players.map(p => [p.name, p.games_total ?? 0]));
      setGames(played);
      write(GAMES_KEY, played);
      const worn = Object.fromEntries(players.map(p => [p.name, p.fighter]));
      setFighters(worn);
      write(FIGHTERS_KEY, worn);
      // Les looks choisis sur le site : vus d'avance, sw.js les garde pour le hors-ligne.
      new Set(Object.values(worn)).forEach(f => { new Image().src = fighterImage(f); });
      write(SERVER_KEY, names);
      // Un joueur supprimé ou renommé quitte la table.
      const known = new Set([...names, ...read(LOCAL_KEY)]);
      setSetup(s => (s.players.every(n => known.has(n)) ? s : saveSetup({ ...s, players: s.players.filter(n => known.has(n)) })));
    }).catch(() => {});
  }, []);

  function add(name) {
    const names = [...new Set([...local, name])];
    setLocal(names);
    write(LOCAL_KEY, names);
  }

  const known = [...new Set([...server, ...local, ...setup.players])];
  // Ceux qui jouent le plus en premier.
  const names = [...known]
    .sort((a, b) => (games[b] ?? 0) - (games[a] ?? 0) || a.localeCompare(b, 'fr'));

  return {
    setup, update, names, add, ratings,
    label: pseudo,
    fighter: name => wornBy(name, fighters, known),
  };
}
