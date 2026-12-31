import Fit from '../../../shared/ui/Fit.jsx';
import { gameOf } from '../modes/catalog.js';
import { MODE_LABEL } from '../modes/registry.js';
import Face from './Face.jsx';
import { CallLink } from './RemoteBar.jsx';
import './WaitingGame.css';

const and = names => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} et ${names.at(-1)}`);

/** Une partie à distance qui attend du monde : on la rejoint depuis l'accueil, sans le lien. */
export default function WaitingGame({ match, label, fighter, onJoin }) {
  const { players, seated, options, call } = match;
  const missing = players.filter(p => !seated.includes(p));
  const title = missing.length === 1 ? `On attend ${label(missing[0])}`
    : seated.length ? `Il en manque ${missing.length}`
      : players.length > 3 ? `${players.length} joueurs` : and(players.map(label));
  return (
    <article className="wait" data-game={gameOf(options.mode).id}>
      <span className="wait__faces" style={{ '--n': players.length > 3 ? Math.ceil(players.length / 2) : players.length }} data-many={players.length > 3 || undefined}>
        {players.map((p, i) => <span key={p} className={seated.includes(p) ? undefined : 'wait__away'}><Face fighter={fighter(p)} seat={i} /></span>)}
      </span>
      <div className="wait__text">
        <p>{MODE_LABEL[options.mode]} {seated.length ? `avec ${and(seated.map(label))}` : 'à distance'}</p>
        <h2><Fit>{title}</Fit></h2>
      </div>
      <div className="wait__go">
        {call?.url && <CallLink className="u-go wait__call" url={call.url} named />}
        <button className="u-go" onClick={onJoin}>Rejoindre la partie</button>
      </div>
    </article>
  );
}
