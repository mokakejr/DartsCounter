import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import CricketMark from '../../../shared/ui/CricketMark.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import ModeArt from '../../../shared/ui/ModeArt.jsx';
import { explain } from '../components/LeagueSheets.jsx';
import { plural } from '../lib/format.js';
import { useAuth } from '../lib/useAuth.jsx';
import { CUP_GAMES, createCup, cupGame, useCup } from '../lib/useCups.js';
import { useLeague } from '../lib/useLeague.jsx';
import { usePlayers } from '../lib/usePlayers.jsx';
import Picks from '../ui/Picks.jsx';
import { fighterImage } from '../ui/fighters.js';
import './NewCup.css';

const MIN = 3, MAX = 16;
const DRAWS = [['random', 'Au hasard'], ['elo', 'Selon l’Elo']];
const LEGS = [[1, '1 manche'], [2, '2 manches']];
const tonight = () => `Tournoi du ${new Date().toLocaleDateString('fr-FR', { weekday: 'long' })}`;
const Choice = ({ label, hint, className = '', children }) => <section className={`newcup__choice ${className}`}><header><h2>{label}</h2>{hint && <span>{hint}</span>}</header>{children}</section>;

/** Les réglages, repris du tournoi `from` pour une revanche. */
function Form({ from }) {
  const navigate = useNavigate();
  const { player, token } = useAuth();
  const { leagues, activeLeague } = useLeague();
  const { of, seat } = usePlayers();
  const [leagueId, setLeagueId] = useState((leagues.find(l => l.id === from?.league_id) ?? activeLeague ?? leagues[0]).id);
  const league = leagues.find(l => l.id === leagueId) ?? leagues[0];
  const before = from && [...new Set(from.matches.flatMap(m => m.players))];
  const [picked, setPicked] = useState(() => league.players.filter(p => (before ? before.includes(p) : p === player.name)));
  const [mode, setMode] = useState(from?.mode ?? 'x301');
  const [variant, setVariant] = useState(from?.variant ?? null);
  const [draw, setDraw] = useState(from?.draw ?? 'elo');
  const [legs, setLegs] = useState(from?.legs ?? 1);
  const [title, setTitle] = useState(tonight);
  const [state, setState] = useState({ busy: false, error: null });

  const [,, art, variants] = cupGame(mode);
  const rule = variants?.some(v => v[0] === variant) ? variant : variants?.[0][0] ?? null;
  const players = [...league.players].sort((a, b) => of(a).label.localeCompare(of(b).label, 'fr'));
  const toggle = p => setPicked(list => (list.includes(p) ? list.filter(n => n !== p) : list.length < MAX ? [...list, p] : list));
  const missing = MIN - picked.length;
  let size = 2;
  while (size < picked.length) size *= 2;
  const byes = missing > 0 ? 0 : size - picked.length;

  const start = async e => {
    e.preventDefault();
    setState({ busy: true, error: null });
    try {
      const cup = await createCup(token, { league_id: league.id, title: title.trim(), mode, variant: rule, legs, draw, players: picked });
      navigate(`/tournoi/${cup.id}`, { replace: true });
    } catch (error) {
      setState({ busy: false, error: error.status === 409 ? 'Un tournoi est déjà en cours dans cette ligue.' : explain(error) });
    }
  };
  return (
    <form className="newcup" onSubmit={start}>
      <h1>{from ? 'La revanche' : 'Nouveau tournoi'}</h1>
      <div className="newcup__who">
        {leagues.length > 1 && <Choice label="La ligue"><Picks label="Ligue" options={leagues.map(l => [l.id, l.name])} value={league.id} onChange={id => { setLeagueId(id); setPicked(leagues.find(l => l.id === id).players.filter(p => p === player.name)); }} /></Choice>}
        <Choice label="Qui joue ?" hint={plural(picked.length, 'joueur')}>
          <div className="newcup__players">
            {players.map(p => (
              <button key={p} type="button" aria-pressed={picked.includes(p)} style={seat(p)} onClick={() => toggle(p)}>
                <img alt="" src={fighterImage(of(p).fighter)} /><b><Fit>{of(p).label}</Fit></b>{picked.includes(p) && <CricketMark marks={3} />}
              </button>
            ))}
          </div>
          {players.length < MIN && <p className="newcup__hint">Il faut au moins trois joueurs dans la ligue. <Link to="/ligues">Inviter des joueurs</Link></p>}
        </Choice>
      </div>
      <div className="newcup__side" data-game={art}>
        <ModeArt game={art} />
        <Choice label="Le jeu" className="newcup__games">
          <Picks label="Le jeu" options={CUP_GAMES.map(([id, name]) => [id, name])} value={mode} onChange={setMode} />
          {variants && <Picks label="La règle" options={variants} value={rule} onChange={setVariant} />}
        </Choice>
        <Choice label="Le tirage"><Picks row label="Le tirage" options={DRAWS} value={draw} onChange={setDraw} />
          <p className="newcup__hint">{draw === 'elo' ? 'Les deux meilleurs ne peuvent se croiser qu’en finale.' : 'Chacun peut tomber sur n’importe qui.'}{byes > 0 && ` ${byes > 1 ? `${byes} joueurs passent` : 'Un joueur passe'} le premier tour sans jouer.`}</p>
        </Choice>
        <Choice label="Un match se gagne en"><Picks row label="Un match se gagne en" options={LEGS} value={legs} onChange={setLegs} /></Choice>
        <Choice label="Son nom"><input value={title} maxLength={40} aria-label="Nom du tournoi" onChange={e => setTitle(e.target.value)} /></Choice>
        {state.error && <p className="fail">{state.error}</p>}
        <button className="go" disabled={state.busy || missing > 0 || !title.trim()}>{missing > 0 ? `Encore ${plural(missing, 'joueur')}` : 'Tirer le tableau'}</button>
      </div>
    </form>
  );
}

export default function NewCup() {
  const [params] = useSearchParams();
  const { leagues } = useLeague();
  const from = params.get('de');
  const { data, error } = useCup(from);
  if (!leagues.length) return <Navigate to="/tournoi" replace />;
  if (from && !data && !error) return <main className="page page--wait" aria-busy="true"><span className="spinner" /></main>;
  return <main className="page"><Form from={data} /></main>;
}
