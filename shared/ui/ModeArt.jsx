import { memo } from 'react';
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
  // Le green, le trou et son drapeau, et la fléchette déjà au fond.
  golf: () => (
    <svg className="art__scene" viewBox="0 0 200 200" preserveAspectRatio="xMaxYMin slice">
      <circle cx="44" cy="40" r="17" fill="var(--hot)" />
      <path d="M -60 92 C 20 52 96 66 150 84 S 240 96 270 82 V 400 H -60 Z" fill="var(--ck-4)" opacity="0.5" />
      <path d="M -60 128 C 10 92 110 82 270 128 V 400 H -60 Z" fill="var(--ck-3)" />
      <path d="M 20 152 C 60 132 110 138 124 150 S 70 172 40 166 S 6 160 20 152 Z" fill="var(--mx-paper)" opacity="0.85" />
      <ellipse cx="141" cy="121" rx="19" ry="6" fill="var(--ck-ink)" />
      <path d="M 141 121 V 22" stroke="var(--ck-text)" strokeWidth="4" strokeLinecap="round" />
      <path d="M 141 22 L 192 38 L 141 56 Z" fill="var(--neon)" />
      <text x="158" y="46" fill="var(--ck-text)">7</text>
    </svg>
  ),
  // Trois couloirs, trois départs : le plus fort a le plus long chemin.
  handicap: () => (
    <svg className="art__scene" viewBox="0 0 200 200" preserveAspectRatio="xMaxYMin slice">
      {[[10, 84, '180', 'var(--win)'], [74, 50, '230', 'var(--hot)'], [138, 14, '301', 'var(--neon)']].map(([x, y, n, color]) => (
        <g key={n}>
          <rect x={x} y={y} width="56" height="400" rx="10" fill={color} />
          <text x={x + 28} y={y + 34} textAnchor="middle" fill="var(--bg)">{n}</text>
        </g>
      ))}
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
