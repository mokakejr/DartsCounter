import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Fit from '../../../shared/ui/Fit.jsx';
import ModeArt from '../../../shared/ui/ModeArt.jsx';
import { matchName } from '../../../shared/ui/brackets.js';
import { bracketUrl, fetchBracket, openMatch, pausedMatch } from '../brackets.js';
import { gameOf } from '../modes/catalog.js';
import useSetup from '../useSetup.js';
import './PlaySetup.css';
import './BracketMatch.css';

/** « Jouer », depuis le tableau du tournoi : la partie s'ouvre toute seule, sans rien à
 *  régler. On ne s'arrête ici que si le match est déjà commencé, fini, ou sans réseau. */
export default function BracketMatch() {
  const { bracketId, number } = useParams();
  const navigate = useNavigate();
  const { label } = useSetup();
  const [bracket, setBracket] = useState(null);
  const [failed, setFailed] = useState(false);
  const opening = useRef(false);
  const match = bracket?.matches[number];

  const play = useCallback(async (cup, m) => {
    if (opening.current) return;
    opening.current = true;
    const { route, state } = pausedMatch(m) ?? await openMatch(cup, m);
    navigate(route, { state, replace: true });
  }, [navigate]);

  const load = useCallback(() => {
    setFailed(false);
    fetchBracket(bracketId).then(cup => {
      setBracket(cup);
      const m = cup.matches[number];
      if (m?.game_id && (!m.live || pausedMatch(m))) play(cup, m);
    }).catch(() => setFailed(true));
  }, [bracketId, number, play]);
  useEffect(load, [load]);

  const back = <a className="bmatch__back" href={bracketUrl(bracketId)}>Retour au tournoi</a>;
  if (failed) {
    return (
      <main className="prep prep--wait" data-game="home">
        <p role="alert">Impossible d’ouvrir ce match. Vérifie le réseau.</p>
        <button className="u-go" onClick={load}>Réessayer</button>
        {back}
      </main>
    );
  }
  if (!bracket || (match?.game_id && !match.live)) {
    return <main className="prep prep--wait" data-game="home"><p role="status">Ouverture du match…</p></main>;
  }
  const names = match?.players.filter(Boolean).map(label).join(' contre ');
  return (
    <main className="bmatch" data-game={gameOf(bracket.mode).id}>
      <ModeArt game={gameOf(bracket.mode).id} />
      <div>
        {match && <p>{matchName(bracket, match)}</p>}
        <h1><Fit>{names || bracket.title}</Fit></h1>
        <p>{match?.live ? 'Ce match a déjà commencé, sur un autre écran.' : match?.winner ? `${label(match.winner)} l’a déjà gagné.` : 'Ce match n’est pas encore prêt.'}</p>
      </div>
      {match?.live && <>
        <button className="u-go" onClick={() => navigate(`/watch/${match.live.id}`)}>Aller aux gradins</button>
        <button className="bmatch__calm" onClick={() => play(bracket, match)}>Le recommencer ici</button>
      </>}
      {back}
    </main>
  );
}
