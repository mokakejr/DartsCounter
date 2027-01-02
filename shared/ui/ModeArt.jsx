import { memo } from 'react';
import { RADII, sectorPath } from './board.js';
import CricketMark from './CricketMark.jsx';
import { PapelPicado } from './MuertosDecor.jsx';
import SvgBoard from './SvgBoard.jsx';
import './ModeArt.css';

const Board = props => <div className="art__board"><SvgBoard interactive={false} {...props} /></div>;

// Le vrai tableau, penché : libellé, couleur de sa ligne, touches des joueurs.
const TABLE = {
  cricket: [['20', 1, [3, 1, 3]], ['19', 2, [2, 3, 0]], ['18', 3, [3, 0, 2]], ['17', 4, [1, 2, 3]]],
  superCricket: [['Bull', 7, [3, 2, 1]], ['Double', 8, [1, 3, 3]], ['Triple', 9, [3, 1, 0]], ['Bed', 10, [2, 3, 1]]],
};
const Tableau = ({ rows }) => (
  <div className="art__table">
    {rows.map(([label, color, marks]) => (
      <div key={label} style={{ '--mark-on': `var(--ck-${color})` }}>
        <b>{label}</b>
        {marks.map((n, i) => <CricketMark key={i} marks={n} />)}
      </div>
    ))}
  </div>
);

// On compte 51 de cinq en cinq, à la craie : dix paquets, et le dernier trait.
const Tally = ({ x, y, k }) => (
  <g transform={`translate(${x} ${y}) rotate(${(k * 7) % 5 - 2})`}>
    {[0, 1, 2, 3].map(i => <path key={i} d={`M ${i * 9 + (k + i) % 2} ${(i * k) % 3} L ${i * 9 - (k % 2)} ${36 - (i + k) % 3}`} />)}
    <path d={`M -7 ${29 - k % 3} L 35 ${8 + k % 4}`} />
  </g>
);

// La carte de score du Golf : les coups de chacun, trou par trou.
const CARD = [1, 3, 2, 2, 1, 5, 3, 2, 1];

// Les volées d'un tour : ça chauffe, et le dernier n'a pas suivi.
const HEAT = [['26', 46, 0], ['41', 64, 1], ['60', 86, 2], ['45', 68]];

// Trois joueurs, trois couronnes de la cible : de… à…, sur tant de numéros.
const PATHS = [
  [RADII.tripleOuter, RADII.doubleOuter, 17, 'var(--neon)'],
  [RADII.tripleInner - 16, RADII.tripleOuter, 11, 'var(--hot)'],
  [RADII.outerBull, RADII.tripleInner - 16, 6, 'var(--ck-text)'],
];

const ART = {
  cricket: () => <Tableau rows={TABLE.cricket} />,
  superCricket: () => <Tableau rows={TABLE.superCricket} />,
  mexicain: () => <><Board theme="muertos" /><PapelPicado className="art__papel" /></>,
  x501: () => <Board darts={[{ value: 19, ring: 'T' }, { value: 7, ring: 'T' }, { value: 16, ring: 'D' }]} />,
  fiftyOne: () => (
    <svg className="art__tally" viewBox="0 0 236 152">
      {Array.from({ length: 10 }, (_, k) => <Tally key={k} k={k} x={12 + (k % 4) * 58} y={8 + Math.floor(k / 4) * 50} />)}
      <path className="art__last" d="M 132 109 L 130 145" />
    </svg>
  ),
  golf: () => (
    <div className="art__card">
      {CARD.map((n, i) => <b key={i} data-n={n}>{n}</b>)}
    </div>
  ),
  // Tous partent du 20 ; le plus fort a le plus long chemin.
  handicap: () => (
    <Board>
      {PATHS.map(([from, to, sectors, color]) => (
        <g key={color} className="art__path" fill={color}>
          {Array.from({ length: sectors }, (_, i) => <path key={i} d={sectorPath(i, from, to)} />)}
        </g>
      ))}
    </Board>
  ),
  patate: () => (
    <div className="art__heat">
      {HEAT.map(([n, width, heat]) => <b key={n} data-heat={heat} style={{ width: `${width}%` }}>{n}</b>)}
    </div>
  ),
  roi: () => (
    <Board>
      <path className="art__crown" d="M -36 -18 L -42 -60 L -21 -43 L 0 -74 L 21 -43 L 42 -60 L 36 -18 Z" />
    </Board>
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
