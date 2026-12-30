import './Mascot.css';

const tint = (token, pct, other = 'var(--fan-ink)') => `color-mix(in srgb, var(${token}) ${pct}%, ${other})`;
const PAPER = 'var(--fan-paper)';
const INK = 'var(--fan-ink)';

// Chaque mascotte : son corps, où poser le visage et l'écharpe, d'où partent
// les bras. Repère commun : 100 × 112.
const MASCOTS = {
  avocat: {
    label: 'Avocat', color: tint('--fan-teal', 48), face: 42, scarf: [64, 27], arms: [18, 82],
    body: (
      <>
        <path d="M50 8C34 8 31 24 27 40C19 54 12 66 12 80C12 100 30 110 50 110C70 110 88 100 88 80C88 66 81 54 73 40C69 24 66 8 50 8Z" fill={tint('--fan-teal', 48)} />
        <path d="M50 14C38 14 36 28 32 43C25 56 19 67 19 80C19 96 33 104 50 104C67 104 81 96 81 80C81 67 75 56 68 43C64 28 62 14 50 14Z" fill={tint('--fan-green', 50, PAPER)} />
        <circle cx="50" cy="94" r="12" fill={tint('--fan-orange', 52)} />
        <circle cx="46" cy="90" r="3" fill={tint('--fan-orange', 80)} />
      </>
    ),
  },
  cactus: {
    label: 'Cactus', color: tint('--fan-green', 78), face: 42, scarf: [63, 20], arms: null,
    body: (
      <>
        <g fill="none" stroke={tint('--fan-green', 78)} strokeWidth="14" strokeLinecap="round" strokeLinejoin="round">
          <path className="mascot__wave" d="M32 74H14V52" />
          <path className="mascot__wave mascot__wave--right" d="M68 68H86V42" />
        </g>
        <rect x="29" y="14" width="42" height="98" rx="21" fill={tint('--fan-green', 78)} />
        <path d="M38 78V104M50 84V104M62 78V104M44 20V26M56 20V26" stroke={tint('--fan-green', 48)} strokeWidth="2.5" strokeLinecap="round" />
        <g fill="var(--fan-candy)"><circle cx="44" cy="13" r="5" /><circle cx="56" cy="13" r="5" /><circle cx="50" cy="8" r="5" /><circle cx="47" cy="17" r="4" /><circle cx="53" cy="17" r="4" /></g>
        <circle cx="50" cy="13" r="3.5" fill="var(--fan-yellow)" />
      </>
    ),
  },
  poulpe: {
    label: 'Poulpe', color: 'var(--fan-purple)', face: 44, scarf: [66, 31], arms: null,
    body: (
      <>
        <path d="M16 48C16 22 30 10 50 10C70 10 84 22 84 48C84 62 80 70 82 84C84 95 96 93 96 101C90 109 74 106 70 94C68 106 64 112 58 112C52 112 52 104 50 96C48 104 48 112 42 112C36 112 32 106 30 94C26 106 10 109 4 101C4 93 16 95 18 84C20 70 16 62 16 48Z" fill="var(--fan-purple)" />
        <g fill={tint('--fan-purple', 62, PAPER)}><circle cx="34" cy="22" r="4" /><circle cx="44" cy="17" r="2.6" /><circle cx="72" cy="28" r="3" /></g>
      </>
    ),
  },
  pinte: {
    label: 'Pinte', color: 'var(--fan-yellow)', face: 58, scarf: [78, 27], arms: [20, 74], x: 47,
    body: (
      <>
        <path d="M72 46H82Q92 46 92 58V76Q92 88 80 88H72" fill="none" stroke={tint('--fan-yellow', 45, PAPER)} strokeWidth="8" strokeLinejoin="round" />
        <rect x="19" y="26" width="56" height="84" rx="9" fill="var(--fan-yellow)" />
        <path d="M30 96V104M42 100V104M54 100V104M65 96V104" stroke={tint('--fan-orange', 80)} strokeWidth="4" strokeLinecap="round" />
        <path d="M16 32C12 20 24 12 32 18C36 6 54 4 58 16C68 8 84 18 78 31C82 42 68 44 66 38C66 52 54 50 54 40C46 46 38 44 36 38C28 46 14 42 16 32Z" fill={PAPER} />
      </>
    ),
  },
  fantome: {
    label: 'Fantôme', color: PAPER, face: 44, scarf: [66, 31], arms: [18, 82],
    body: (
      <path d="M50 10C26 10 18 30 18 52V104C24 98 30 98 34 105C39 112 45 112 50 105C55 98 61 98 66 105C71 112 77 110 82 104V52C82 30 74 10 50 10Z" fill={PAPER} />
    ),
  },
  pizza: {
    label: 'Pizza', color: 'var(--fan-yellow)', face: 50, scarf: [69, 21], arms: [24, 76],
    body: (
      <>
        <path d="M15 28H85L55 105Q50 114 45 105Z" fill="var(--fan-yellow)" />
        <path d="M22 34Q26 48 31 34Q36 42 40 34Q50 40 60 34Q66 46 70 34Q75 42 79 34Z" fill={tint('--fan-orange', 70, 'var(--fan-yellow)')} />
        <rect x="8" y="14" width="84" height="20" rx="10" fill={tint('--fan-orange', 74)} />
        <path d="M18 20H46M54 20H62" stroke={tint('--fan-orange', 72, PAPER)} strokeWidth="3" strokeLinecap="round" />
        <circle cx="50" cy="97" r="4.5" fill="var(--fan-red)" /><circle cx="71" cy="46" r="5" fill="var(--fan-red)" /><circle cx="28" cy="45" r="4" fill="var(--fan-red)" />
      </>
    ),
  },
  oeuf: {
    label: 'Œuf', color: PAPER, face: 54, scarf: [80, 31], arms: [13, 88],
    body: (
      <>
        <path d="M50 18C74 10 97 32 91 58C99 82 78 108 52 104C26 114 3 92 9 66C-1 42 22 16 50 18Z" fill={PAPER} />
        <circle cx="50" cy="54" r="27" fill="var(--fan-yellow)" />
        <path d="M32 44Q38 33 49 32" stroke={tint('--fan-yellow', 40, PAPER)} strokeWidth="4" strokeLinecap="round" fill="none" />
      </>
    ),
  },
  frites: {
    label: 'Frites', color: 'var(--fan-red)', face: 68, scarf: [87, 28], arms: [20, 80],
    body: (
      <>
        <g fill="var(--fan-yellow)">
          <rect x="22" y="20" width="11" height="44" rx="3" transform="rotate(-9 27 42)" /><rect x="34" y="8" width="11" height="54" rx="3" transform="rotate(-3 39 34)" />
          <rect x="46" y="14" width="11" height="48" rx="3" /><rect x="57" y="6" width="11" height="56" rx="3" transform="rotate(4 62 34)" /><rect x="68" y="20" width="11" height="44" rx="3" transform="rotate(10 73 42)" />
        </g>
        <path d="M16 46Q50 62 84 46L77 105Q76 111 70 111H30Q24 111 23 105Z" fill="var(--fan-red)" />
      </>
    ),
  },
  ananas: {
    label: 'Ananas', color: 'var(--fan-yellow)', face: 60, scarf: [80, 28], arms: [20, 80],
    body: (
      <>
        <path d="M50 34C44 24 30 26 26 16C38 16 42 20 46 24C42 14 46 6 50 2C54 6 58 14 54 24C58 20 62 16 74 16C70 26 56 24 50 34Z" fill={tint('--fan-green', 80)} />
        <ellipse cx="50" cy="70" rx="33" ry="41" fill="var(--fan-yellow)" />
        <path d="M24 46L42 32M20 88L34 104M76 46L58 32M80 88L66 104M40 108L50 98L60 108" stroke={tint('--fan-orange', 70, 'var(--fan-yellow)')} strokeWidth="3" strokeLinecap="round" fill="none" />
      </>
    ),
  },
  tomate: {
    label: 'Tomate', color: 'var(--fan-red)', face: 58, scarf: [82, 34], arms: [11, 89],
    body: (
      <>
        <path d="M50 26C74 16 94 34 92 64C90 92 72 110 50 110C28 110 10 92 8 64C6 34 26 16 50 26Z" fill="var(--fan-red)" />
        <path d="M50 30C42 40 32 38 26 34C34 32 38 26 40 22C46 24 48 18 48 10H54C54 18 56 24 62 22C64 28 68 32 76 34C68 40 58 40 50 30Z" fill={tint('--fan-green', 78)} />
        <path d="M18 56Q18 44 26 40" stroke={tint('--fan-red', 50, PAPER)} strokeWidth="4" strokeLinecap="round" fill="none" />
      </>
    ),
  },
  champi: {
    label: 'Champi', color: tint('--fan-yellow', 16, PAPER), face: 72, scarf: [90, 19], arms: [30, 70],
    body: (
      <>
        <rect x="29" y="44" width="42" height="68" rx="18" fill={tint('--fan-yellow', 16, PAPER)} />
        <path d="M7 50C7 22 27 7 50 7C73 7 93 22 93 50C93 60 80 60 50 60C20 60 7 60 7 50Z" fill="var(--fan-pink)" />
        <g fill={PAPER}><circle cx="30" cy="30" r="8" /><circle cx="58" cy="21" r="6" /><circle cx="77" cy="40" r="7" /><circle cx="50" cy="45" r="5" /></g>
      </>
    ),
  },
  donut: {
    label: 'Donut', color: tint('--fan-orange', 62, PAPER), face: 44, scarf: [86, 31], arms: [9, 91], hole: true,
    body: (
      <>
        <circle cx="50" cy="60" r="46" fill={tint('--fan-orange', 62, PAPER)} />
        <path d="M50 19C74 19 92 36 90 58C88 74 82 70 78 82C73 95 64 88 56 95C46 104 38 92 28 90C16 86 18 74 11 66C6 40 26 19 50 19Z" fill="var(--fan-candy)" />
        <g strokeWidth="3.6" strokeLinecap="round">
          <path d="M24 42L28 37M70 82L75 79" stroke="var(--fan-yellow)" /><path d="M74 38L79 42M28 78L33 81" stroke="var(--fan-blue)" /><path d="M48 26H54M80 60L82 54" stroke={PAPER} /><path d="M19 58L21 64M62 28L67 31" stroke="var(--fan-green)" />
        </g>
      </>
    ),
  },
};

