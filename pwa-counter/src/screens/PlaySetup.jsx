import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Face from '../components/Face.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import ModeArt from '../../../shared/ui/ModeArt.jsx';
import Pick from '../components/Pick.jsx';
import GhostPick from '../components/GhostPick.jsx';
import TeamPick from '../components/TeamPick.jsx';
import PlayerPicker from '../components/PlayerPicker.jsx';
import { createLiveMatch } from '../live.js';
import { gameOf } from '../modes/catalog.js';
import { startsFor } from '../modes/handicap.js';
import { MODE_LABEL, MODE_ROUTE } from '../modes/registry.js';
import { balanced, swapped } from '../modes/teams.js';
import { OUT_LABEL } from '../modes/x01.js';
import { shuffle } from '../modes/shanghaiVariants.js';
import morph from '../morph.js';
import { MAX_REMOTE, openRemote } from '../remoteTable.js';
import { settingsOf } from '../setup.js';
import useFollow from '../useFollow.js';
import useSetup from '../useSetup.js';
import './PlaySetup.css';

const MAX_LIVES = 9;
const OPTION_NAME = { start: 'Départ', variant: 'Variante' };
const RANKED = [{ id: false, label: 'Classé' }, { id: true, label: 'Amical' }];
const SIDES = [{ id: false, label: 'Chacun pour soi' }, { id: true, label: '2 contre 2' }];
const WHERE = [
  { id: false, label: 'Même écran' },
  { id: true, label: 'À distance', hint: 'Chacun chez soi, ou à plusieurs sur le même écran. Tu envoies un lien juste après.' },
];
const SAME_ROOM = [WHERE[0], { ...WHERE[1], hint: 'Tout le monde suit, avec le même lien.' }];

