import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Fit from '../../../shared/ui/Fit.jsx';
import { nextStage } from '../../../shared/ui/brackets.js';
import { bracketUrl, fetchBracket } from '../brackets.js';
import { pseudo } from '../names.js';
import { GAME_SAVED } from '../postGame.js';
import '../screens/BracketMatch.css';

/** Ce que ce match a donné, d'après le tableau à jour. */
function outcome(bracket, number, winner) {
  const match = bracket.matches[number];
  const who = winner && pseudo(winner);
  if (bracket.champion) {
    const prizes = Object.entries(bracket.prizes ?? {}).sort((a, b) => b[1] - a[1]).map(([n, sum]) => `+${sum} capsules pour ${pseudo(n)}`);
    return { title: `${pseudo(bracket.champion)} gagne le tournoi`, text: prizes.join(', ') };
  }
  if (match.winner) return { title: `${pseudo(match.winner)} passe`, text: nextStage(bracket, match) };
  if (!winner) return { title: 'Égalité', text: 'Il faut un vainqueur : on rejoue.', again: 'Rejouer' };
  const mine = match.wins[match.players.indexOf(winner)];
  return { title: `Une manche pour ${who}`, text: `${mine} à ${match.wins[match.players.indexOf(winner) ^ 1]}, il en faut ${bracket.legs}`, again: 'Manche suivante' };
}

/** La fin d'un match de tournoi, par-dessus l'écran de fin du jeu : qui avance, et le
 *  chemin du tableau. */
export default function BracketEnd() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const [end, setEnd] = useState(null);
  const gameId = state?.bracket && state.gameId;

  useEffect(() => {
    setEnd(null);
    if (!gameId) return undefined;
    let here = true;
    const saved = async ({ detail }) => {
      if (detail.id !== gameId) return;
      const result = detail.sent
        ? await fetchBracket(state.bracket.id).then(b => outcome(b, state.bracket.match, detail.winner)).catch(() => null) : null;
      if (here) setEnd(result ?? { title: detail.winner ? `${pseudo(detail.winner)} gagne` : 'Égalité', text: 'Le tableau avancera dès que le réseau revient.' });
    };
    window.addEventListener(GAME_SAVED, saved);
    return () => { here = false; window.removeEventListener(GAME_SAVED, saved); };
  }, [gameId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!end || !gameId) return null;
  const back = bracketUrl(state.bracket.id);
  return (
    <section className="bend" role="status">
      <div><b><Fit>{end.title}</Fit></b>{end.text && <p>{end.text}</p>}</div>
      {end.again
        ? <><button className="bend__go" onClick={() => navigate(`/match/${state.bracket.id}/${state.bracket.match}`, { replace: true })}>{end.again}</button><a className="bend__other" href={back}>Voir le tableau</a></>
        : <a className="bend__go" href={back}>Retour au tournoi</a>}
    </section>
  );
}
