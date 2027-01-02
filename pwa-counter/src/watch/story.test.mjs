// L'histoire du match vue des gradins. Lancer : node src/watch/story.test.mjs
import assert from 'node:assert/strict';
import {
  applyEvent, betTarget, createStory, crowdAwards, crowdTable, formOf, leaderOf, nextPlayer, ranking, readTurn, roundOf, PAYOUT, BET_LOSS,
} from './story.js';
import { MEX_LIVES } from '../modes/mexicain.js';
import { comment, taunts } from './commentary.js';

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('  ✓', name); };

const LABELS = ['20', '19', '18', '17', '16', '15', 'BULL'];
const empty = () => [Array(7).fill(0), Array(7).fill(0)];
const cricket = (log = [], over = {}) => createStory({
  mode: 'Cricket', players: ['Ana', 'Bob'], scores: { Ana: 0, Bob: 0 }, turn_player: 'Ana', log, ...over,
});
const board = (marks, scores, hit) => ({
  event: 'SCORE_UPDATED', scores, detail: { kind: 'cricket', labels: LABELS, marks }, ...(hit && { hit }),
});
const turnTo = player => ({ event: 'TURN_CHANGED', player, player_id: player });
const moment = (kind, player) => ({ event: 'MOMENT', kind, player });
const bet = (sender_id, choice) => ({ event: 'BET', sender_id, choice });
const play = (story, ...events) => events.reduce(applyEvent, story);

const m = (i, t, n, base = empty()) => base.map((row, p) => row.map((v, k) => (p === i && k === t ? n : v)));

console.log('Cricket');
const opening = [
  board(empty(), { Ana: 0, Bob: 0 }), turnTo('Ana'), // le compteur se présente
  board(m(0, 0, 3), { Ana: 0, Bob: 0 }, { label: '20', n: 3 }),
  board(m(0, 0, 3), { Ana: 20, Bob: 0 }, { label: '20', n: 1 }),
  moment('miss', 'Ana'),
  turnTo('Bob'),
];
test('un tour : touches, fermeture, prise de tête', () => {
  const s = cricket(opening);
  assert.equal(s.turns.length, 1);
  const r = readTurn(s, s.turns[0]);
  assert.deepEqual([r.value, r.level, r.points], [4, 2, 20]);
  assert.deepEqual(r.facts, [{ type: 'close', labels: ['20'] }, { type: 'lead' }]);
  assert.equal(formOf(s, 'Ana').misses, 1);
  assert.equal(leaderOf(s), 'Ana');
  assert.equal(s.turn.player, 'Bob');
});
test('tableau sans SUIVANT : toucher la case d’un autre ouvre son tour', () => {
  const ana = m(0, 0, 3);
  let s = play(cricket(opening.slice(0, 4)), // Ana : 4 touches, Bob joue sans qu'on valide
    board(m(1, 1, 1, ana), { Ana: 20, Bob: 0 }, { player: 'Bob', label: '19', n: 1 }), turnTo('Bob'));
  assert.deepEqual([s.turns.length, s.turn.player, s.turn.hits.length], [1, 'Bob', 1]);
  assert.equal(readTurn(s, s.turns[0]).points, 20);
  assert.equal(readTurn(s, s.turn).value, 1);
  // Annuler rend la main à Ana sans lui prendre une touche.
  s = play(s, { ...moment('undo', 'Ana'), hits: 2 }, board(ana, { Ana: 20, Bob: 0 }), turnTo('Ana'));
  assert.deepEqual([s.turns.length, s.turn.player, s.turn.hits.length], [0, 'Ana', 2]);
});
test('vue boutons : annuler la 3ᵉ fléchette, qui avait clos le tour', () => {
  let s = play(cricket(opening), { ...moment('undo', 'Ana'), hits: 2 });
  assert.deepEqual([s.turns.length, s.turn.player, s.turn.hits.length], [0, 'Ana', 2]);
});
test('annuler dans le tour, puis revenir au tour d’avant', () => {
  let s = play(cricket(opening), moment('miss', 'Bob'), moment('undo', 'Bob'));
  assert.equal(s.turn.hits.length, 0);
  s = play(s, moment('undo', 'Ana'), board(m(0, 0, 3), { Ana: 20, Bob: 0 }), turnTo('Ana'));
  assert.deepEqual([s.turns.length, s.turn.player, s.turn.hits.length], [0, 'Ana', 3]);
  s = play(s, moment('undo', 'Ana'), moment('undo', 'Ana'), board(m(0, 0, 3), { Ana: 0, Bob: 0 }));
  assert.deepEqual(s.turn.hits, [{ label: '20', n: 3 }]);
});
test('deux tours blancs de suite ne passent pas pour une annulation', () => {
  const s = play(cricket(opening), turnTo('Ana'), turnTo('Bob'));
  assert.equal(s.turns.length, 3);
  assert.equal(readTurn(s, s.turns[1]).level, 0);
  assert.equal(roundOf(s), 2);
});
test('ancien compteur sans `hit` : la touche se lit dans les marques', () => {
  const s = cricket([board(m(0, 2, 2), { Ana: 0, Bob: 0 })]);
  assert.deepEqual(s.turn.hits, [{ label: '18', n: 2 }]);
});
test('le dernier coup arrive après MATCH_FINISHED et compte quand même', () => {
  const s = play(cricket(opening), { event: 'MATCH_FINISHED', winner: 'Bob' }, board(m(1, 6, 3), { Ana: 20, Bob: 50 }, { label: 'BULL', n: 3 }));
  assert.equal(formOf(s, 'Bob').best, 3);
  assert.equal(ranking(s)[0].name, 'Bob');
});
test('cut throat : le moins de points mène', () => {
  const s = cricket([board(m(0, 0, 3), { Ana: 0, Bob: 40 }, { label: '20', n: 3 })], { variant: 'cutthroat' });
  assert.equal(leaderOf(s), 'Ana');
});
test('serveur sans journal : on part du snapshot', () => {
  const s = createStory({
    mode: 'Cricket', players: ['Ana', 'Bob'], scores: { Ana: 60, Bob: 0 }, turn_player: 'Bob',
    detail: { kind: 'cricket', labels: LABELS, marks: m(0, 0, 3) },
  });
  assert.deepEqual([s.turn.player, s.scores.Ana, leaderOf(s)], ['Bob', 60, 'Ana']);
});

