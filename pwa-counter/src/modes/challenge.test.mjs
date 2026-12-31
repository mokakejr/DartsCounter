// Les dix challenges et ceux qu'on crée. Lancer : node src/modes/challenge.test.mjs
import assert from 'node:assert/strict';
import { CHALLENGES, CUSTOM, WHOLE_BOARD, settle, titleOf } from '../../../shared/ui/challenges.js';
import { aim, current, play, said } from './challenge.js';

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('  ✓', name); };
// « T20 D5 7 BULL 25 X » → des fléchettes
const throws = text => text.split(' ').filter(Boolean).map(t => {
  if (t === 'X') return { value: 0, ring: 'MISS' };
  if (t === '25') return { value: 25, ring: 'BULL' };
  if (t === 'BULL') return { value: 25, ring: 'DBULL' };
  const ring = /^[DT]/.test(t) ? t[0] : 'S';
  return { value: Number(t.replace(/^[DT]/, '')), ring };
});
const rulesOf = (id, params) => { const m = CHALLENGES.find(c => c.id === id); return m.build(settle(m, params).values); };
const custom = params => CUSTOM.build(settle(CUSTOM, params).values);
const run = (rules, text) => play(rules, throws(text));

console.log('Challenges');
test('Sprint 51 : seuls les multiples de 5 comptent, pile à l’arrivée', () => {
  const rules = rulesOf('FiftyOne', { target: 21 });
  assert.equal(run(rules, '20 20 20').score, 12);
  assert.equal(run(rules, '20 20 19').score, 0);
  assert.equal(said(rules, run(rules, '20 5')).good, true);
  const over = run(rules, '20 20 20 T20'); // 12 + 12 : trop haut, le tour s'arrête là
  assert.deepEqual([over.score, over.turns, over.darts, over.value], [12, 2, 4, null]);
  const end = run(rules, '20 20 20 20 25'); // 12 + 9 = 21, sans attendre la troisième
  assert.deepEqual([end.score, end.value], [21, 5]);
});
test('Sprint 301 : trop bas, le tour ne compte pas ; fin libre ou sur un double', () => {
  const free = rulesOf('X01', { start: 101 }), double = rulesOf('X01', { start: 101, out: 'double' });
  assert.equal(run(free, 'T20 T7 20').value, 3);
  assert.deepEqual([run(double, 'T20 T7 20').score, run(double, 'T20 T7 20').value], [101, null]);
  assert.equal(run(double, 'T20 1 D20').value, 3);
  assert.deepEqual(aim(double, run(double, 'T20 1')).way, ['D20']);
});
test('Le tour : dans l’ordre, plusieurs numéros dans le même tour', () => {
  const rules = rulesOf('RoundTheClock', { last: 10 });
  assert.equal(aim(rules, run(rules, '1 3 2')).target, 3);
  assert.equal(aim(rules, run(rules, 'T1')).target, 2); // un triple n'avance que d'un
  assert.equal(run(rules, '1 2 3 4 5 6 7 8 9 X 10').value, 11);
  const doubles = rulesOf('RoundTheClock', { ring: 'D' });
  assert.equal(aim(doubles, run(doubles, '1 D1')).target, 2);
  assert.equal(rulesOf('RoundTheClock', { ring: 'T' }).targets.at(-1), 20); // pas de triple à la bull
});
test('Cricket éclair : les triples comptent trois, une cible fermée ne prend plus rien', () => {
  const rules = rulesOf('Cricket', { size: 'short' });
  assert.deepEqual(run(rules, 'T20 20 D19').hits, [3, 2, 0]);
  assert.equal(run(rules, 'T20 T19 X T18').value, 4);
});
test('Les doubles : touché ajoute, raté retire, zéro arrête tout', () => {
  const rules = rulesOf('Bob27');
  assert.equal(run(rules, 'D1 X D1').score, 31);
  assert.equal(run(rules, '1 1 1').score, 25);
  const out = run(rules, Array(18).fill('X').join(' ')); // 27 − 2 − 4 − 6 − 8 − 10 < 0
  assert.deepEqual([out.value, out.darts], [0, 15]);
});
test('Halve It : un double, un triple, et la moitié du total quand on rate', () => {
  const rules = rulesOf('HalveIt', { rounds: 6 }); // 20, 19, double, 18, triple, bull
  assert.equal(run(rules, 'T20 X X 5 5 5').score, 30);
  assert.equal(run(rules, 'T20 X X 5 5 5 D4 BULL 4').score, 88);
  assert.equal(run(rules, 'T20 X X 5 5 5 D4 BULL 4 18 X X T3 X X 25 X X').value, 88 + 18 + 9 + 25);
  assert.equal(run(rules, 'T20 X X 5 5 5').rounds.join(), 'true,false');
});
test('Le tirage : des numéros différents, un par tour', () => {
  const rules = rulesOf('Shanghai', { count: 10 });
  assert.equal(new Set(rules.targets).size, 10);
  assert.equal(play(rules, Array(30).fill({ value: 0, ring: 'MISS' })).value, 0);
});
test('Survivant : on passe dès qu’on touche, trois ratés et c’est fini', () => {
  const rules = { ...rulesOf('Survivor'), targets: [7, 3, 19] };
  const s = run(rules, 'X 7 3');
  assert.deepEqual([s.turns, current(rules, s), aim(rules, s).target], [2, 2, 19]);
  assert.equal(run(rules, 'X 7 3 X X X').value, 2);
  assert.equal(run(rules, 'X X X').value, 0);
  assert.equal(run(rules, '7 3 19').value, 3);
});
test('Gros total et que la bull', () => {
  const total = rulesOf('Total', { turns: 5 }), bull = rulesOf('Bull', { turns: 5 });
  assert.equal(run(total, `T20 20 1 ${'X '.repeat(12)}`).value, 81);
  assert.equal(said(total, run(total, 'T20 20 1')).text, '+81');
  assert.equal(run(bull, `25 BULL 20 ${'X '.repeat(12)}`).value, 75);
});
test('Annuler la dernière fléchette, même celle qui finit : on la retire de la liste', () => {
  const rules = rulesOf('X01', { start: 101 }), all = throws('T20 T7 20');
  assert.equal(play(rules, all.slice(0, -1)).value, null);
  assert.equal(play(rules, [...all, ...throws('20')]).value, 3); // rien après la fin
});

