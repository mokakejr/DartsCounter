import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import ChallengeArt from '../../../shared/ui/ChallengeArt.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import { challengeOf, worth } from '../../../shared/ui/challenges.js';
import { CHALLENGE_ROUTE, fetchChallenge, pausedAttempt, startAttempt, toBeat, whyNot } from '../challenges.js';
import Face from '../components/Face.jsx';
import PlayerPicker from '../components/PlayerPicker.jsx';
import useSetup from '../useSetup.js';
import './PlaySetup.css';
import './TournamentAttempt.css';

function timeLeft(to) {
  const min = Math.max(0, Math.round((new Date(to) - Date.now()) / 60000));
  if (min < 60) return `${min} min`;
  return min < 48 * 60 ? `${Math.round(min / 60)} h` : `${Math.round(min / 1440)} jours`;
}

/** Avant un essai : la règle, qui joue, combien d'essais il reste. L'essai est pris
 *  quand on lance ; quitter en route ne le rend pas, mais on peut le reprendre. */
export default function TournamentAttempt() {
  const { tournamentId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { names, label, fighter } = useSetup();
  const [challenge, setChallenge] = useState(null);
  const [name, setName] = useState(params.get('name'));
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState(null);
  const [launching, setLaunching] = useState(false);

  useEffect(() => {
    fetchChallenge(tournamentId).then(setChallenge).catch(() => setError('Impossible d’ouvrir ce challenge.'));
  }, [tournamentId]);

  if (!challenge) {
    return (
      <main className="prep prep--wait" data-game="home">
        <p role="status">{error ?? 'Ouverture…'}</p>
        {error && <button className="u-go" onClick={() => navigate('/')}>Accueil</button>}
      </main>
    );
  }
  const { mode, title, rules, unit, phase, ends_at: to, max_tickets: max } = challenge;
  const { best, mine } = toBeat(challenge, name);
  const left = challenge.entries.find(e => e.name === name)?.tickets_left ?? max;
  const paused = pausedAttempt(tournamentId, name);
  const blocked = phase === 'past' ? 'C’est fini' : phase === 'upcoming' ? 'Pas encore ouvert' : name && !left ? 'Plus d’essai' : null;

  async function launch() {
    setError(null);
    setLaunching(true);
    try {
      navigate(CHALLENGE_ROUTE, { state: await startAttempt(challenge, name) });
    } catch (err) {
      setError(whyNot(err));
      setLaunching(false);
    }
  }

  return (
    <main className="prep prep--try" data-game={challengeOf(mode).game}>
      <header className="prep__hero">
        <ChallengeArt mode={mode} />
        <button className="prep__back" aria-label="Retour" onClick={() => navigate('/')}>←</button>
        <div>
          <h1><Fit>{title}</Fit></h1>
          <p>{rules.text}</p>
        </div>
      </header>

      <div className="prep__form">
        <dl className="try__facts">
          <div><dt>{name ? 'Essais restants' : 'Essais chacun'}</dt><dd>{name ? `${left} sur ${max}` : max}</dd></div>
          <div><dt>{phase === 'live' ? 'Fini dans' : 'Challenge'}</dt><dd>{phase === 'live' ? timeLeft(to) : phase === 'past' ? 'terminé' : 'à venir'}</dd></div>
          {best && <div className="try__best"><dt>{best.name === name ? 'Tu es en tête' : `À battre, ${label(best.name)}`}</dt><dd>{worth(best.best_value, unit)}</dd></div>}
          {mine && mine !== best && <div className="try__best"><dt>Ton meilleur</dt><dd>{worth(mine.best_value, unit)}</dd></div>}
        </dl>

        <section className="prep__table">
          <header><h2>Qui joue ?</h2></header>
          <ol>
            {name && <li><Face fighter={fighter(name)} seat={0} /><Fit className="prep__name">{label(name)}</Fit></li>}
            <li className="prep__add"><button onClick={() => setPicking(true)}>{name ? 'Changer de joueur' : 'Choisir le joueur'}</button></li>
          </ol>
        </section>

        <div className="prep__last">
          {error && <p className="prep__note" role="alert">{error}</p>}
          {paused && <button className="u-go" onClick={() => navigate(CHALLENGE_ROUTE, { state: paused })}>Reprendre l’essai</button>}
          {(!paused || (!blocked && name)) && (
            <button className={paused ? 'try__again' : 'u-go'} disabled={launching || !!blocked} onClick={name ? launch : () => setPicking(true)}>
              {blocked ?? (name ? (paused ? 'Laisser tomber, en lancer un autre' : 'Lancer l’essai') : 'Choisis qui joue')}
            </button>
          )}
        </div>
      </div>

      {picking && (
        <PlayerPicker
          single
          players={name ? [name] : []}
          names={names}
          label={label}
          fighter={fighter}
          onChange={([picked]) => { setName(picked ?? null); setError(null); }}
          onAdd={() => {}}
          onClose={() => setPicking(false)}
        />
      )}
    </main>
  );
}