console.log('Autres jeux');
const dart = (player, multiplier, zone) => ({ event: 'DART_THROWN', player_id: player, score_hit: { multiplier, zone } });
test('501 : points du tour, dépassement', () => {
  let s = createStory({
    mode: '501', players: ['Ana', 'Bob'], scores: { Ana: 0, Bob: 0 }, turn_player: 'Ana',
    log: [dart('Ana', 3, 20), dart('Ana', 1, 25), { event: 'SCORE_UPDATED', scores: { Ana: 416, Bob: 501 } }, turnTo('Bob')],
  });
  assert.deepEqual(s.turns[0].hits.map(h => h.label), ['T20', 'BULL']);
  assert.deepEqual([readTurn(s, s.turns[0]).value, readTurn(s, s.turns[0]).level], [85, 2]);
  assert.deepEqual([leaderOf(s), s.scores.Bob], ['Ana', 501]);
  s = play(s, dart('Bob', 3, 20), { event: 'SCORE_UPDATED', scores: { Ana: 416, Bob: 501 } }, turnTo('Ana'));
  assert.ok(readTurn(s, s.turns[1]).facts.some(f => f.type === 'bust'));
});
test('Mexicain : vie perdue, puis élimination', () => {
  const lives = (Ana, Bob) => ({ event: 'SCORE_UPDATED', scores: { Ana, Bob }, detail: { kind: 'mexicain' } });
  const s = createStory({
    mode: 'Mexicain', players: ['Ana', 'Bob'], scores: { Ana: 0, Bob: 0 }, turn_player: 'Ana',
    log: [dart('Ana', 3, 7), lives(MEX_LIVES, 1), turnTo('Bob'), dart('Bob', 0, 0), lives(MEX_LIVES, 0), turnTo('Ana')],
  });
  assert.deepEqual(readTurn(s, s.turns[0]).facts[0], { type: 'life', name: 'Bob', left: 1 });
  assert.deepEqual(readTurn(s, s.turns[1]).facts, [{ type: 'out', name: 'Bob' }]);
});
test('Golf : la dernière fléchette compte, le moins de coups mène', () => {
  const s = createStory({
    mode: 'Golf', players: ['Ana', 'Bob'], scores: { Ana: 0, Bob: 0 }, turn_player: 'Ana',
    log: [dart('Ana', 3, 1), dart('Ana', 0, 1), { event: 'SCORE_UPDATED', scores: { Ana: 5, Bob: 0 }, detail: { kind: 'golf' } }, turnTo('Bob'),
      dart('Bob', 2, 1), { event: 'SCORE_UPDATED', scores: { Ana: 5, Bob: 2 }, detail: { kind: 'golf' } }, turnTo('Ana')],
  });
  assert.deepEqual(s.turns.map(t => readTurn(s, t).level), [0, 2]);
  assert.equal(leaderOf(s), 'Bob');
  // Ana a un trou d’avance : autant de coups que Bob, mais trois sous le par.
  const ahead = { ...s, scores: { Ana: 3, Bob: 3 }, detail: { kind: 'golf', card: [[1, 2], [3, null]] } };
  assert.equal(leaderOf(ahead), 'Ana');
});
test('Handicap : chacun part de son score', () => {
  const match = { mode: 'Handicap', players: ['Ana', 'Bob'], scores: { Ana: 0, Bob: 0 }, turn_player: 'Bob', options: { starts: [301, 221] } };
  const s = createStory({ ...match, log: [dart('Bob', 3, 20), { event: 'SCORE_UPDATED', scores: { Ana: 301, Bob: 161 }, detail: { kind: 'x01', start: 301, starts: [301, 221] } }, turnTo('Ana')] });
  assert.deepEqual([s.kind, createStory(match).scores], ['x01', { Ana: 301, Bob: 221 }]);
  assert.equal(readTurn(s, s.turns[0]).value, 60);
});