console.log('Le sien');
test('la phrase dit ce qu’on a choisi', () => {
  const say = p => custom(p).text;
  assert.equal(say({ aim: 'close', picked: [20, 3, 25], marks: 2 }), 'Toucher le 20, le 3 et la bull deux fois chacun, avec le moins de fléchettes possible.');
  assert.equal(say({ aim: 'close', picked: [20, 19, 18, 25], ring: 'D', order: true }), 'Toucher chaque numéro du 20 au 18, et la bull, en double, dans l’ordre, avec le moins de fléchettes possible.');
  assert.equal(say({ aim: 'points', picked: [20], turns: 5 }), '5 tours pour marquer un maximum de points, uniquement sur le 20.');
  assert.equal(say({ aim: 'points', picked: WHOLE_BOARD, turns: 5, ring: 'D' }), '5 tours pour marquer un maximum de points, en double.');
  assert.equal(say({ aim: 'rounds', picked: [20, 5], miss: 'halve' }), 'Une cible par tour : le 20 et le 5. Ratée, elle coupe le total en deux.');
  assert.equal(say({ aim: 'rounds', picked: [20, 5], miss: 'out', darts: 1 }), 'Un numéro au hasard par tour, parmi le 20 et le 5, une seule fléchette à chaque fois. Raté, c’est fini.');
});
test('impossible sans numéro, ou un triple à la bull', () => {
  assert.ok(CUSTOM.missing({ picked: [], ring: 'any' }));
  assert.ok(CUSTOM.missing({ picked: [25], ring: 'T' }));
  assert.equal(CUSTOM.missing({ picked: [25], ring: 'D' }), null);
});
test('tous se finissent, avec tous leurs réglages', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lucky = (rules, s) => {
    const { target, ring, way } = aim(rules, s), one = [target].flat()[0];
    if (way) return throws(way[0])[0];
    if (random() < 0.4) return { value: 0, ring: 'MISS' };
    const value = one ?? 5, wanted = ring ?? 'S';
    return value === 25 ? { value, ring: wanted === 'D' ? 'DBULL' : 'BULL' } : { value, ring: wanted };
  };
  const every = model => model.settings.reduce((all, s) => all.flatMap(p => {
    const setting = settle(model, p).settings.find(x => x.key === s.key);
    return setting ? setting.options.map(([v]) => ({ ...p, [s.key]: v })) : [p];
  }), model === CUSTOM ? ['close', 'points', 'rounds'].map(a => ({ aim: a, picked: [20, 3, 7] })) : [{}]);
  for (const model of [...CHALLENGES, CUSTOM]) {
    for (const params of every(model)) {
      const rules = model.build(settle(model, params).values), darts = [];
      let s = play(rules, darts);
      while (s.value === null && darts.length < 3000) { darts.push(lucky(rules, s)); s = play(rules, darts); }
      assert.notEqual(s.value, null, `${model.id} ${JSON.stringify(params)}`);
      assert.ok(Number.isInteger(s.value) && s.value >= 0);
      assert.equal(typeof titleOf(model, settle(model, params).values), 'string');
      if (process.env.DUMP) console.log(`RULES ${JSON.stringify(rules)}`);
    }
  }
});
console.log(`\n${passed} tests OK`);
