// Les challenges : des épreuves à jouer seul, chacun de son côté, avec quelques
// essais. Chaque modèle a ses réglages et fabrique des règles (les cinq familles
// de backend/app/schemas/challenge.py) ; le compteur les fait jouer
// (pwa-counter/src/modes/challenge.js).
import { BULL } from './board.js';

const upTo = n => Array.from({ length: n }, (_, i) => i + 1);
export const WHOLE_BOARD = [...upTo(20), BULL];
const CRICKET = [20, 19, 18, 17, 16, 15, BULL];
const HALVE_IT = { 6: [20, 19, 'D', 18, 'T', BULL], 9: [20, 19, 18, 'D', 17, 16, 'T', 15, BULL] };
const LONGEST = 100; // cibles d'affilée pour qui ne rate jamais

function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
/** Tirage sans fin parmi ces numéros : tous passent avant qu'un seul ne revienne. */
function endless(numbers) {
  const out = [];
  while (out.length < LONGEST) out.push(...shuffle(numbers));
  return out.slice(0, LONGEST);
}
const board = ring => (ring === 'T' ? upTo(20) : WHOLE_BOARD); // la bull n'a pas de triple

const RINGS = [['any', 'Partout'], ['D', 'Doubles'], ['T', 'Triples']];
const IN_RING = { any: '', D: ', en double', T: ', en triple' };
const COUNTED = ['', 'une', 'deux', 'trois'];
const PER_TURN = { 1: 'une seule fléchette', 2: 'deux fléchettes', 3: 'trois fléchettes' };
const FEWEST = 'avec le moins de fléchettes possible.';
const ring = { key: 'ring', label: 'Zone', value: 'any', options: RINGS };
const darts = { key: 'darts', label: 'Fléchettes par tour', value: 3, options: [[3, '3'], [2, '2'], [1, '1']] };

/** Le catalogue. id : `mode` côté serveur ; game : son univers (universes.css) ;
 *  settings : les réglages, `options` peut dépendre des autres. */