test('Patate chaude et Roi : le tour vaut ses fléchettes, pas le score du match', () => {
  const dart = (player, multiplier, zone) => ({ event: 'DART_THROWN', player, score_hit: { multiplier, zone } });
  let s = createStory({ mode: 'Patate chaude', players: ['Ana', 'Bob', 'Cleo'], scores: {}, options: { lives: 2 }, turn_player: 'Ana', log: [] });
  s = play(s, dart('Ana', 3, 20), dart('Ana', 0, 20), { event: 'SCORE_UPDATED', scores: { Ana: 2, Bob: 2, Cleo: 2 }, detail: { kind: 'patate', toBeat: 60 } }, turnTo('Bob'),
    dart('Bob', 1, 20), { event: 'SCORE_UPDATED', scores: { Ana: 2, Bob: 1, Cleo: 2 }, detail: { kind: 'patate', toBeat: 20 } }, turnTo('Cleo'));
  const [a, b] = s.turns.map(t => readTurn(s, t));
  assert.deepEqual([a.value, a.level, b.value, b.level, b.facts[0]], [60, 2, 20, 0, { type: 'life', name: 'Bob', left: 1 }]);
  let r = createStory({ mode: 'Roi de la cible', players: ['Ana', 'Bob', 'Cleo'], scores: {}, turn_player: 'Ana', log: [] });
  assert.equal(nextPlayer(r), 'Cleo');
  r = play(r, { event: 'SCORE_UPDATED', scores: { Ana: 0, Bob: 0, Cleo: 0 }, detail: { kind: 'roi', king: 'Cleo', then: 'Bob', toBeat: 45, target: 7 } }, turnTo('Cleo'));
  assert.equal(nextPlayer(r), 'Bob');
});

