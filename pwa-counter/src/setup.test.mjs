import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
const { loadSetup, rememberGame, saveSetup, settingsOf } = await import('./setup.js');
const { gameOf, gamesFor } = await import('./modes/catalog.js');
const four = ['Ana', 'Bob', 'Cyd', 'Dan'];

assert.deepEqual(loadSetup().players, []);
store.set('dartsLastGame', JSON.stringify({ players: four, isCasual: true, playedAt: 1 }));
assert.deepEqual([loadSetup().players, loadSetup().isCasual], [four, true], 'première ouverture : la dernière partie');

rememberGame({ mode: 'cricket', players: four, variant: 'cutthroat', lives: 3, isCasual: true });
assert.deepEqual(loadSetup().players, four, 'la table reste');
assert.equal(settingsOf(loadSetup(), gameOf('cricket')).variant, 'cutthroat');
assert.equal(settingsOf(loadSetup(), gameOf('superCricket')).variant, 'normal', 'chaque jeu a ses réglages');

saveSetup({ ...loadSetup(), isCasual: false });
rememberGame({ mode: 'killer', players: four, variant: 'double', lives: 5, isCasual: true });
assert.equal(loadSetup().isCasual, false, 'un Killer ne fait pas passer la suite en amical');
assert.deepEqual(settingsOf(loadSetup(), gameOf('killer')), { variant: 'double', lives: 5 });

rememberGame({ mode: 'x301', players: four, variant: 'single' });
assert.deepEqual(settingsOf(loadSetup(), gameOf('x501')), { start: 'x301', variant: 'single', lives: 3 });
rememberGame({ mode: 'mexicain', players: four, variant: 'normal' });
assert.deepEqual(settingsOf(loadSetup(), gameOf('mexicain')), { lives: 3 }, 'pas de variante inventée');

assert.ok(gamesFor(4).every(g => !g.solo) && gamesFor(4).length === 12, 'à plusieurs, pas de solo');
assert.deepEqual([gamesFor(1).slice(0, 3).map(g => g.id), gamesFor(1).length], [['x501', 'bob27', 'roundTheClock'], 14], 'seul, ce qui se joue seul d’abord');
assert.deepEqual([gamesFor(0)[0].id, gamesFor(0).length], ['cricket', 14]);
rememberGame({ mode: 'x501', players: ['Ana'], variant: 'double', isCasual: true });
assert.equal(loadSetup().isCasual, false, 'un 501 seul ne fait pas passer la suite en amical');
saveSetup({ ...loadSetup(), players: four });

store.set('dartsSetup', '{cassé');
assert.deepEqual(loadSetup().players, four, 'mémoire illisible : on repart de la dernière partie');
console.log('setup.test.mjs OK');
