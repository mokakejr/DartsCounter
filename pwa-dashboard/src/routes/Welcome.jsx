import { Link } from 'react-router-dom';
import { PapelPicado } from '../../../shared/ui/MuertosDecor.jsx';
import TeamPhoto from '../components/TeamPhoto.jsx';
import './Welcome.css';

const CAST = ['ranger', 'mage', 'knight', 'engineer', 'rogue', 'skeleton-mage', 'barbarian', 'rogue-hooded', 'skeleton-warrior', 'druid', 'skeleton-minion', 'skeleton-rogue'];

/** L'accueil de qui n'a pas encore de compte, ou pas encore de ligue. `next` : où aller ensuite. */
export default function Welcome({ hasAccount, next = '/' }) {
  const to = encodeURIComponent(next);
  return (
    <main className="page">
      <section className="welcome" data-game="mexicain">
        <PapelPicado className="welcome__papel" />
        <TeamPhoto fighters={CAST} />
        <div className="welcome__text">
          <h1>{hasAccount ? 'Trouve ta ligue' : 'La ligue de fléchettes'}</h1>
          <p>{hasAccount ? 'Entre le code de tes potes, ou crée la tienne et envoie-leur le code.' : 'Un classement avec tes potes, des trophées à gagner, un champion chaque mois.'}</p>
          <Link to={hasAccount ? '/ligues' : `/login?mode=signup&next=${to}`} className="go">{hasAccount ? 'J’ai un code' : 'Créer mon compte'}</Link>
          <Link to={hasAccount ? '/ligues?new=1' : `/login?next=${to}`} className="go go--calm">{hasAccount ? 'Créer ma ligue' : 'J’en ai un'}</Link>
        </div>
      </section>
    </main>
  );
}
