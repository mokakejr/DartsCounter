// Le tour par tour, relu dans l'historique. Lancer : node src/turnLog.test.mjs
import assert from 'node:assert/strict';
import { turnsOf } from './turnLog.js';
import * as x01 from './modes/x01.js';
import * as f51 from './modes/fiftyOne.js';
import * as halve from './modes/halveIt.js';
import * as shanghai from './modes/shanghai.js';
import * as golf from './modes/golf.js';
import * as cricket from './modes/cricket.js';

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('  ✓', name); };

/** Joue comme l'écran : la table d'avant chaque coup va dans l'historique. */
function x01Game(totals) {
  let game = x01.initialX01State(['A', 'B'], 301, 'double');
  const tables = [];
  for (const total of totals) {
    tables.push({ game });
    const scored = x01.applyTurn(game, game.currentPlayer, x01.resolveTotal(game.remaining[game.currentPlayer], total));
    if (scored.winner !== null) return { tables, last: scored };
    game = x01.nextPlayer(scored);
  }
  return { tables, last: game };
}

test('301 : chaque tour, bust compris', () => {
  const { tables, last } = x01Game([180, 60, 120, 60, 1, 0]);
  assert.deepEqual(turnsOf('x01', tables, last).slice(0, 5), [[0, 180, 0], [1, 180, 60], [0, 180, 60], [1, 180, 120], [0, 181, 120]].map(t => t));
});
test('une partie reprise en route ne raconte rien', () => {
  const { tables, last } = x01Game([60, 60, 60]);
  assert.equal(turnsOf('x01', tables.slice(1), last), undefined);
  assert.equal(turnsOf('x01', [], last), undefined);
});
test('annuler retire le tour', () => {
  const { tables } = x01Game([60, 60, 60]);
  assert.deepEqual(turnsOf('x01', tables.slice(0, 2), tables[2].game), [[0, 60, 0], [1, 60, 60]]);
});
test('un état inattendu ne casse pas la fin de partie', () => {
  assert.equal(turnsOf('x01', [{}], {}), undefined);
  assert.equal(turnsOf('inconnu', [{ game: {} }], {}), undefined);
});
test('51 et Halve It : une ligne par tour', () => {
  const a = f51.initialFiftyOneState(['A', 'B']);
  const b = f51.nextPlayer(f51.scoreTurn(a, 0, 50));
  assert.deepEqual(turnsOf('fiftyOne', [{ game: a }, { game: b }], f51.scoreTurn(b, 1, 0)), [[0, 10, 0], [1, 10, 0]]);
  const h = halve.initialHalveItState(['A', 'B'], [20, 19]);
  const i = halve.scoreRound(h, 0, 40), j = halve.scoreRound(i, 1, 20), k = halve.scoreRound(j, 0, 0);
  assert.deepEqual(turnsOf('halveIt', [h, i, j].map(game => ({ game })), k), [[0, 40, 0], [1, 40, 20], [0, 20, 20]]);
});
test('Shanghai : trois fléchettes, un seul tour', () => {
  const a = shanghai.initialShanghaiState(['A', 'B'], [1, 2]);
  const b = shanghai.addScore(a, 0, 0, 5), c = shanghai.addScore(b, 1, 0, 0), d = shanghai.addScore(c, 0, 1, 4);
  const local = [a, a, a, a, b, b, b, b, c, c, c, c].map(game => ({ game }));
  const remote = [a, a, a, b, b, b, c, c, c].map(game => ({ game }));
  for (const tables of [local, remote]) assert.deepEqual(turnsOf('shanghai', tables, d), [[0, 5, 0], [1, 5, 0], [0, 9, 0]]);
});
test('Cricket, vue boutons : le tour passe à la 3ᵉ fléchette', () => {
  const a = cricket.initialCricketState(['A', 'B']);
  const b = cricket.addHit(a, 0, 0, 3), c = cricket.addHit(b, 0, 0, 1);
  const d = cricket.nextPlayer(c); // la 3ᵉ est ratée
  const e = cricket.addHit(d, 1, 1, 3);
  const tables = [[a, 0], [b, 1], [c, 2], [d, 0]].map(([game, dartsUsed]) => ({ game, dartsUsed }));
  assert.deepEqual(turnsOf('cricket', tables, e), [[0, 20, 0], [1, 20, 0]]);
});
test('Cricket, vue tableau : la case touchée dit qui joue', () => {
  const a = cricket.initialCricketState(['A', 'B']);
  const b = { ...cricket.addHit(a, 1, 0, 1), currentPlayer: 1 }; // B touche sans que A ait joué
  const c = { ...cricket.addHit(b, 0, 1, 1), currentPlayer: 0 };
  assert.deepEqual(turnsOf('cricket', [{ game: a, dartsUsed: 0 }, { game: b, dartsUsed: 1 }], c).map(t => t[0]), [1, 0]);
});
test('Golf : l’écart au par après chaque trou', () => {
  const a = golf.initialGolfState(['A', 'B'], 9);
  const b = golf.playHole(a, [0, 2]), c = golf.playHole(b, [0]);
  const tables = [a, a, a, b, b].map(game => ({ game }));
  assert.deepEqual(turnsOf('golf', tables, c), [[0, -1, 0], [1, -1, 2]]);
});
console.log(`${passed} tests OK`);