export const CHALLENGES = [
  {
    id: 'FiftyOne', game: 'fiftyOne', name: 'Sprint 51', pitch: '51 en un minimum de fléchettes',
    settings: [{ key: 'target', label: 'Arrivée', value: 51, options: [[21, '21'], [51, '51'], [101, '101']] }],
    title: p => `Sprint ${p.target}`,
    build: p => ({ kind: 'fives', target: p.target, text: `Finir un ${p.target} ${FEWEST}` }),
  },
  {
    id: 'RoundTheClock', game: 'tour', name: 'Le tour', pitch: 'Du 1 à la bull, le plus vite possible',
    settings: [
      { key: 'last', label: 'Du 1', value: BULL, options: p => [[10, 'Au 10'], [20, 'Au 20'], ...(p.ring === 'T' ? [] : [[BULL, 'À la bull']])] },
      ring,
    ],
    build: p => ({
      kind: 'close', targets: WHOLE_BOARD.filter(n => n <= p.last), ring: p.ring, order: true,
      text: `Toucher chaque numéro dans l’ordre, du 1 ${p.last === BULL ? 'à la bull' : `au ${p.last}`}${IN_RING[p.ring]}, ${FEWEST}`,
    }),
  },
  {
    id: 'X01', game: 'x501', name: 'Sprint 301', pitch: 'De 301 à zéro, le plus vite possible',
    settings: [
      { key: 'start', label: 'Départ', value: 301, options: [[101, '101'], [301, '301'], [501, '501']] },
      { key: 'out', label: 'Pour finir', value: 'single', options: [['single', 'Comme on veut'], ['double', 'Un double']] },
    ],
    title: p => `Sprint ${p.start}`,
    build: p => ({ kind: 'zero', start: p.start, out: p.out, text: `De ${p.start} à zéro, pile${p.out === 'double' ? ' et sur un double' : ''}, ${FEWEST}` }),
  },
  {
    id: 'Cricket', game: 'cricket', name: 'Cricket éclair', pitch: 'Tout fermer en un minimum de fléchettes',
    settings: [
      { key: 'size', label: 'À fermer', value: 'full', options: [['short', 'Du 20 au 18'], ['full', 'Du 20 à la bull']] },
      { key: 'marks', label: 'Touches', value: 3, options: [[1, '1'], [2, '2'], [3, '3']] },
    ],
    build: p => ({
      kind: 'close', targets: p.size === 'short' ? CRICKET.slice(0, 3) : CRICKET, marks: p.marks,
      text: `Toucher ${COUNTED[p.marks]} fois chaque numéro du 20 au ${p.size === 'short' ? '18' : '15, et la bull'}, ${FEWEST}`,
    }),
  },
  {
    id: 'Bob27', game: 'doubles', name: 'Les doubles', pitch: 'Tous, du 1 au 20, sans tomber à zéro',
    settings: [
      { key: 'last', label: 'Du double 1', value: 20, options: [[10, 'Au 10'], [20, 'Au 20']] },
      { key: 'start', label: 'Points au départ', value: 27, options: [[27, '27'], [50, '50'], [100, '100']] },
    ],
    build: p => ({
      kind: 'rounds', targets: upTo(p.last), ring: 'D', miss: 'minus', start: p.start,
      text: `Trois fléchettes par double, du 1 au ${p.last}. Raté, ses points sont perdus. À zéro, c’est fini.`,
    }),
  },
  {
    id: 'HalveIt', game: 'moitie', name: 'Halve It', pitch: 'Une cible ratée, total coupé en deux',
    settings: [{ key: 'rounds', label: 'Cibles', value: 9, options: [[6, '6'], [9, '9']] }],
    build: p => ({ kind: 'rounds', targets: HALVE_IT[p.rounds], miss: 'halve', text: `${p.rounds} cibles, une par tour. Ratée, elle coupe le total en deux.` }),
  },
  {
    id: 'Shanghai', game: 'tirage', name: 'Le tirage', pitch: 'Sept numéros au sort, les mêmes pour tous',
    settings: [{ key: 'count', label: 'Numéros', value: 7, options: [[5, '5'], [7, '7'], [10, '10']] }],
    build: p => ({ kind: 'rounds', targets: shuffle(WHOLE_BOARD).slice(0, p.count), miss: 'zero', text: `${p.count} numéros tirés au sort, un par tour, les mêmes pour tous. Un maximum de points.` }),
  },
  {
    id: 'Survivor', game: 'survie', name: 'Survivant', pitch: 'Un numéro par tour. Raté, c’est fini',
    settings: [ring, darts],
    build: p => ({
      kind: 'rounds', targets: endless(board(p.ring)), ring: p.ring, darts: p.darts, miss: 'out',
      text: `Un numéro par tour, ${PER_TURN[p.darts]} pour le toucher${IN_RING[p.ring]}. Raté, c’est fini.`,
    }),
  },
  {
    id: 'Total', game: 'total', name: 'Gros total', pitch: 'Dix tours, un maximum de points',
    settings: [{ key: 'turns', label: 'Tours', value: 10, options: [[5, '5'], [10, '10'], [15, '15']] }],
    build: p => ({ kind: 'points', turns: p.turns, text: `${p.turns} tours pour marquer un maximum de points.` }),
  },
  {
    id: 'Bull', game: 'bull', name: 'Que la bull', pitch: '30 fléchettes au centre',
    settings: [{ key: 'turns', label: 'Fléchettes', value: 10, options: [[5, '15'], [10, '30'], [20, '60']] }],
    build: p => ({ kind: 'points', turns: p.turns, targets: [BULL], text: `${p.turns * 3} fléchettes au centre. 25 points la bull, 50 en plein cœur.` }),
  },
];

/** « le 20, le 3 et la bull », « du 20 au 15, et la bull »… */
function naming(numbers) {
  const plain = numbers.filter(n => n !== BULL), bull = plain.length < numbers.length;
  const step = plain[1] - plain[0];
  const inRow = plain.length > 2 && Math.abs(step) === 1 && plain.every((n, i) => i === 0 || n - plain[i - 1] === step);
  if (inRow) return { row: true, text: `du ${plain[0]} au ${plain.at(-1)}${bull ? ', et la bull' : ''}` };
  if (plain.length > 6) return { text: `${plain.length} numéros${bull ? ' et la bull' : ''}` };
  const list = [...plain.map(n => `le ${n}`), ...(bull ? ['la bull'] : [])];
  return { text: list.length > 1 ? `${list.slice(0, -1).join(', ')} et ${list.at(-1)}` : list[0] };
}

// Ce qu'on demande : tout toucher, marquer, ou une cible par tour.
export const AIMS = [
  ['close', 'Tout toucher', 'Le moins de fléchettes gagne.'],
  ['points', 'Un max de points', 'En un nombre de tours limité.'],
  ['rounds', 'Une cible par tour', 'Et la rater peut coûter cher.'],
];
const NO_BULL = 'La bull n’a pas de triple.';

