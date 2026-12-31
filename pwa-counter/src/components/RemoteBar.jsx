import Fit from '../../../shared/ui/Fit.jsx';
import { FIGHTERS } from '../../../shared/ui/fighters.js';
import { pseudo } from '../names.js';
import Face from './Face.jsx';
import './RemoteBar.css';

/** À distance : à qui est le tour, et de quoi jouer pour quelqu'un qui ne peut
 *  pas. Une ligne, jamais un écran par-dessus le jeu : on voit les fléchettes
 *  des autres tomber. `asked` : un joueur qu'on vient de toucher (Cricket). */
export default function RemoteBar({ remote, players, current, isMine, mine, away, asked, note, alone, online, fighters, onCover }) {
  if (!remote) return null;
  const who = asked ?? current;
  const other = !isMine(who);
  const seat = players.indexOf(who);
  const text = note
    ?? (alone ? 'Liaison perdue, la partie continue ici'
      : !online ? 'Connexion perdue, ça revient'
        : away.includes(who) ? `${pseudo(who)} est hors ligne`
          : other ? `${pseudo(who)} joue`
            : `À ${mine.length === 1 && mine[0] === who ? 'toi' : pseudo(who)} de jouer`);
  return (
    <div className={`rbar${other ? '' : ' rbar--mine'}`} style={{ '--seat': `var(--seat-${(seat % 8) + 1})` }} role="status">
      <Face fighter={fighters?.[who] ?? FIGHTERS[seat % FIGHTERS.length]} seat={seat} />
      <Fit className="rbar__text">{text}</Fit>
            {other && online && !alone && <button onClick={() => onCover(who)}>Jouer à sa place</button>}
    </div>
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
