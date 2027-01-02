import assert from 'node:assert/strict';

const { balanced, handTo, passTo, perPlayer, sidesOf, swapped, throwerOf, withTeams } = await import('./teams.js');
const { addHit, initialCricketState } = await import('./cricket.js');
const four = ['A', 'B', 'C', 'D'];

assert.deepEqual(sidesOf(four), [['A', 'C'], ['B', 'D']]);
// On lance à tour de rôle : un de chaque équipe, jamais deux fois le même avant les autres.
let game = withTeams(initialCricketState(['x', 'y']));
const order = [];
for (let i = 0; i < 8; i++) { order.push(throwerOf(four, game)); game = passTo(game, 1 - game.currentPlayer); }
assert.equal(order.join(''), 'ABCDABCD');
// Corriger qui lance tient pour la suite.
game = withTeams(initialCricketState(['x', 'y']));
game = handTo(game, 0, 1);
assert.equal(throwerOf(four, game), 'C');
assert.equal(throwerOf(four, handTo(game, 0, 1)), 'C');
game = passTo(passTo(game, 1), 0);
assert.equal(throwerOf(four, game), 'A');
// Un coup garde le tour, et le camp partage ses marques.
game = addHit(withTeams(initialCricketState(['x', 'y'])), 0, 0, 3);
assert.deepEqual(game.rounds, [1, 0]);
assert.deepEqual(perPlayer(four, game.marks.map(m => m[0]), true), [3, 0, 3, 0]);
assert.deepEqual(perPlayer(four, [1, 2, 3, 4], false), [1, 2, 3, 4]);
// Équilibrer : le plus fort avec le plus faible.
assert.deepEqual(sidesOf(balanced(four, { A: 10900, B: 10000, C: 10800, D: 10100 })), [['A', 'B'], ['C', 'D']]);
assert.deepEqual(sidesOf(swapped(four, 'C')), [['A', 'D'], ['B', 'C']]);
console.log('teams OK');
