import { fighterImage } from '../../../shared/ui/fighters.js';
import Fit from '../../../shared/ui/Fit.jsx';
import { PapelPicado } from '../../../shared/ui/MuertosDecor.jsx';
import { pseudo } from '../names.js';
import Face from './Face.jsx';
import Lives from './Lives.jsx';
import './Ciao.css';

const PETALS = Array.from({ length: 26 }, (_, i) => ({
  left: `${(i * 61.8) % 100}%`,
  animationDelay: `${-((i * 0.37) % 6)}s`,
  '--size': 0.7 + ((i * 7) % 10) / 14,
  '--turn': `${(i * 47) % 360}deg`,
}));

const Candle = () => (
  <svg className="ciao__candle" viewBox="0 0 30 90" aria-hidden="true">
    <path className="ciao__wax" d="M7 42a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v48H7z" />
    <path className="ciao__drip" d="M7 44c0 9 4 9 4 15s4 4 4-2 8-3 8-11v-2z" />
    <path className="ciao__wick" d="M15 38v-6" />
    <path className="ciao__flame" d="M15 6c7 9 8 14 8 18a8 8 0 0 1-16 0c0-4 1-9 8-18z" />
    <path className="ciao__flame ciao__flame--in" d="M15 17c3 4 4 7 4 9a4 4 0 0 1-8 0c0-2 1-5 4-9z" />
  </svg>
);

const Garland = () => (
  <svg className="ciao__garland" viewBox="0 0 320 34" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    {Array.from({ length: 17 }, (_, i) => (
      <g key={i} transform={`translate(${i * 20} ${17 + (i % 2) * 4})`}>
        {Array.from({ length: 9 }, (_, k) => <ellipse key={k} cy="-8" rx="4.6" ry="6.6" transform={`rotate(${k * 40})`} />)}
        <circle r="5" />
      </g>
    ))}
  </svg>
);

/** Fin de manche du Mexicain quand quelqu'un sort : son portrait perd ses couleurs
 *  sur l'autel, à côté de ceux qui sortent avec lui. Dessous, ceux qui restent.
 *  out, left : [{ name, seat, fighter, pts, lives }] */
export default function Ciao({ out, left, maxLives, children }) {
  return (
    <section className="ciao" data-game="mexicain" style={{ '--out': out.length }} data-out={out.length} data-left={left.length}>
      <PapelPicado className="ciao__papel" />
      <div className="ciao__petals" aria-hidden="true">{PETALS.map((style, i) => <i key={i} style={style} />)}</div>
      <h2>Ciao</h2>
      <div className="ciao__altar">
        <Candle />
        <ul>
          {out.map(({ name, seat, fighter, pts }) => (
            <li key={name} style={{ '--seat': `var(--seat-${(seat % 8) + 1})` }}>
              <div className="ciao__photo"><img src={fighterImage(fighter)} alt="" /></div>
              <p><Fit>{pseudo(name)}</Fit><small>{pts} pts</small></p>
              <Garland />
            </li>
          ))}
        </ul>
        <Candle />
      </div>
      <ul className="ciao__left">
        {left.map(({ name, seat, fighter, pts, lives }) => (
          <li key={name}>
            <Face fighter={fighter} seat={seat} />
            <Fit>{pseudo(name)}</Fit>
            <small>{pts} pts</small>
            <Lives left={lives} max={maxLives} />
          </li>
        ))}
      </ul>
      {children}
    </section>
  );
}
