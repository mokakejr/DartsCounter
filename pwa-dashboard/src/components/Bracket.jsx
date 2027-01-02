import Fit from '../../../shared/ui/Fit.jsx';
import { feeder, matchName } from '../../../shared/ui/brackets.js';
import { playUrl, watchUrl } from '../lib/useCups.js';
import { usePlayers } from '../lib/usePlayers.jsx';
import { useMedia } from '../lib/useWide.js';
import { trophyImageLarge } from '../lib/trophyArt.js';
import { fighterImage, headVars } from '../ui/fighters.js';
import './Bracket.css';

/** La place du grand tableau ; en dessous, des cartes. Même seuil que Bracket.css. */
export const useRoom = () => useMedia('(min-width: 1240px)');

const sideScore = (cup, match, side) => {
  if (match.live?.scores) return match.live.scores[side];
  if (match.forfeit || match.bye) return null;
  if (cup.legs > 1) return match.game_id || match.winner ? match.wins[side] : null;
  return match.scores.at(-1)?.[side] ?? null;
};

/** Un côté d'un match : le joueur dans sa couleur, ou la place à prendre. */
function Side({ cup, match, side }) {
  const { of, seat } = usePlayers();
  const name = match.players[side];
  if (!name) {
    const from = feeder(cup, match, side);
    const pair = from?.players.every(Boolean) && from.players.map(n => of(n).label).join(' ou ');
    return <div className="side side--open">{match.bye ? 'Passe ce tour' : pair || (from && matchName(cup, from))}</div>;
  }
  const score = sideScore(cup, match, side);
  return (
    <div className={`side${match.winner && match.winner !== name ? ' side--out' : ''}`} style={seat(name)}>
      <img alt="" src={fighterImage(of(name).fighter)} />
      <b><Fit>{of(name).label}</Fit></b>
      {score !== null && <strong>{score}</strong>}
    </div>
  );
}

const note = (cup, match) => {
  if (match.live) return `en direct${cup.legs > 1 ? `, ${match.wins.join(' à ')}` : ''}`;
  return match.forfeit ? 'forfait' : null;
};

/** Un match : son nom, ses deux joueurs, et le bouton utile : jouer, ou regarder. */
function Match({ cup, match }) {
  const { seat } = usePlayers();
  const final = match === cup.matches.at(-1);
  const extra = note(cup, match);
  const ready = match.game_id && !match.live;
  return (
    <article className={`match${match.live ? ' match--live' : ''}${match.winner ? ' match--done' : ''}${final ? ' match--final' : ''}`}
      style={match.winner ? seat(match.winner) : undefined} aria-label={matchName(cup, match)}>
      {final && <img className="match__crown" alt="" src={trophyImageLarge('dominator')} />}
      <div className="match__box">
        <header>{match.live && <i />}<span>{matchName(cup, match)}{extra && `, ${extra}`}</span></header>
        <div className="match__sides"><Side cup={cup} match={match} side={0} /><Side cup={cup} match={match} side={1} /></div>
        {match.live && <a className="go go--small match__go" href={watchUrl(match)}>Aller aux gradins</a>}
        {ready && <a className="go go--small match__go" href={playUrl(cup, match)}>Jouer</a>}
      </div>
    </article>
  );
}

const rounds = cup => Array.from({ length: cup.matches.at(-1).round + 1 }, (_, r) => cup.matches.filter(m => m.round === r));

/** Le grand tableau : chaque moitié avance vers la finale, au centre. */
function Wide({ cup }) {
  const all = rounds(cup), [final] = all.at(-1), before = all.slice(0, -1);
  const column = (matches, r, side) => (
    <div key={`${side}${r}`} className={`draw__round draw__round--${side}${r === before.length - 1 ? ' draw__round--last' : ''}`}>
      {matches.map(m => <Match key={m.number} cup={cup} match={m} />)}
    </div>
  );
  const half = matches => matches.length / 2;
  return (
    <section className={`draw draw--${before.length}`}>
      {before.map((m, r) => column(m.slice(0, half(m)), r, 'left'))}
      <div className="draw__final"><Match cup={cup} match={final} /></div>
      {before.map((m, r) => column(m.slice(half(m)), r, 'right')).reverse()}
    </section>
  );
}

/** Au téléphone : des cartes, la finale en haut ; chaque moitié du tableau a sa colonne. */
function Tall({ cup }) {
  return (
    <section className="draw draw--tall">
      {rounds(cup).reverse().map((matches, i) => (
        <div key={i} className="draw__row" style={{ '--rows': Math.max(1, matches.length / 2) }}>{matches.map(m => <Match key={m.number} cup={cup} match={m} />)}</div>
      ))}
    </section>
  );
}

/** Un match en direct, en grand : les deux joueurs face à face. */
export function Duel({ cup, match }) {
  const { of, seat } = usePlayers();
  const extra = note(cup, match);
  return (
    <a className="cupduel" href={watchUrl(match)}>
      <header><i />{matchName(cup, match)}, {extra}</header>
      <div>
        {match.players.map((name, i) => (
          <span key={name} style={seat(name)}>
            <img alt="" src={fighterImage(of(name).fighter)} style={headVars(of(name).fighter, i ? 'left' : 'right')} />
            {sideScore(cup, match, i) !== null && <strong>{sideScore(cup, match, i)}</strong>}
            <b><Fit>{of(name).label}</Fit></b>
          </span>
        ))}
      </div>
      <em className="go">Aller aux gradins</em>
    </a>
  );
}

export default function Bracket({ cup }) {
  return useRoom() ? <Wide cup={cup} /> : <Tall cup={cup} />;
}
