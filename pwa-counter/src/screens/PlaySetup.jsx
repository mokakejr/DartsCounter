import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Face from '../components/Face.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import ModeArt from '../../../shared/ui/ModeArt.jsx';
import Pick from '../components/Pick.jsx';
import PlayerPicker from '../components/PlayerPicker.jsx';
import { createLiveMatch } from '../live.js';
import { gameOf } from '../modes/catalog.js';
import { assignNumbers } from '../modes/killer.js';
import { drawTargets } from '../modes/mexicain.js';
import { MODE_LABEL, MODE_ROUTE } from '../modes/registry.js';
import { TARGET_GENERATOR, shuffle } from '../modes/shanghaiVariants.js';
import morph from '../morph.js';
import { settingsOf } from '../setup.js';
import useSetup from '../useSetup.js';
import './PlaySetup.css';

const MAX_LIVES = 9;
const MAX_REMOTE = 8; // la limite d'une partie en direct
const OPTION_NAME = { start: 'Départ', variant: 'Variante' };
const RANKED = [{ id: false, label: 'Classé' }, { id: true, label: 'Amical' }];
const WHERE = [
  { id: false, label: 'Même écran' },
  { id: true, label: 'À distance', hint: 'Chacun sur son téléphone, ou à plusieurs sur le même. Tu envoies un lien juste après.' },
];

export default function PlaySetup() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const game = gameOf(state?.mode);
  const { setup, update, names, add, label, fighter } = useSetup();
  const [picking, setPicking] = useState(false);
  const again = state?.again; // à distance, la revanche : les autres téléphones suivent
  const [remote, setRemote] = useState(!!again);
  const [launching, setLaunching] = useState(false);
  const [offline, setOffline] = useState(false);

  const settings = settingsOf(setup, game);
  const players = game.solo ? setup.players.slice(0, 1) : setup.players;
  const isCasual = !!game.casual || setup.isCasual;
  const set = patch => update({ games: { ...setup.games, [game.id]: { ...settings, ...patch } } });
  const seat = list => update({ players: list });

  // Ce qui manque pour lancer : le bouton le dit, et ouvre le choix des joueurs.
  const missing = players.length === 0 ? 'Choisis qui joue'
    : !game.solo && players.length === 1 ? 'Ajoute un joueur'
      : remote && players.length > MAX_REMOTE ? `À distance, ${MAX_REMOTE} joueurs maximum`
        : null;

  async function start() {
    setLaunching(true);
    setOffline(false);
    const mode = settings.start ?? game.id;
    const { variant, lives } = settings;
    const match = { mode: MODE_LABEL[mode], players, variant };
    if (remote) {
      // Tout ce que le rejoignant doit connaître transite par le serveur : le
      // mode, ses réglages, et l'aléatoire tiré UNE fois ici pour que tous les
      // téléphones jouent la même partie.
      const options = { mode, variant, isCasual, lives };
      if (mode === 'shanghai') options.targets = TARGET_GENERATOR[variant]();
      if (mode === 'killer') options.numbers = assignNumbers(players.length);
      if (mode === 'mexicain') options.targets = drawTargets();
      const live = await createLiveMatch({ ...match, remote: true, options, follows: again?.follows, timeoutMs: 8000 });
      if (live) navigate(`/lobby/${live.id}`, { state: again ? { mine: again.mine } : { host: true } });
      else { setOffline(true); setLaunching(false); }
      return;
    }
    // Diffusion en direct, au mieux : hors-ligne, la partie démarre sans elle.
    // Une partie amicale ne déclenche pas d'annonce de début côté webhook.
    const live = game.solo ? null : await createLiveMatch({ ...match, options: { isCasual, lives } });
    navigate(MODE_ROUTE[mode], { state: { players, variant, mode, isCasual, lives, liveId: live?.id ?? null } });
  }

  return (
    <main className="prep" data-game={game.id}>
      <header className="prep__hero">
        <ModeArt game={game.id} />
        <button className="prep__back" aria-label="Retour" onClick={() => morph(() => navigate('/', { state: { from: game.id } }))}>←</button>
        <div>
          <h1>{settings.start ? MODE_LABEL[settings.start] : game.label}</h1>
          <p>{game.rule}</p>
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

        <section className="prep__table">
          <header>
            <h2>{game.solo ? 'Qui joue ?' : 'Dans l’ordre de jeu'}</h2>
            {players.length > 1 && <button onClick={() => seat(shuffle(players))}>Mélanger</button>}
          </header>
          <ol>
            {players.map((p, i) => (
              <li key={p}>
                <Face fighter={fighter(p)} seat={i} />
                <Fit className="prep__name">{label(p)}</Fit>
                {!game.solo && <button aria-label={`Retirer ${label(p)}`} onClick={() => seat(players.filter(n => n !== p))}>✕</button>}
              </li>
            ))}
            <li className="prep__add">
              <button onClick={() => setPicking(true)}>
                {game.solo && players.length ? 'Changer de joueur' : players.length ? 'Ajouter un joueur' : 'Choisir les joueurs'}
              </button>
            </li>
          </ol>
        </section>

        <div className="prep__last">
          {!game.solo && (
            <div className="prep__pair">
              {!game.casual && <Pick name="Type de partie" items={RANKED} value={isCasual} onChange={v => update({ isCasual: v })} />}
              <Pick name="Où" items={WHERE} value={remote} onChange={setRemote} />
            </div>
          )}
          {game.casual && <p className="prep__note">Ce jeu ne compte jamais pour le classement.</p>}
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