export default function PlaySetup() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const game = gameOf(state?.mode);
  const { setup, update, names, add, label, fighter, ratings } = useSetup();
  const [picking, setPicking] = useState(false);
  const again = state?.again; // à distance, la suite : les autres téléphones suivent
  useFollow(again);
  const [remote, setRemote] = useState(!!again);
  const [launching, setLaunching] = useState(false);
  const [offline, setOffline] = useState(false);
  const [ghost, setGhost] = useState(null);

  const settings = settingsOf(setup, game);
  const players = game.solo ? setup.players.slice(0, 1) : setup.players;
  const alone = !!game.alone && !again && players.length === 1; // un 501 en solo
  const solo = game.solo || alone;
  const canTeam = !!game.teams && players.length === 4 && !again;
  const teams = canTeam && !!settings.teams;
  const isCasual = !!game.casual || alone || teams || setup.isCasual;
  const starts = game.id === 'handicap' && players.length > 1 ? startsFor(players, ratings, settings.variant) : undefined;
  const set = patch => update({ games: { ...setup.games, [game.id]: { ...settings, ...patch } } });
  const seat = list => update({ players: list });

  // Ce qui manque pour lancer : le bouton le dit, et ouvre le choix des joueurs.
  const missing = players.length === 0 ? 'Choisis qui joue'
    : !solo && players.length === 1 ? 'Ajoute un joueur'
      : remote && players.length > MAX_REMOTE ? `À distance, ${MAX_REMOTE} joueurs maximum`
        : null;

  async function start() {
    setLaunching(true);
    setOffline(false);
    const mode = settings.start ?? game.id;
    const { variant, lives } = settings;
    if (remote && !alone && !teams) {
      const live = await openRemote({ mode, variant, lives, isCasual, players, follows: again?.follows });
      if (window.location.pathname === `/lobby/${live?.id}`) return; // déjà suivi (useFollow)
      if (live) navigate(`/lobby/${live.id}`, { state: again ? { mine: again.mine } : { host: true } });
      else { setOffline(true); setLaunching(false); }
      return;
    }
    // Diffusion en direct, au mieux : hors-ligne, la partie démarre sans elle.
    // Une partie amicale ne déclenche pas d'annonce de début côté webhook.
    const live = solo ? null : await createLiveMatch({ mode: MODE_LABEL[mode], players, variant, options: { isCasual, lives, starts, ...(teams && { teams }) } });
    navigate(MODE_ROUTE[mode], { state: { players, variant, mode, isCasual, lives, starts, teams, ghost: alone ? ghost : null, liveId: live?.id ?? null } });
  }

  return (
    <main className="prep" data-game={game.id}>
      <header className="prep__hero">
        <ModeArt game={game.id} />
        <button className="prep__back" aria-label="Retour" onClick={() => morph(() => navigate('/', { state: { from: game.id, again } }))}>←</button>
        <div>
          <h1>{settings.start ? MODE_LABEL[settings.start] : game.label}</h1>
          <p>{alone ? game.ruleAlone : game.rule}</p>
        </div>
      </header>

      <div className="prep__form">
        {Object.entries(game.options ?? {}).map(([key, items]) => (
          <Pick key={key} name={OPTION_NAME[key]} items={items} value={settings[key]} onChange={v => set({ [key]: v })} />
        ))}
        {game.lives && (
          <div className="prep__lives" role="group" aria-label="Vies">
            <button aria-label="Une vie de moins" disabled={settings.lives <= 1} onClick={() => set({ lives: settings.lives - 1 })}>−</button>
            <span aria-live="polite"><b>{settings.lives}</b> {settings.lives > 1 ? 'vies' : 'vie'} chacun</span>
            <button aria-label="Une vie de plus" disabled={settings.lives >= MAX_LIVES} onClick={() => set({ lives: settings.lives + 1 })}>+</button>
          </div>
        )}

        {canTeam && <Pick name="Équipes" items={SIDES} value={teams} onChange={v => set({ teams: v })} />}

        {teams && (
          <section>
            <TeamPick players={players} label={label} fighter={fighter} onSwap={name => seat(swapped(players, name))} />
            <div className="prep__draw">
              <button onClick={() => seat(shuffle(players))}>Tirer au sort</button>
              <button onClick={() => seat(balanced(players, ratings))}>Équilibrer</button>
            </div>
          </section>
        )}

        {!teams && <section className="prep__table">
          <header>
            <h2>{solo ? 'Qui joue ?' : 'Dans l’ordre de jeu'}</h2>
            {players.length > 1 && <button onClick={() => seat(shuffle(players))}>Mélanger</button>}
          </header>
          <ol>
            {players.map((p, i) => (
              <li key={p}>
                <Face fighter={fighter(p)} seat={i} />
                {starts ? <span className="prep__from"><Fit className="prep__name">{label(p)}</Fit><b>part de {starts[i]}</b></span> : <Fit className="prep__name">{label(p)}</Fit>}
                {!game.solo && <button aria-label={`Retirer ${label(p)}`} onClick={() => seat(players.filter(n => n !== p))}>✕</button>}
              </li>
            ))}
            <li className="prep__add">
              <button onClick={() => setPicking(true)}>
                {game.solo && players.length ? 'Changer de joueur' : players.length ? 'Ajouter un joueur' : 'Choisir les joueurs'}
              </button>
            </li>
          </ol>
        </section>}

        {alone && <GhostPick mode={MODE_LABEL[settings.start]} variant={OUT_LABEL[settings.variant]} me={players[0]} label={label} fighter={fighter} value={ghost} onChange={setGhost} />}

        <div className="prep__last">
          {teams && <p className="prep__note">Le score est commun. À 2 contre 2, la partie ne compte pas pour le classement.</p>}
          {!solo && !teams && (
            <div className="prep__pair">
              {!game.casual && <Pick name="Type de partie" items={RANKED} value={isCasual} onChange={v => update({ isCasual: v })} />}
              <Pick name="Où" items={again ? SAME_ROOM : WHERE} value={remote} onChange={setRemote} />
            </div>
          )}
          {game.casual && <p className="prep__note">Ce jeu ne compte jamais pour le classement.</p>}
          {alone && <p className="prep__note">Seul, la partie ne compte pas pour le classement.</p>}
          {offline && <p className="prep__note" role="alert">Pas de réseau : impossible de créer la partie à distance.</p>}
          <button className="u-go" disabled={launching} onClick={missing ? () => setPicking(true) : start}>
            {missing ?? 'Jouer'}
          </button>
        </div>
      </div>

      {picking && (
        <PlayerPicker
          players={players}
          names={names}
          label={label}
          fighter={fighter}
          single={game.solo}
          onChange={seat}
          onAdd={add}
          onClose={() => setPicking(false)}
        />
      )}
    </main>
  );
}
