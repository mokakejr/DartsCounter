// MAQUETTES : trois façons de choisir les joueurs. À supprimer après le choix.
import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import Mascot, { MASCOT_IDS } from '../../watch/Mascot.jsx';
import './Choix.css';

const NAMES = ['Julien', 'Thomas', 'Marie', 'Ana', 'Karim', 'Sofia', 'Hugo', 'Léa', 'Nico', 'Inès', 'Paul', 'Zoé', 'Max', 'Chloé', 'Samir', 'Alix'];
const LOOK = ['cactus', 'pinte', 'poulpe', 'donut', 'pizza', 'champi', 'fantome', 'avocat', 'ananas', 'oeuf', 'tomate', 'frites'];
const mascotOf = n => LOOK[NAMES.indexOf(n) % MASCOT_IDS.length];
const elo = n => 1312 - NAMES.indexOf(n) * 23;
const rate = n => 61 - NAMES.indexOf(n) * 2;
const seat = i => ({ '--seat': `var(--cat-${(i % 8) + 1})`, '--i': i });
const len = n => ({ '--len': Math.max(n.length, 4) });

/** 1. Le versus : chacun débarque sur sa bande, à sa couleur. */
const Duel = ({ players, onPick }) => (
  <ol className={`duel${players.length > 4 ? ' duel--many' : ''}`}>
    {players.map((n, i) => (
      <li key={n} style={{ ...seat(i), ...len(n) }}>
        <button aria-label={`Retirer ${n}`} onClick={() => onPick(n)}><i>{i + 1}</i><b>{n}</b><Mascot id={mascotOf(n)} mood="cheer" /></button>
      </li>
    ))}
  </ol>
);

/** 2. La scène : un projecteur par joueur, les autres attendent dans les gradins. */
const Scene = ({ players, onPick }) => (
  <ol className={`scene${players.length > 4 ? ' scene--many' : ''}`}>
    {players.map((n, i) => (
      <li key={n} style={seat(i)}>
        <button aria-label={`Retirer ${n}`} onClick={() => onPick(n)}><Mascot id={mascotOf(n)} mood={i % 2 ? 'idle' : 'cheer'} scarf="var(--seat)" /><b>{i + 1}</b><span>{n}</span></button>
      </li>
    ))}
  </ol>
);

/** 3. Les cartes : la main du match, avec les vraies stats de chacun. */
const Card = ({ n, onPick, style }) => (
  <button className="card" style={{ ...style, ...len(n) }} onClick={() => onPick(n)}>
    <span className="card__art"><Mascot id={mascotOf(n)} mood="cheer" /></span>
    <b>{n}</b>
    <small><em>{elo(n)}</em> Elo · <em>{rate(n)}</em> %</small>
  </button>
);
const Hand = ({ players, onPick }) => (
  <ol className="hand" style={{ '--n': players.length }}>
    {players.map((n, i) => <li key={n} style={{ ...seat(i), '--k': i - (players.length - 1) / 2 }}><Card n={n} onPick={onPick} /><i>{i + 1}</i></li>)}
  </ol>
);

const Roster = ({ players, onPick }) => (
  <ul className="roster">
    {NAMES.filter(n => !players.includes(n)).map(n => (
      <li key={n}><button onClick={() => onPick(n)}><Mascot id={mascotOf(n)} /><span>{n}</span></button></li>
    ))}
    <li className="roster__new"><button><b>+</b><span>Nouveau</span></button></li>
  </ul>
);

export default function Choix() {
  const { vue } = useParams();
  const [params] = useSearchParams();
  const [players, setPlayers] = useState(NAMES.slice(0, +(params.get('n') ?? 4)));
  const pick = n => setPlayers(p => (p.includes(n) ? p.filter(x => x !== n) : [...p, n]));
  const Stage = { versus: Duel, scene: Scene, cartes: Hand }[vue];
  return (
    <main className={`ch ch--${vue}`} data-game="home">
      <header><h1>Qui joue ?</h1><button onClick={() => setPlayers([])}>Vider</button><button>Chercher</button></header>
      <Stage players={players} onPick={pick} />
      <Roster players={players} onPick={pick} />
      <button className="u-go">On y va</button>
    </main>
  );
}
