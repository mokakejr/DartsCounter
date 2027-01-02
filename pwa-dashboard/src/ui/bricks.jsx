import { Link } from 'react-router-dom';
import CricketMark from '../../../shared/ui/CricketMark.jsx';
import Decor from '../../../shared/ui/Decor.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import ChallengeArt from '../../../shared/ui/ChallengeArt.jsx';
import ModeArt from '../../../shared/ui/ModeArt.jsx';
import { artOf, modeLabel } from '../lib/modes.js';
import { dayOf, fmt } from '../lib/format.js';
import { playerPath, usePlayers } from '../lib/usePlayers.jsx';
import Dartboard from './Dartboard.jsx';
import { Flames } from './Flames.jsx';
import LiveFighter from './LiveFighter.jsx';
import { RankRing, rankName } from './Rank.jsx';
import { fighterImage, headVars } from './fighters.js';

export function Title({ children, more, to }) {
  return <div className="title"><h2>{children}</h2>{more && <Link to={to}>{more}</Link>}</div>;
}

/** Un joueur du podium : son Elo en grand, son nom, son rang. */
export function FighterBrick({ player, position, big, live }) {
  const { of, seat } = usePlayers();
  const { label, fighter, decor } = of(player.name);
  return (
    <Link to={playerPath(player.name)} className={`fbrick${big ? ' fbrick--big' : ''}`} style={seat(player.name)}>
      {decor ? <Decor id={decor} /> : <Dartboard part={player.rank.part} />}<Flames streak={player.win_streak} />
      {live ? <LiveFighter fighter={fighter} turn={position - 1} /> : <img alt="" src={fighterImage(fighter)} />}
      <div className="fbrick__text">
        <b><Fit>{label}</Fit></b><strong><Fit>{fmt(player.elo)}</Fit></strong>
        <span><RankRing rank={player.rank} />{rankName(player.rank)}</span>
      </div>
      <i className="disc">{position}</i>
    </Link>
  );
}

/** Une partie : le jeu en fond, le vainqueur et ce qu'il a gagné. */
export function GameBrick({ game }) {
  const { of } = usePlayers();
  const { mode, variant, players, winner, winners = [], gain, date } = game;
  const teams = winners.length > 1;
  const challenge = mode === 'Challenge'; // un essai : son titre est dans variant
  return (
    <article className="gbrick" data-game={artOf(mode)}>
      {challenge ? <ChallengeArt /> : <ModeArt game={artOf(mode)} />}
      <div className="gbrick__text">
        <b><Fit>{teams ? winners.map(n => of(n).label).join(' et ') : winner ? of(winner).label : players.length > 1 ? 'Égalité' : of(players[0]).label}{gain > 0 && <em> +{gain}</em>}</Fit></b>
        <span>{challenge ? variant : `${modeLabel(mode)}${teams ? ', 2 contre 2' : players.length > 1 ? ` à ${players.length}` : ' en solo'}`}, {dayOf(date)}</span>
      </div>
    </article>
  );
}

/** Un duel : deux moitiés, un perso par moitié, face à face. */
export function Duel({ a, b, scores, small }) {
  const { of, seat } = usePlayers();
  return (
    <article className={`duel${small ? ' duel--small' : ''}`}>
      {[a, b].map((name, i) => (
        <Link key={name} to={playerPath(name)} className="duel__half" style={seat(name)}>
          <img alt="" src={fighterImage(of(name).fighter)} style={headVars(of(name).fighter, i ? 'left' : 'right')} />
          <p><span>{of(name).label}</span><b>{scores[i]}</b></p>
        </Link>
      ))}
    </article>
  );
}

/** Les dernières parties, en marques de Cricket : fermée, c'est gagné. */
export function Form({ results }) {
  return (
    <span className="form" role="img" aria-label={`${results.filter(Boolean).length} victoires sur les ${results.length} dernières parties`}>
      {results.map((won, i) => <CricketMark key={i} marks={won ? 3 : 0} />)}
    </span>
  );
}

/** Une ligne vide, un chargement raté : la même brique calme. */
export const Note = ({ children, onRetry }) => (
  <p className="note">{children}{onRetry && <button type="button" className="go go--small" onClick={onRetry}>Réessayer</button>}</p>
);
