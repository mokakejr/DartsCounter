// Le moteur des challenges : une seule feuille de règles (shared/ui/challenges.js),
// cinq familles. Tout se déduit de la liste des fléchettes lancées, rejouée depuis
// le début : annuler, c'est en retirer une ; reprendre, c'est relire la liste.
import { BULL, hitPoints } from '../../../shared/ui/board.js';
import { FIFTY_ONE_TARGET, closingNumbers } from './fiftyOne.js';
import { resolveDarts, suggestCheckout } from './x01.js';

const sum = darts => darts.reduce((total, d) => total + hitPoints(d), 0);
const TOUCHES = { S: 1, D: 2, T: 3, BULL: 1, DBULL: 2, MISS: 0 };
const isDouble = hit => hit.ring === 'D' || hit.ring === 'DBULL';
const inRing = (ring, hit) => (ring === 'D' ? isDouble(hit) : ring === 'T' ? hit.ring === 'T' : hit.ring !== 'MISS');
/** Une cible : un numéro, ou « D » / « T » pour n'importe quel double / triple. */
const touches = (target, ring, hit) => (typeof target === 'number' ? hit.value === target && inRing(ring, hit) : inRing(target, hit));
/** Ce que vaut une cible ratée, quand elle fait perdre ses points. */
const price = (target, ring) => target * (ring === 'D' ? 2 : ring === 'T' ? 3 : 1);

const start = rules => {
  const score = rules.kind === 'zero' || rules.miss === 'minus' ? rules.start : 0;
  return {
    darts: 0,
    turn: [], // les fléchettes du tour en cours
    turns: 0, // tours finis
    score,
    from: score, // au début du tour
    hits: rules.kind === 'close' ? rules.targets.map(() => 0) : [],
    rounds: [], // tour par tour, touché ou raté
    value: null, // le résultat, une fois fini
  };
};

/** Le tour s'arrête là. `said` : ce qu'il a donné, affiché jusqu'à la fléchette suivante. */
const endTurn = (s, patch, said) => {
  const next = { ...s, ...patch };
  return { ...next, from: next.score, turns: s.turns + 1, turn: [], last: { darts: s.turn, said } };
};
const gained = n => (n > 0 ? { text: `+${n}`, good: true } : { text: 'Rien' });

const STEP = {
  fives(rules, s) {
    const total = sum(s.turn), left = rules.target - s.score;
    const scored = total % 5 === 0 ? total / 5 : 0;
    if (scored === left) return { ...endTurn(s, { score: rules.target }, gained(scored)), value: s.darts };
    if (total > left * 5) return endTurn(s, {}, { text: 'Trop haut' });
    return s.turn.length === 3 ? endTurn(s, { score: s.score + scored }, gained(scored)) : s;
  },
  zero(rules, s) {
    const { status, remaining, scored } = resolveDarts(s.score, s.turn, rules.out);
    if (status === 'checkout') return { ...endTurn(s, { score: 0 }, { text: 'Zéro', good: true }), value: s.darts };
    if (status === 'bust') return endTurn(s, {}, { text: 'Trop bas' });
    return s.turn.length === 3 ? endTurn(s, { score: remaining }, gained(scored)) : s;
  },
  close(rules, s, hit) {
    const i = rules.order ? s.hits.findIndex(n => n < rules.marks) : rules.targets.indexOf(hit.value);
    let { hits } = s;
    if (i >= 0 && hits[i] < rules.marks && touches(rules.targets[i], rules.ring, hit)) {
      const n = rules.ring === 'any' ? TOUCHES[hit.ring] : 1;
      hits = hits.map((had, k) => (k === i ? Math.min(rules.marks, had + n) : had));
    }
    const next = { ...s, hits }, done = hits.every(n => n >= rules.marks);
    return done ? { ...endTurn(next, {}), value: s.darts } : s.turn.length === 3 ? endTurn(next, {}) : next;
  },
  points(rules, s, hit) {
    const counts = inRing(rules.ring, hit) && (!rules.targets || rules.targets.includes(hit.value));
    const next = { ...s, score: s.score + (counts ? hitPoints(hit) : 0) };
    if (s.turn.length < 3) return next;
    const closed = endTurn(next, {}, gained(next.score - s.from));
    return closed.turns === rules.turns ? { ...closed, value: next.score } : closed;
  },
  rounds(rules, s) {
    const target = rules.targets[s.turns], good = s.turn.filter(d => touches(target, rules.ring, d));
    const all = rules.targets.length;
    if (rules.miss === 'out') {
      if (good.length) {
        const won = endTurn(s, { rounds: [...s.rounds, true] }, { text: 'Touché', good: true });
        return won.turns === all ? { ...won, value: all } : won;
      }
      return s.turn.length < rules.darts ? s : { ...endTurn(s, { rounds: [...s.rounds, false] }, { text: 'Raté' }), value: s.turns };
    }
    if (s.turn.length < rules.darts) return s;
    const pts = sum(good);
    const lost = rules.miss === 'halve' ? Math.ceil(s.score / 2) : rules.miss === 'minus' ? price(target, rules.ring) : 0;
    const score = Math.max(0, pts ? s.score + pts : s.score - lost);
    const next = endTurn(s, { score, rounds: [...s.rounds, pts > 0] }, pts || !lost ? gained(pts) : { text: `−${s.score - score}` });
    return next.turns === all || (rules.miss === 'minus' && score === 0) ? { ...next, value: score } : next;
  },
};

