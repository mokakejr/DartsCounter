import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Face from '../components/Face.jsx';
import ModeArt from '../../../shared/ui/ModeArt.jsx';
import PlayerPicker from '../components/PlayerPicker.jsx';
import { gameOf, gamesFor } from '../modes/catalog.js';
import { MODE_LABEL } from '../modes/registry.js';
import morph from '../morph.js';
import { lastGame, replayTarget } from '../replay.js';
import { loadAnyResume } from '../resume.js';
import { rememberGame } from '../setup.js';
import useFollow from '../useFollow.js';
import useSetup from '../useSetup.js';
import './PlayHome.css';

const DASHBOARD_URL = import.meta.env.VITE_DASHBOARD_URL || 'http://localhost:5174';
const MAX_NAMES = 4; // au-delà, les pastilles suffisent

/** Relancer sans rien choisir : la partie interrompue, sinon la revanche. */
function quickStart() {
  const paused = loadAnyResume();
  if (paused) return { title: 'Reprendre', route: paused.route, state: paused.data.nav };
  const replay = replayTarget(lastGame());
  return replay && { title: 'Revanche', route: replay.route, state: replay.state };
}

export default function PlayHome() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { setup, update, names, add, label, fighter } = useSetup();
  const [picking, setPicking] = useState(false);
  const [hero, setHero] = useState(state?.from); // la brique qui se transforme en en-tête
  const [quick] = useState(quickStart);
  const again = state?.again; // à distance, entre deux parties : tout le monde suivra dans la prochaine
  useFollow(again);
  const { players } = setup;
  const games = gamesFor(players.length);

  function open(game) {
    setHero(game.id);
    morph(() => navigate('/setup', { state: { mode: game.id, again } }));
  }
  function relaunch() {
    rememberGame(quick.state);
    navigate(quick.route, { state: quick.state });
  }

  return (
    <main className="home" data-game="home">
      <header className="home__top">
        <h1>Jouer</h1>
        <a href={DASHBOARD_URL}>Classement</a>
      </header>

      <button className="home__team" onClick={() => setPicking(true)}>
        {players.length > 0 && (
          <span className="home__faces">
            {players.map((p, i) => <Face key={p} fighter={fighter(p)} seat={i} />)}
          </span>
        )}
        <span className="home__names">
          {players.length === 0 ? 'Qui joue ?' : players.length > MAX_NAMES ? `${players.length} joueurs` : players.map(label).join(', ')}
        </span>
        <span className="home__edit">{players.length ? 'Changer' : 'Choisir'}</span>
      </button>

      {again && (
        <div className="home__room" role="status">
          <p><b>La table reste ouverte</b>Choisis le prochain jeu, tout le monde suit sans nouveau lien.</p>
          <button onClick={() => navigate('/', { replace: true })}>Quitter</button>
        </div>
      )}
      {quick && !again && (
        <button className="home__quick" data-game={gameOf(quick.state.mode).id} onClick={relaunch}>
          <ModeArt game={gameOf(quick.state.mode).id} />
          <span>
            <b>{quick.title}</b>
            {MODE_LABEL[quick.state.mode]}, {quick.state.players.map(label).join(', ')}
          </span>
        </button>
      )}

      <div className={`home__grid${games.length > 8 ? ' home__grid--ten' : ''}`}>
        {games.map(g => (
          <button
            key={g.id}
            className="brick"
            data-game={g.id}
            style={g.id === hero ? { viewTransitionName: 'game' } : undefined}
            onClick={() => open(g)}
          >
            <ModeArt game={g.id} />
            <span className="brick__text"><b>{g.label}</b>{g.pitch}</span>
          </button>
        ))}
      </div>

      {picking && (
        <PlayerPicker
          players={players}
          names={names}
          label={label}
          fighter={fighter}
          onChange={list => update({ players: list })}
          onAdd={add}
          onClose={() => setPicking(false)}
        />
      )}
    </main>
  );
}