console.log('Gradins');
test('un pari par tour ; après la première fléchette, on parie sur le suivant', () => {
  let s = play(cricket(), bet('Zoé', '2'), bet('Zoé', '0'), bet('Max', '9'));
  assert.deepEqual(s.turn.bets, { Zoé: 2 });
  s = play(s, moment('miss', 'Ana'));
  assert.deepEqual([betTarget(s).now, betTarget(s).player], [false, 'Bob']);
  s = play(s, bet('Max', '0'), bet('Max', '1'));
  assert.deepEqual([s.turn.bets, betTarget(s).bets], [{ Zoé: 2 }, { Max: 0 }]);
  s = play(s, turnTo('Bob'));
  assert.deepEqual([s.turn.player, s.turn.bets, s.nextBets], ['Bob', { Max: 0 }, null]);
  // Annuler rend le pari à prendre sur le tour suivant, tel quel.
  assert.deepEqual(betTarget(play(s, { ...moment('undo', 'Ana'), hits: 1 })).bets, { Max: 0 });
});
test('tableau : celui qui rate tout a quand même son tour, et ses paris', () => {
  const none = () => [0, 0, 0].map(() => Array(7).fill(0));
  const hit = (player, i, t, base) => board(m(i, t, 1, base), { Ana: 0, Bob: 0, Cyd: 0 }, { player, label: LABELS[t], n: 1 });
  const three = { players: ['Ana', 'Bob', 'Cyd'], scores: { Ana: 0, Bob: 0, Cyd: 0 } };
  let s = play(cricket([], three), hit('Ana', 0, 0, none()), bet('Zoé', '0'), hit('Cyd', 2, 1, m(0, 0, 1, none())), turnTo('Cyd'));
  assert.deepEqual(s.turns.map(t => t.player), ['Ana', 'Bob']);
  assert.equal(readTurn(s, s.turns[1]).level, 0);
  assert.equal(crowdTable(s)[0].jetons, PAYOUT[0]);
  s = play(s, { ...moment('undo', 'Ana'), hits: 1 });
  assert.deepEqual([s.turns.length, s.turn.player, s.nextBets.player], [0, 'Ana', 'Bob']);
});
test('jetons : gain, perte, série, et annulation du tour', () => {
  let s = play(cricket(), bet('Zoé', '2'), bet('Max', '0'), ...opening);
  const [first, last] = crowdTable(s, ['Zoé', 'Max']);
  assert.deepEqual([first.name, first.jetons, first.streak], ['Zoé', PAYOUT[2], 1]);
  assert.deepEqual([last.name, last.jetons], ['Max', -BET_LOSS]);
  s = play(s, moment('undo', 'Ana'));
  assert.deepEqual(crowdTable(s, ['Zoé']).map(f => f.jetons), [0]);
});
test('soutenir le gagnant : plus tôt = plus de jetons ; retourner sa veste se voit', () => {
  const side = (sender_id, to) => ({ event: 'SIDE', sender_id, side: to });
  const s = play(
    cricket(), side('Zoé', 'Ana'), side('Max', 'Bob'), ...opening, side('Max', 'Ana'), { event: 'MATCH_FINISHED', winner: 'Ana' },
  );
  const jetons = Object.fromEntries(crowdTable(s).map(f => [f.name, f.jetons]));
  assert.ok(jetons.Zoé > jetons.Max && jetons.Max > 0);
  assert.deepEqual(s.turn.flips, [{ name: 'Max', from: 'Bob', to: 'Ana' }]);
  const awards = crowdAwards(s, { Zoé: { messages: 1 }, Max: { messages: 9 }, Ida: { throws: 4 } });
  assert.deepEqual(awards.map(a => [a.id, a.name]), [['oracle', 'Zoé'], ['girouette', 'Max'], ['maraicher', 'Ida']]);
});

console.log('Commentaires');
test('même tour = même phrase, élision comprise', () => {
  const s = cricket(opening);
  const read = readTurn(s, s.turns[0]);
  assert.equal(comment(s.turns[0], read), comment(s.turns[0], read));
  for (let id = 0; id < 60; id++) {
    for (const level of [0, 1, 2]) {
      const line = comment({ id, player: 'Ana' }, { level, facts: [] });
      assert.ok(!/[{}]|de Ana/.test(line), line);
    }
  }
});
test('les vannes tiennent dans la limite du chat', () => {
  for (let k = 0; k < 12; k++) {
    for (const level of [0, 1, 2]) {
      const list = taunts('Marie-Charlotte', level, k);
      assert.ok(list.length >= 3);
      list.forEach(line => assert.ok(line.length <= 60 && !/[{}]/.test(line), line));
    }
  }
});

console.log(`${passed} tests OK ✅`);
