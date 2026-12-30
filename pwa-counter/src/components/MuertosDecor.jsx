import { memo } from 'react';
import { RADII, SECTORS, sectorMidAngle } from '../modes/board.js';

// Habillage « Día de los Muertos » de <SvgBoard theme="muertos" /> (Mexicain).
// Purement décoratif : rien ici ne capte les taps (pointer-events: none).

const PAPEL = ['#ff2e88', '#ff9f1c', '#19c8b9', '#b14bff', '#ffd23c'];

export const MUERTOS = {
  rim: '#1d0b2e',
  dark: '#3a1757',
  light: '#f7ead2',
  ring: i => PAPEL[i % PAPEL.length],
};

const PETALS = 40;
const BURST = 16;

function Flower({ r, petals = 6, color, heart, className }) {
  return (
    <g className={className}>
      {Array.from({ length: petals }, (_, k) => (
        <ellipse
          key={k}
          cy={-r * 0.58}
          rx={r * 0.3}
          ry={r * 0.44}
          fill={color}
          transform={`rotate(${(360 / petals) * k})`}
        />
      ))}
      <circle r={r * 0.3} fill={heart} />
    </g>
  );
}

// Couronne de cempasúchil : dépasse du disque, sans agrandir la cible.
export const Marigolds = memo(function Marigolds() {
  return (
    <g className="muertos__decor">
      {Array.from({ length: PETALS }, (_, k) => (
        <ellipse
          key={k}
          cy={-RADII.rim}
          rx="9.5"
          ry="7.5"
          fill={k % 2 ? '#ffb52e' : '#f4731c'}
          stroke="#8f3208"
          strokeWidth="0.6"
          transform={`rotate(${(360 / PETALS) * k})`}
        />
      ))}
    </g>
  );
});

// Motifs du secteur : fleur entre triple et double, larme et point dessous.
export const SectorMotif = memo(function SectorMotif({ index }) {
  const dark = index % 2 === 0;
  const color = PAPEL[(index + 2) % PAPEL.length];
  return (
    <g className="muertos__decor" transform={`rotate(${sectorMidAngle(index)})`}>
      <g transform="translate(0 -76)">
        <Flower r={7.5} color={color} heart={dark ? MUERTOS.light : MUERTOS.dark} />
      </g>
      <path d="M 0 -49 C 3.6 -45 2.6 -39.5 0 -39.5 C -2.6 -39.5 -3.6 -45 0 -49 Z" fill={color} />
      <circle cy="-34" r="1.4" fill={color} />
    </g>
  );
});

// Calavera en sucre à la place du bull. Les yeux-fleurs tournent pendant le
// tirage (SvgBoard.css).
export const Calavera = memo(function Calavera() {
  return (
    <g className="muertos__skull">
      <circle r={RADII.outerBull} fill="#ff2e88" />
      <path
        d="M 0 -14 C 8.5 -14 12.6 -8.4 12.2 -2 C 12 2 10 4.6 7.4 6 L 6.8 11 C 6.6 13 -6.6 13 -6.8 11 L -7.4 6 C -10 4.6 -12 2 -12.2 -2 C -12.6 -8.4 -8.5 -14 0 -14 Z"
        fill="#fff8ea"
      />
      {[-5.2, 5.2].map(x => (
        <g key={x} transform={`translate(${x} -1.6)`}>
          <Flower r={4.3} petals={8} color="#ff9f1c" heart="#1d0b2e" className="muertos__eye" />
          <circle r="2" fill="#1d0b2e" />
        </g>
      ))}
      <path d="M 0 2.2 L 1.7 5 L 0 4.4 L -1.7 5 Z" fill="#1d0b2e" />
      <path
        d="M -5 8 Q 0 10 5 8 M -3.2 7.2 V 10 M -1.1 7.7 V 10.6 M 1.1 7.7 V 10.6 M 3.2 7.2 V 10"
        fill="none"
        stroke="#1d0b2e"
        strokeWidth="0.8"
        strokeLinecap="round"
      />
      <g transform="translate(0 -9.6)">
        <Flower r={3.3} petals={5} color="#19c8b9" heart="#ff2e88" />
      </g>
      <circle cx="-9" cy="3" r="0.9" fill="#b14bff" />
      <circle cx="9" cy="3" r="0.9" fill="#b14bff" />
    </g>
  );
});

// Pluie de pétales à l'arrivée de la roulette, depuis le secteur tiré.
export function PetalBurst({ target }) {
  const i = SECTORS.indexOf(target);
  return (
    <g className="muertos__decor" transform={i === -1 ? undefined : `rotate(${sectorMidAngle(i)}) translate(0 -80)`}>
      {Array.from({ length: BURST }, (_, k) => (
        <g key={k} transform={`rotate(${(360 / BURST) * k})`}>
          <ellipse
            className="muertos__petal"
            style={{ '--fly': `${-(34 + (k % 3) * 14)}px` }}
            rx="2.6"
            ry="4.6"
            fill={PAPEL[k % PAPEL.length]}
          />
        </g>
      ))}
    </g>
  );
}

// Guirlande de papel picado : drapeaux suspendus à un fil, plus longs sur les
// bords pour habiller les coins laissés libres par la cible.
const FLAGS = 9;
export const PapelPicado = memo(function PapelPicado({ className }) {
  const w = 600 / FLAGS;
  return (
    <svg className={className} viewBox="0 0 600 130" aria-hidden="true">
      {Array.from({ length: FLAGS }, (_, k) => {
        const fromEdge = Math.min(k, FLAGS - 1 - k);
        const h = 104 - fromEdge * 15;
        const y = 4 + fromEdge * 3;
        const m = w / 2;
        const scallops = Array.from({ length: 4 }, () => `a ${(w - 6) / 8} 7 0 0 1 ${-(w - 6) / 4} 0`).join(' ');
        return (
          <g key={k} transform={`translate(${k * w} ${y})`}>
            <path
              fillRule="evenodd"
              fill={PAPEL[k % PAPEL.length]}
              d={
                `M 3 0 H ${w - 3} V ${h - 7} ${scallops} Z ` +
                // Ajours : une fleur, deux losanges, une frise de points.
                [0, 60, 120, 180, 240, 300].map(a => {
                  const x = m + 9 * Math.cos((a * Math.PI) / 180);
                  const cy = h * 0.42 + 9 * Math.sin((a * Math.PI) / 180);
                  return `M ${x - 3.6} ${cy} a 3.6 3.6 0 1 0 7.2 0 a 3.6 3.6 0 1 0 -7.2 0 Z`;
                }).join(' ') +
                [13, w - 13].map(x => ` M ${x} ${h * 0.42 - 7} l 4 7 l -4 7 l -4 -7 Z`).join('') +
                [0.2, 0.4, 0.6, 0.8].map(p => ` M ${w * p - 2.4} ${h - 16} a 2.4 2.4 0 1 0 4.8 0 a 2.4 2.4 0 1 0 -4.8 0 Z`).join('')
              }
            />
          </g>
        );
      })}
      <path d="M 0 4 Q 300 24 600 4" fill="none" stroke="#f7ead2" strokeWidth="1.5" />
    </svg>
  );
});