/** La partie après ces fléchettes. Celles d'après la fin ne comptent pas. */
export function play(input, darts) {
  const rules = { ring: 'any', marks: 1, order: false, darts: 3, ...input };
  let s = start(rules);
  for (const hit of darts) {
    if (s.value !== null) break;
    s = STEP[rules.kind](rules, { ...s, darts: s.darts + 1, turn: [...s.turn, hit] }, hit);
  }
  return s;
}

/** Points déjà pris dans le tour en cours, à montrer avant qu'il finisse. */
function pending(rules, s) {
  if (rules.kind === 'zero') return -sum(s.turn);
  if (rules.kind !== 'rounds' || rules.miss === 'out') return 0;
  return sum(s.turn.filter(d => touches(rules.targets[s.turns], rules.ring ?? 'any', d)));
}

const label = target => (target === 'D' ? 'Un double' : target === 'T' ? 'Un triple' : target === BULL ? 'Bull' : String(target));
const RING_NAME = { any: '', D: 'Double', T: 'Triple' };

/** Ce qu'on vise : `name` en grand, et la zone à allumer sur la cible.
 *  `tap` : la zone marquée d'une seule touche, sans choisir simple, double ou triple.
 *  `hints` : les numéros qui arrangent la dernière fléchette. */
export function aim(rules, s) {
  const { kind, ring = 'any', marks = 1 } = rules;
  const zone = ring === 'any' ? null : ring;
  // La seule zone qui compte, ou « S » quand elles se valent toutes : une touche suffit.
  const tap = zone ?? ((kind === 'close' && marks === 1) || rules.miss === 'out' ? 'S' : null);
  if (kind === 'fives') {
    return { hints: s.turn.length === 2 ? closingNumbers(sum(s.turn), FIFTY_ONE_TARGET - rules.target + s.score) : [] };
  }
  if (kind === 'zero') return { way: suggestCheckout(s.score + pending(rules, s), 3 - s.turn.length, rules.out) };
  if (kind === 'close') {
    const open = rules.targets.filter((_, i) => s.hits[i] < marks);
    if (rules.order) return { target: open[0], ring: zone, tap, name: label(open[0]), over: RING_NAME[ring] };
    return { target: open.length === 21 ? null : open, ring: zone, tap };
  }
  if (kind === 'points') return { target: rules.targets ?? null, ring: zone, tap };
  const target = rules.targets[s.turns];
  if (typeof target !== 'number') return { target: null, ring: target, tap: target, name: label(target) };
  return { target, ring: zone, tap, name: label(target), over: RING_NAME[ring] };
}

/** Le score à cet instant, dans l'unité du classement. */
export function current(rules, s) {
  if (['fives', 'zero', 'close'].includes(rules.kind)) return s.darts;
  return s.value ?? (rules.miss === 'out' ? s.turns : s.score + pending(rules, s));
}

/** Ce que donne le tour : en cours, ou celui qui vient de finir. */
export function said(rules, s) {
  if (!s.turn.length) return s.last?.said ?? null;
  if (rules.kind === 'fives') return { text: `Total ${sum(s.turn)}`, good: sum(s.turn) % 5 === 0 };
  if (rules.kind === 'close' || rules.miss === 'out') return null;
  const won = rules.kind === 'points' ? s.score - s.from : Math.abs(pending(rules, s));
  return won ? { text: `${rules.kind === 'zero' ? '−' : '+'}${won}`, good: true } : null;
}

/** Ce qui reste avant l'arrivée : « encore 32 », pour les courses. */
export const left = (rules, s) => (rules.kind === 'fives' ? rules.target - s.score : s.score + pending(rules, s));
