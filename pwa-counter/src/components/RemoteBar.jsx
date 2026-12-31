import Fit from '../../../shared/ui/Fit.jsx';
import { FIGHTERS } from '../../../shared/ui/fighters.js';
import { pseudo } from '../names.js';
import Face from './Face.jsx';
import './RemoteBar.css';

/** L'appel de la ligue, pour se parler en jouant. S'ouvre à côté du jeu. */
export function CallLink({ url, className, named }) {
  const name = url.includes('//meet.google.com/') ? 'Rejoindre le Meet' : 'Rejoindre l’appel';
  return (
    <a className={className} href={url} target="_blank" rel="noreferrer" aria-label={name}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5.5" width="13.5" height="13" rx="3.5" /><path d="M17.5 10.6 21 8a.6.6 0 0 1 1 .5v7a.6.6 0 0 1-1 .5l-3.5-2.6z" /></svg>
      {named && name}
    </a>
  );
}

/** À distance : à qui est le tour, et de quoi jouer pour quelqu'un qui ne peut
 *  pas. Une ligne, jamais un écran par-dessus le jeu : on voit les fléchettes
 *  des autres tomber. `asked` : un joueur qu'on vient de toucher (Cricket) ;
 *  `hint` : ce que le jeu ne peut plus dire ailleurs, sur une tablette couchée. */
export default function RemoteBar({ remote, players, current, isMine, mine, away, asked, note, alone, online, call, hint, fighters, onCover }) {
  if (!remote) return null;
  const who = asked ?? current;
  const other = !isMine(who);
  const seat = players.indexOf(who);
  const [title, rest] = note
    ?? (alone ? ['Liaison perdue', 'la partie continue ici']
      : !online ? ['Connexion perdue', 'ça revient']
        : away.includes(who) ? [pseudo(who), 'est hors ligne']
          : other ? [pseudo(who), 'joue']
            : mine.length === 1 && mine[0] === who ? ['À toi', 'de jouer'] : [pseudo(who), 'à toi de jouer']);
  return (
    <>
      {call && <CallLink className="rcall" url={call} />}
      <div className={`rbar${other ? '' : ' rbar--mine'}`} style={{ '--seat': `var(--seat-${(seat % 8) + 1})` }} role="status">
        <Face fighter={fighters?.[who] ?? FIGHTERS[seat % FIGHTERS.length]} seat={seat} />
        <p><Fit className="rbar__title">{title}</Fit>{rest && <> <small>{rest}{hint && !away.includes(who) && !note && <span>, {hint}</span>}</small></>}</p>
        {other && online && !alone && <button onClick={() => onCover(who)}>Jouer à sa&nbsp;place</button>}
      </div>
    </>
  );
}

/** La fléchette qui gagne : une partie ne s'enregistre jamais sur une erreur de
 *  doigt. Celui qui vient de lancer valide, ou n'importe qui s'il est parti. */
export function WinCheck({ winner, bar, onConfirm, onUndo }) {
  return (
    <div className="wcheck" role="dialog" aria-modal="true" aria-label="Fin de partie">
      <Fit className="wcheck__name">{pseudo(winner)}</Fit>
      <p>gagne la partie</p>
      {bar.isMine(bar.current) || bar.away.includes(bar.current)
        ? <button className="wcheck__ok" onClick={onConfirm}>C’est ça</button>
        : <p className="wcheck__wait">Validation sur l’autre écran</p>}
      <button className="wcheck__undo" onClick={onUndo}>Annuler la fléchette</button>
    </div>
  );
}