export const MASCOT_IDS = Object.keys(MASCOTS);
export const mascotLabel = id => MASCOTS[id]?.label ?? '';

// Sans choix explicite, le pseudo donne toujours la même mascotte.
export function mascotFor(name, id) {
  if (MASCOTS[id]) return id;
  const h = [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return MASCOT_IDS[h % MASCOT_IDS.length];
}

function Face({ mood, hole }) {
  const line = { stroke: INK, strokeWidth: 3.4, strokeLinecap: 'round', fill: 'none' };
  const open = <path d="M-9 8Q0 7 9 8Q8 21 0 21Q-8 21 -9 8Z" fill={INK} />;
  const eyes = {
    cheer: <path d="M-17 1Q-12 -6 -7 1M7 1Q12 -6 17 1" {...line} />,
    laugh: <path d="M-17 -4L-9 0L-17 4M17 -4L9 0L17 4" {...line} strokeLinejoin="round" />,
    shock: [-12, 12].map(x => (
      <g key={x}><circle cx={x} cy="-1" r="7.5" fill={PAPER} stroke={INK} strokeWidth="2" /><circle cx={x} cy="-1" r="2.8" fill={INK} /></g>
    )),
  }[mood] ?? (
    <g className="mascot__blink">
      {[-12, 12].map(x => <g key={x}><circle cx={x} r="4.4" fill={INK} /><circle cx={x + 1.5} cy="-1.6" r="1.4" fill={PAPER} /></g>)}
    </g>
  );
  const mouth = {
    cheer: <>{open}<path d="M-5 18Q0 13 5 18Q3 21 0 21Q-3 21 -5 18Z" fill="var(--fan-red)" /></>,
    laugh: <>{open}<path d="M-5 18Q0 13 5 18Q3 21 0 21Q-3 21 -5 18Z" fill="var(--fan-red)" /></>,
    talk: <g className="mascot__talk">{open}</g>,
    shock: <ellipse cy="14" rx="4.5" ry="6" fill={INK} />,
    sad: <path d="M-7 15Q0 8 7 15" {...line} />,
  }[mood] ?? <path d="M-7 9Q0 16 7 9" {...line} />;
  return (
    <>
      <g fill="var(--fan-pink)" opacity="0.35"><ellipse cx="-20" cy="7" rx="5" ry="3.4" /><ellipse cx="20" cy="7" rx="5" ry="3.4" /></g>
      {eyes}
      {mood === 'sad' && (
        <>
          <path d="M-19 -8L-9 -11M19 -8L9 -11" {...line} strokeWidth="3" />
          <path className="mascot__tear" d="M14 6Q19 13 14 15Q9 13 14 6Z" fill="var(--fan-blue)" />
        </>
      )}
      {hole ? <ellipse cy="19" rx={mood === 'sad' ? 8 : 11} ry={mood === 'cheer' || mood === 'laugh' ? 13 : 10} fill={INK} /> : mouth}
    </>
  );
}

function Scarf({ x, y, half, color }) {
  const at = k => ({ dx: k * half, dy: 6 * (1 - k * k) });
  return (
    <g>
      <g transform={`rotate(10 ${x + half * 0.4} ${y})`}>
        <rect x={x + half * 0.28} y={y + 8} width="13" height="22" rx="2" fill={color} />
        <rect x={x + half * 0.28} y={y + 20} width="13" height="4" fill={PAPER} />
      </g>
      <path d={`M${x - half} ${y}Q${x} ${y + 12} ${x + half} ${y}V${y + 12}Q${x} ${y + 24} ${x - half} ${y + 12}Z`} fill={color} />
      {[-0.62, 0, 0.62].map(k => (
        <rect key={k} x={x + at(k).dx - 3} y={y + at(k).dy} width="6" height="12" fill={PAPER} transform={`rotate(${-k * 14} ${x + at(k).dx} ${y + at(k).dy + 6})`} />
      ))}
    </g>
  );
}

/** Un spectateur : sa mascotte, l'écharpe de son joueur et son humeur.
 *  mood : idle | cheer | laugh | sad | shock | talk */
export default function Mascot({ id, scarf = null, mood = 'idle', className = '' }) {
  const m = MASCOTS[id] ?? MASCOTS.avocat;
  const x = m.x ?? 50;
  const up = mood === 'cheer' || mood === 'laugh';
  const arms = m.arms && (up
    ? `M${m.arms[0]} 72Q${m.arms[0] - 14} 64 ${m.arms[0] - 10} 44M${m.arms[1]} 72Q${m.arms[1] + 14} 64 ${m.arms[1] + 10} 44`
    : `M${m.arms[0] + 3} 72Q${m.arms[0] - 10} 80 ${m.arms[0] - 5} 92M${m.arms[1] - 3} 72Q${m.arms[1] + 10} 80 ${m.arms[1] + 5} 92`);
  return (
    <svg viewBox="-6 -4 112 120" className={`mascot mascot--${mood} ${className}`} aria-hidden>
      {arms && <path d={arms} fill="none" stroke={m.color} strokeWidth="9" strokeLinecap="round" />}
      {m.body}
      {scarf && <Scarf x={x} y={m.scarf[0]} half={m.scarf[1]} color={scarf} />}
      <g transform={`translate(${x} ${m.face})`}><Face mood={mood} hole={m.hole} /></g>
    </svg>
  );
}
