// MAQUETTES à valider : trois accueils et l'écran de préparation. Données
// factices, aucun bouton branché. À supprimer une fois le choix fait.
import { useEffect, useRef } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import ModeArt from '../../components/ModeArt.jsx';
import { GAMES, gameOf } from '../../modes/catalog.js';
import './Maquettes.css';

const TEAM = ['Julien', 'Thomas', 'Marie', 'Ana'];
const OPTIONS = {
  cricket: ['Normal', 'Cut Throat'], superCricket: ['Normal', 'Cut Throat'], x501: ['501', '301'], shanghai: ['Classique', 'Bull', 'Random', 'Crazy'],
  killer: ['Touche simple', 'Double obligé'], halveIt: ['9 manches', '6 manches'],
};

const Face = ({ name, i }) => <span className="mq-face" style={{ '--seat': `var(--cat-${i + 1})` }}>{name[0]}</span>;
const Team = () => (
  <button className="mq-team">
    <span className="mq-team__faces">{TEAM.map((n, i) => <Face key={n} name={n} i={i} />)}</span>
    <span className="mq-team__names">{TEAM.join(', ')}</span>
    <span className="mq-team__edit">Changer</span>
  </button>
);
const Top = () => (
  <header className="mq-top">
    <h1>Jouer</h1>
    <a href="#stats">Classement</a>
  </header>
);
const Pick = ({ items, on = 0 }) => (
  <div className="mq-pick">{items.map((x, i) => <button key={x} aria-pressed={i === on}>{x}</button>)}</div>
);
const Seats = () => (
  <ol className="mq-seats">
    {TEAM.map((n, i) => <li key={n} style={{ '--seat': `var(--cat-${i + 1})` }}><Face name={n} i={i} />{n}<button aria-label={`Retirer ${n}`}>✕</button></li>)}
    <li className="mq-seats__add"><button>Ajouter un joueur</button></li>
  </ol>
);

function Mosaic() {
  return (
    <main className="mq mq-a">
      <Top />
      <Team />
      <button className="mq-again" data-game="mexicain"><ModeArt game="mexicain" /><span><b>Revanche</b>Mexicain, à quatre</span></button>
      <div className="mq-a__grid">
        {GAMES.map(g => (
          <button key={g.id} className="mq-brick" data-game={g.id}>
            <ModeArt game={g.id} />
            <span className="mq-brick__text"><b>{g.label}</b>{g.pitch}</span>
          </button>
        ))}
      </div>
    </main>
  );
}

function Posters({ on }) {
  const row = useRef(null);
  useEffect(() => { row.current.querySelector(`[data-game="${on}"]`).scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'instant' }); }, [on]);
  return (
    <main className="mq mq-b" data-game={on}>
      <Top />
      <div className="mq-b__row" ref={row}>
        {GAMES.map(g => (
          <article key={g.id} className="mq-poster" data-game={g.id}>
            <ModeArt game={g.id} />
            <div className="mq-brick__text"><b>{g.label}</b><p>{g.rule}</p></div>
          </article>
        ))}
      </div>
      <div className="mq-b__play">
        {OPTIONS[on] && <Pick items={OPTIONS[on]} />}
        <Team />
        <button className="mq-go">Jouer à quatre</button>
      </div>
    </main>
  );
}

function Strips({ on }) {
  return (
    <main className="mq mq-c">
      <Top />
      <Team />
      <div className="mq-c__list">
        {GAMES.map(g => (
          <section key={g.id} className={`mq-strip${g.id === on ? ' mq-strip--on' : ''}`} data-game={g.id}>
            <ModeArt game={g.id} />
            <div className="mq-brick__text"><b>{g.label}</b><span>{g.id === on ? g.rule : g.pitch}</span></div>
            {g.id === on && (
              <div className="mq-strip__play">
                {OPTIONS[on] && <Pick items={OPTIONS[on]} on={1} />}
                <button className="mq-go">Jouer</button>
              </div>
            )}
          </section>
        ))}
      </div>
    </main>
  );
}

function Setup({ on }) {
  const g = gameOf(on);
  return (
    <main className="mq mq-s" data-game={on}>
      <div className="mq-s__hero">
        <ModeArt game={on} />
        <button className="mq-s__back" aria-label="Retour">←</button>
        <div className="mq-brick__text"><b>{g.label}</b><p>{g.rule}</p></div>
      </div>
      <div className="mq-s__form">
        {OPTIONS[on] && <Pick items={OPTIONS[on]} on={1} />}
        <header><h2>À table</h2><button>Mélanger</button></header>
        <Seats />
        <div className="mq-s__pair">
          <Pick items={['Classé', 'Amical']} on={1} />
          <Pick items={['Même écran', 'À distance']} />
        </div>
        <button className="mq-go">Jouer</button>
      </div>
    </main>
  );
}

export default function Maquettes() {
  const { vue } = useParams();
  const [params] = useSearchParams();
  const on = params.get('jeu') ?? 'mexicain';
  return { a: <Mosaic />, b: <Posters on={on} />, c: <Strips on={on} />, prep: <Setup on={on} /> }[vue];
}
