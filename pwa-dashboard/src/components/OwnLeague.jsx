import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/useAuth.jsx';
import { useLeague } from '../lib/useLeague.jsx';
import Sheet from '../ui/Sheet.jsx';

const KEY = 'dartsOnboardingDismissed';

/** Après trois parties à la Taverne, on propose d'avoir sa propre ligue. Une fois par visite. */
export default function OwnLeague() {
  const { player } = useAuth();
  const { leagues, ready } = useLeague();
  const [closed, setClosed] = useState(() => sessionStorage.getItem(KEY) === '1');
  const onlyTavern = leagues.length > 0 && leagues.every(l => l.owner_id === null);
  if (closed || !ready || !player || (player.games_played ?? 0) < 3 || !onlyTavern) return null;
  const close = () => { sessionStorage.setItem(KEY, '1'); setClosed(true); };
  return (
    <Sheet title="Avoir sa ligue" onClose={close}>
      <h2>Et ta propre ligue ?</h2>
      <p style={{ padding: '0 4px 8px', lineHeight: 1.5 }}>Tu as joué {player.games_played} parties à la Taverne. Crée ta ligue et invite tes potes : vous aurez votre classement.</p>
      <Link to="/ligues?new=1" className="go" onClick={close}>Créer ma ligue</Link>
      <Link to="/ligues" className="go go--calm" onClick={close}>J’ai un code</Link>
    </Sheet>
  );
}
