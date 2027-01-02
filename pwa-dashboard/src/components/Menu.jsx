import { useState } from 'react';
import { Link } from 'react-router-dom';
import CricketMark from '../../../shared/ui/CricketMark.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import { plural } from '../lib/format.js';
import { opensAt } from '../lib/hours.js';
import { useAuth } from '../lib/useAuth.jsx';
import { useLeague } from '../lib/useLeague.jsx';
import { usePing } from '../lib/usePing.js';
import Sheet from '../ui/Sheet.jsx';
import './Menu.css';

const clock = ms => `${Math.floor(ms / 60000)} min ${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

/** « Qui joue ? » : un message dans le salon de la ligue. On confirme avant d'envoyer. */
function Call({ token }) {
  const { wait, state, send } = usePing(token);
  const [sure, setSure] = useState(false);
  const closed = opensAt();
  const text = state === 'sending' ? 'Envoi…' : state === 'sent' ? 'C’est envoyé'
    : closed ? `Qui joue ? ${closed}` : wait > 0 ? `Dans ${clock(wait)}` : sure ? 'Oui, prévenir la ligue' : 'Qui joue ?';
  return (
    <>
      <button type="button" className="go menu__call" disabled={closed !== null || wait > 0 || state === 'sending'} onClick={() => (sure ? send() : setSure(true))}>{text}</button>
      {state === 'failed' && <p className="menu__hint">Le message n’est pas parti. Réessaie.</p>}
      {sure && !closed && state === 'idle' && wait === 0 && <p className="menu__hint">Un message partira dans le salon de ta ligue, à ton nom.</p>}
    </>
  );
}

/** Le menu de la ligue : en changer, prévenir les autres, et les pages rares. */
export default function Menu({ onClose }) {
  const { player, token } = useAuth();
  const { leagues, activeLeague, activateLeague } = useLeague();
  // activateLeague bascule : rappuyer sur la ligue active revient à « toutes ».
  const pick = league => {
    if (league ? league.id !== activeLeague?.id : activeLeague) activateLeague((league ?? activeLeague).id);
    onClose();
  };
  const row = (key, name, sub, on, league) => (
    <button key={key} type="button" className={`menu__row${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => pick(league)}>
      <b><Fit>{name}</Fit><small>{sub}</small></b>{on && <CricketMark marks={3} />}
    </button>
  );
  return (
    <Sheet title="Menu de la ligue" onClose={onClose}>
      <h2>{leagues.length ? 'Mes ligues' : 'Fléchettes'}</h2>
      {leagues.map(l => row(l.id, l.name, plural(l.players.length, 'joueur'), l.id === activeLeague?.id, l))}
      {leagues.length > 1 && row('all', 'Toutes mes ligues', 'réunies', !activeLeague, null)}
      {player && <Call token={token} />}
      <nav className="menu__links">
        <Link to="/ligues">Ma ligue</Link>
        <Link to="/tournoi">Tournoi</Link>
        <Link to="/tournois">Challenges</Link>
        <Link to="/trophees">Trophées</Link>
        <Link to="/parties">Parties</Link>
        {leagues.length > 0 && <Link to={`/soiree/${(activeLeague ?? leagues[0]).id}`}>La soirée</Link>}
        {leagues.length > 0 && <Link to={`/tele/${(activeLeague ?? leagues[0]).id}`}>Mode télé</Link>}
        <Link to="/palmares">Saisons</Link>
        <Link to="/rangs">Rangs</Link>
        <Link to="/xp">Niveaux</Link>
        {player && <Link to="/profile">Mon compte</Link>}
        {player?.is_admin && <Link to="/admin">Admin</Link>}
      </nav>
    </Sheet>
  );
}
