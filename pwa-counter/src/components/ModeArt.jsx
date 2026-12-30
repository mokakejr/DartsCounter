import { memo } from 'react';
import CricketMark from './CricketMark.jsx';
import { PapelPicado } from './MuertosDecor.jsx';
import SvgBoard from './SvgBoard.jsx';
import './ModeArt.css';

const Board = props => <div className="art__board"><SvgBoard interactive={false} {...props} /></div>;

// Trois lignes du vrai tableau, chacune à la couleur de son numéro.
const MARKS = [[1, 3, 2], [3, 2, 3], [2, 3, 1]];

// Dix cibles à fermer : dix anneaux en trois parts, du citron à l'océan.
const RINGS = Array.from({ length: 10 }, (_, i) => ({ r: 96 - i * 8.6, color: `var(--ck-${i + 1})`, turn: i * 23 }));
const third = (r, from) => {
  const at = deg => [Math.sin(deg * Math.PI / 180) * r, -Math.cos(deg * Math.PI / 180) * r].map(n => n.toFixed(1)).join(' ');
  return `M ${at(from + 5)} A ${r} ${r} 0 0 1 ${at(from + 115)}`;
};

// On compte 51 de cinq en cinq, à la craie : dix paquets, et le dernier trait.
const Tally = ({ x, y, k }) => (
  <g transform={`translate(${x} ${y}) rotate(${(k * 7) % 5 - 2})`}>
    {[0, 1, 2, 3].map(i => <path key={i} d={`M ${i * 9 + (k + i) % 2} ${(i * k) % 3} L ${i * 9 - (k % 2)} ${36 - (i + k) % 3}`} />)}
    <path d={`M -7 ${29 - k % 3} L 35 ${8 + k % 4}`} />
  </g>
);

const ART = {
  cricket: () => (
    <div className="art__marks">
      {MARKS.map((row, r) => row.map((n, c) => (
        <span key={`${r}${c}`} style={{ '--mark-on': `var(--ck-${r * 2 + 1})` }}><CricketMark marks={n} /></span>
      )))}
    </div>
  ),
  superCricket: () => (
    <svg className="art__rings" viewBox="-100 -100 200 200">
      {RINGS.map(({ r, color, turn }) => (
        <g key={r} stroke={color} transform={`rotate(${turn})`}>
          {[0, 120, 240].map(from => <path key={from} d={third(r, from)} />)}
        </g>
      ))}
    </svg>
  ),
  mexicain: () => <><Board theme="muertos" /><PapelPicado className="art__papel" /></>,
  x501: () => <Board darts={[{ value: 19, ring: 'T' }, { value: 7, ring: 'T' }, { value: 16, ring: 'D' }]} />,
  fiftyOne: () => (
    <svg className="art__tally" viewBox="0 0 236 152">
      {Array.from({ length: 10 }, (_, k) => <Tally key={k} k={k} x={12 + (k % 4) * 58} y={8 + Math.floor(k / 4) * 50} />)}
      <path className="art__last" d="M 132 109 L 130 145" />
    </svg>
  ),
  shanghai: () => <Board highlightTarget={7} />,
  killer: () => <Board highlightTarget={[3, 7, 8, 14, 5, 10]} />,
  halveIt: () => (
    <svg className="art__halve" viewBox="0 0 200 200" preserveAspectRatio="xMaxYMin slice">
      <path d="M 200 0 V 400 H -52 L 164 0 Z" fill="var(--accent)" />
      <clipPath id="halve-a"><path d="M 0 0 H 164 L -52 400 H -99 Z" /></clipPath>
      <clipPath id="halve-b"><path d="M 300 0 H 164 L -52 400 H 300 Z" /></clipPath>
      <text x="122" y="106" clipPath="url(#halve-a)" fill="var(--accent)">40</text>
      <g transform="translate(5 12)"><text x="122" y="106" clipPath="url(#halve-b)" fill="var(--bg)">40</text></g>
    </svg>
  ),
  bob27: () => <Board highlightRing="D" />,
  roundTheClock: () => <Board highlightTarget={[1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19]} />,
};

/** L'image d'un jeu, dans son univers. Remplit le bloc qui la contient. */
export default memo(function ModeArt({ game }) {
  const Art = ART[game];
  return <div className={`art art--${game}`} aria-hidden="true"><Art /></div>;
});
