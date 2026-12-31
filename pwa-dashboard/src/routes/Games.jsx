import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchGames } from '../api/games.js';
import { plural } from '../lib/format.js';
import { artOf, modeLabel } from '../lib/modes.js';
import { useApi } from '../lib/useApi.js';
import { useLeague } from '../lib/useLeague.jsx';
import { usePlayers } from '../lib/usePlayers.jsx';
import { GameBrick, Note } from '../ui/bricks.jsx';
import './League.css';
import './Games.css';

const PAGE = 24;
const monthOf = g => g.date.slice(0, 7);
const monthName = key => new Date(`${key}-15`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

/** Toutes les parties de la ligue, ou d'un joueur (?joueur=), par jeu et par mois. */
export default function Games() {
  const [params] = useSearchParams();
  const name = params.get('joueur');
  const { scope, activeLeague, leagues } = useLeague();
  const { of } = usePlayers();
  const { data, error, reload } = useApi('games', fetchGames);
  const [mode, setMode] = useState('');
  const [month, setMonth] = useState('');
  const [shown, setShown] = useState(PAGE);

  const mine = useMemo(() => {
    // Même règle que le serveur : que des membres de la ligue, partis compris.
    const known = scope.length ? new Set((activeLeague ? [activeLeague] : leagues).flatMap(l => l.members.map(m => m.name))) : null;
    return data?.filter(g => (name ? g.players.includes(name) : !known || g.players.every(p => known.has(p))));
  }, [data, name, scope.join()]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!mine) {
    return error
      ? <main className="page"><Note onRetry={reload}>Impossible de charger les parties.</Note></main>
      : <main className="page page--wait" aria-busy="true"><span className="spinner" /></main>;
  }
  const modes = [...new Set(mine.map(g => g.mode))], months = [...new Set(mine.map(monthOf))];
  const list = mine.filter(g => (!mode || g.mode === mode) && (!month || monthOf(g) === month));
  const pick = setter => value => { setter(value); setShown(PAGE); };
  return (
    <main className="page games">
      <h1>{name ? of(name).label : plural(mine.length, 'partie')}</h1>
      {name && <p>{plural(mine.length, 'partie')}</p>}
      <div className="modes" role="group" aria-label="Filtrer les parties">
        <select value={month} aria-label="Mois" onChange={e => pick(setMonth)(e.target.value)}><option value="">Tous les mois</option>{months.map(m => <option key={m} value={m}>{monthName(m)}</option>)}</select>
        <button type="button" className={mode ? '' : 'is-on'} aria-pressed={!mode} onClick={() => pick(setMode)('')}>Tous les jeux</button>
        {modes.map(m => <button key={m} type="button" data-game={artOf(m)} className={mode === m ? 'is-on' : ''} aria-pressed={mode === m} onClick={() => pick(setMode)(m)}>{modeLabel(m)}</button>)}
      </div>
      <div className="tiles">{list.slice(0, shown).map(g => <GameBrick key={g.id} game={g} />)}</div>
      {list.length === 0 && <Note>Aucune partie ici.</Note>}
      {list.length > shown && <button type="button" className="go" onClick={() => setShown(n => n + PAGE)}>Voir la suite</button>}
    </main>
  );
}
