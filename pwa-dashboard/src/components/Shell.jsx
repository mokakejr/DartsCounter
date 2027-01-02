import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import Fit from '../../../shared/ui/Fit.jsx';
import { useAuth } from '../lib/useAuth.jsx';
import { useLeague } from '../lib/useLeague.jsx';
import { fmt } from '../lib/format.js';
import { playerPath, usePlayers } from '../lib/usePlayers.jsx';
import Head from '../ui/Head.jsx';
import Menu from './Menu.jsx';

export const COUNTER_URL = import.meta.env.VITE_COUNTER_URL || 'http://localhost:5175';

const ICONS = {
  league: 'M4 20V11h5v9M9.5 20V5h5v15M15 20v-6h5v6',
  players: 'M8.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c0-3.6 2.6-6 6-6s6 2.4 6 6M16 11a3 3 0 1 0-1-5.8M17 14.2c2.7.4 4.5 2.6 4.5 5.8',
  shop: 'M4.5 9.5V20h15V9.5M3 9l2-5h14l2 5c0 1.6-1.3 2.6-3 2.6S15 10.6 15 9c0 1.6-1.3 2.6-3 2.6S9 10.6 9 9c0 1.6-1.3 2.6-3 2.6S3 10.6 3 9ZM9.5 20v-4.5h5V20',
  me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20.5c0-4 3.3-6.5 7.5-6.5s7.5 2.5 7.5 6.5',
};
const Icon = ({ name }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>;
const Play = ({ className }) => <a className={className} href={COUNTER_URL}>Jouer</a>;

/** Le haut : ma ligue (elle ouvre le menu), les pages, moi et mon Elo. */
export function Top({ elo, news, cup }) {
  const auth = useAuth();
  const { leagues, activeLeague } = useLeague();
  const { seat } = usePlayers();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  const me = auth.player?.name;
  const league = activeLeague?.name ?? (leagues.length ? 'Mes ligues' : 'Fléchettes');
  return (
    <header className="top">
      <button type="button" className="top__league" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Fit>{league}</Fit><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      <nav className="top__nav" aria-label="Pages">
        <NavLink to="/" end>Ligue</NavLink><NavLink to="/profils">Joueurs</NavLink><NavLink to="/boutique">Boutique</NavLink><NavLink to="/trophees">Trophées</NavLink>
        <NavLink to="/tournois"><span className={news ? 'tabs__dot' : undefined}>Challenges</span></NavLink>
        <NavLink to="/tournoi"><span className={cup ? 'tabs__dot' : undefined}>Tournoi</span></NavLink>
      </nav>
      <Play className="go go--small" />
      {me
        ? <Link to={playerPath(me)} className="top__me" style={seat(me)} aria-label="Mon profil">{elo && <b>{fmt(elo)}</b>}<Head name={me} size={48} /></Link>
        : <Link to="/login" className="go go--small top__login">Connexion</Link>}
      {open && <Menu onClose={() => setOpen(false)} />}
    </header>
  );
}

/** Les onglets du téléphone, au pouce. */
export function Tabs() {
  const me = useAuth().player?.name;
  return (
    <nav className="tabs" aria-label="Navigation principale">
      <NavLink to="/" end><Icon name="league" />Ligue</NavLink>
      <NavLink to="/profils"><Icon name="players" />Joueurs</NavLink>
      <Play className="go" />
      <NavLink to="/boutique"><Icon name="shop" />Boutique</NavLink>
      <NavLink to={me ? playerPath(me) : '/login'}>{me ? <Head name={me} size={26} /> : <Icon name="me" />}Moi</NavLink>
    </nav>
  );
}
