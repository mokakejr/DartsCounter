import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Face from '../components/Face.jsx';
import ChallengeArt from '../../../shared/ui/ChallengeArt.jsx';
import ModeArt from '../../../shared/ui/ModeArt.jsx';
import { challengeOf } from '../../../shared/ui/challenges.js';
import PlayerPicker from '../components/PlayerPicker.jsx';
import WaitingGame from '../components/WaitingGame.jsx';
import { fetchOpenChallenges } from '../challenges.js';
import { gameOf, gamesFor } from '../modes/catalog.js';
import { MODE_LABEL } from '../modes/registry.js';
import morph from '../morph.js';
import { lastMine } from '../remoteTable.js';
import { lastGame, replayTarget } from '../replay.js';
import { loadAnyResume } from '../resume.js';
import { rememberGame } from '../setup.js';
import useFollow from '../useFollow.js';
import useSetup from '../useSetup.js';
import useWaiting from '../useWaiting.js';
import './PlayHome.css';

const DASHBOARD_URL = import.meta.env.VITE_DASHBOARD_URL || 'http://localhost:5174';
const MAX_NAMES = 4; // au-delà, les pastilles suffisent

const SHOWN = 2; // challenges ouverts, ou parties en attente, à l'accueil
const seatsLeft = (challenge, name) => challenge.entries.find(e => e.name === name)?.tickets_left ?? challenge.max_tickets;

/** Une bande qui lance tout de suite : la partie à reprendre, la revanche, un challenge ouvert. */
function Quick({ title, mode, challenge, children, onClick }) {
  return (
    <button className="home__quick" data-game={challenge ? challengeOf(challenge.mode).game : gameOf(mode).id} onClick={onClick}>
      {challenge ? <ChallengeArt mode={challenge.mode} /> : <ModeArt game={gameOf(mode).id} />}
      <span><b>{title}</b>{children}</span>
    </button>
  );
}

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
  const [regulars] = useState(() => [...lastMine(), ...(lastGame(Infinity)?.players ?? [])]);
  const waiting = useWaiting([...new Set([...players, ...regulars])]).slice(0, SHOWN);
  const [open, setOpen] = useState([]); // les challenges que quelqu'un à la table peut encore jouer
  const table = players.join('|');
  useEffect(() => {
    let here = true;
    fetchOpenChallenges(players).then(list => here && setOpen(list)).catch(() => {});
    return () => { here = false; };
  }, [table]); // eslint-disable-line react-hooks/exhaustive-deps
  const challenges = again || waiting.length ? [] : open
    .filter(c => c.id !== quick?.state.challenge?.id) // déjà là, dans « Reprendre »
    .map(c => ({ c, can: players.filter(p => seatsLeft(c, p) > 0) })).filter(({ can }) => can.length > 0).slice(0, quick ? 1 : SHOWN);
  const games = gamesFor(players.length);

  function prepare(game) {
    setHero(game.id);
    morph(() => navigate('/setup', { state: { mode: game.id, again } }));
  }
  function relaunch() {
    if (!quick.state.challenge) rememberGame(quick.state);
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

      {waiting.length > 0 && (
        <section className="home__waiting" aria-label="Parties en attente" aria-live="polite">
          {waiting.map(m => (
            <WaitingGame
              key={m.id}
              match={m}
              label={label}
              fighter={fighter}
              onJoin={() => navigate(`/lobby/${m.id}`, { state: again?.follows === m.id ? { mine: again.mine } : null })}
            />
          ))}
        </section>
      )}
      {again && (
        <div className="home__room" role="status">
          <p><b>La table reste ouverte</b>Choisis le prochain jeu, tout le monde suit sans nouveau lien.</p>
          <button onClick={() => navigate('/', { replace: true })}>Quitter</button>
        </div>
      )}
      {quick && !again && (
        <Quick title={quick.title} mode={quick.state.mode} challenge={quick.state.challenge} onClick={relaunch}>
          {quick.state.challenge?.title ?? MODE_LABEL[quick.state.mode]}, {quick.state.players.map(label).join(', ')}
        </Quick>
      )}
      {challenges.length > 0 && (
        <section className="home__challenges" aria-label="Challenges ouverts">
          {challenges.map(({ c, can }) => (
            <Quick key={c.id} title={c.title} challenge={c} onClick={() => navigate(`/essai/${c.id}${can.length === 1 ? `?name=${encodeURIComponent(can[0])}` : ''}`)}>
              Challenge, {can.length === 1 ? `${seatsLeft(c, can[0])} essai${seatsLeft(c, can[0]) > 1 ? 's' : ''} pour ${label(can[0])}` : 'à jouer seul, chacun son tour'}
            </Quick>
          ))}
        </section>
      )}

      <div className={`home__grid${games.length > 10 ? ' home__grid--many' : ''}`}>
        {games.map(g => (
          <button
            key={g.id}
            className="brick"
            data-game={g.id}
            style={g.id === hero ? { viewTransitionName: 'game' } : undefined}
            onClick={() => prepare(g)}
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
