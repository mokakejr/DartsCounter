import { LEVELS } from '../lib/stats.js';
import { fmt } from '../lib/format.js';
import { trophyImage } from '../lib/trophyArt.js';
import { rowColor } from './League.jsx';
import './Guide.css';

const SOURCES = [
  ['+10', 'jouer une partie', 'fiftyOne'], ['+20', 'la gagner', 'cricket'], ['+10', 'la gagner à quatre ou plus', 'superCricket'],
  ['+15', 'la gagner par un Shanghai', 'shanghai'], ['+5', 'par victoire d’affilée, dès la deuxième', 'killer'], ['+50', 'avoir joué aux quatre premiers jeux, une fois', 'mexicain'],
];

export default function XpGuide() {
  return (
    <main className="page guide">
      <h1>Les niveaux</h1>
      <p>Chaque partie rapporte des points, gagnée ou perdue. Ils ne redescendent jamais.</p>
      <section className="guide__xp">{SOURCES.map(([xp, text, game]) => <article key={text} data-game={game}><strong>{xp}</strong><span>{text}</span></article>)}</section>
      <section className="board">
        <header className="board__head"><h2>Les {LEVELS.length} niveaux</h2><i>Points</i></header>
        {LEVELS.map((l, i) => (
          <div key={l.lv} className="board__row" style={rowColor(i)}><span className="board__place">{l.lv}</span><img className="guide__object" alt="" src={trophyImage(`xp_lv${l.lv}`)} /><b className="board__name">{l.name}</b><strong className="guide__range">{fmt(l.xp)}</strong></div>
        ))}
      </section>
    </main>
  );
}