/** Son propre challenge. picked : les numéros, dans l'ordre où on les a choisis. */
export const CUSTOM = {
  id: 'Custom', game: 'atelier', name: 'Crée le tien', pitch: 'Tes cibles, tes règles',
  settings: [
    { ...ring },
    { key: 'marks', label: 'Touches', value: 1, when: p => p.aim === 'close', options: [[1, '1'], [2, '2'], [3, '3']] },
    { key: 'order', label: 'Dans l’ordre', value: false, when: p => p.aim === 'close', options: [[false, 'Non'], [true, 'Oui']] },
    { key: 'turns', label: 'Tours', value: 10, when: p => p.aim === 'points', options: [[3, '3'], [5, '5'], [10, '10'], [15, '15']] },
    { key: 'miss', label: 'Cible ratée', value: 'zero', when: p => p.aim === 'rounds', options: [['zero', 'Rien'], ['halve', 'Total ÷ 2'], ['out', 'C’est fini']] },
    { ...darts, when: p => p.aim === 'rounds' },
  ],
  title: () => '',
  /** Ce qui manque pour jouer, ou null. */
  missing(p) {
    if (!p.picked.length) return 'Touche la cible pour choisir tes numéros.';
    return p.ring === 'T' && p.picked.includes(BULL) ? NO_BULL : null;
  },
  build(p) {
    const { aim, ring: zone, picked: targets } = p;
    const { text, row } = naming(targets), all = targets.length === WHOLE_BOARD.length;
    if (aim === 'close') {
      const times = p.marks > 1 ? ` ${COUNTED[p.marks]} fois${targets.length > 1 ? ' chacun' : ''}` : '';
      return {
        kind: 'close', targets, ring: zone, marks: p.marks, order: p.order,
        text: `Toucher ${row ? 'chaque numéro ' : ''}${text}${times}${IN_RING[zone]}${p.order && targets.length > 1 ? ', dans l’ordre' : ''}, ${FEWEST}`,
      };
    }
    if (aim === 'points') {
      const only = all ? IN_RING[zone] : `, uniquement ${row ? '' : 'sur '}${text}${IN_RING[zone]}`;
      return { kind: 'points', turns: p.turns, ring: zone, ...(all ? {} : { targets }), text: `${p.turns} tours pour marquer un maximum de points${only}.` };
    }
    const each = p.darts < 3 ? `, ${PER_TURN[p.darts]} à chaque fois` : '';
    if (p.miss === 'out') {
      const among = targets.length === 1 ? `Toucher ${text} à chaque tour` : `Un numéro au hasard par tour${all ? '' : `, ${row ? '' : 'parmi '}${text}`}`;
      return { kind: 'rounds', targets: endless(targets), ring: zone, darts: p.darts, miss: 'out', text: `${among}${IN_RING[zone]}${each}. Raté, c’est fini.` };
    }
    return {
      kind: 'rounds', targets, ring: zone, darts: p.darts, miss: p.miss,
      text: `Une cible par tour : ${text}${IN_RING[zone]}${each}. ${p.miss === 'halve' ? 'Ratée, elle coupe le total en deux.' : 'Un maximum de points.'}`,
    };
  },
};

const ALL = [...CHALLENGES, CUSTOM];
/** Le modèle d'un challenge enregistré. */
export const challengeOf = mode => ALL.find(c => c.id === mode) ?? CUSTOM;

const optionsOf = (setting, params) => (typeof setting.options === 'function' ? setting.options(params) : setting.options);

/** Les réglages à montrer, et leurs valeurs. Un choix devenu impossible retombe sur le plus proche. */
export function settle(model, params = {}) {
  const values = { ...Object.fromEntries(model.settings.map(s => [s.key, s.value])), ...params };
  const shown = model.settings.filter(s => !s.when || s.when(values)).map(s => ({ ...s, options: optionsOf(s, values) }));
  for (const s of shown) if (!s.options.some(([v]) => v === values[s.key])) values[s.key] = s.options.at(-1)[0];
  return { settings: shown, values };
}

export const titleOf = (model, values) => model.title?.(values) ?? model.name;

const ONE = { fléchettes: 'fléchette', points: 'point', tours: 'tour' };
export const unitFor = (value, unit) => (value > 1 ? unit : ONE[unit] ?? unit);
/** « 14 fléchettes », « 1 tour » */
export const worth = (value, unit) => `${value} ${unitFor(value, unit)}`;
