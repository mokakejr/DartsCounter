// Tests de parité des modèles portés. Lancer : node pwa-dashboard/src/play/models/models.test.mjs
import assert from 'node:assert/strict';
import * as cricket from './cricket.js';
import * as sc from './superCricket.js';
import * as shanghai from './shanghai.js';
import * as shanghaiVariants from './shanghaiVariants.js';
import * as f51 from './fiftyOne.js';
import * as killer from './killer.js';
import * as halveIt from './halveIt.js';
import * as ghost from './ghost.js';
import * as patate from './patate.js';
import * as roi from './roi.js';
import * as golf from './golf.js';
import * as handicap from './handicap.js';
import * as x01 from './x01.js';
import * as mex from './mexicain.js';

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('  ✓', name); };

console.log('Cricket');
test('marques 1/2/3 = fermé, pas de points avant la 4e', () => {
  let s = cricket.initialCricketState(['A', 'B']);
  s = cricket.addHit(s, 0, 0, 3); // A ferme le 20 (3 marques)
  assert.equal(s.points[0], 0);
  assert.equal(cricket.isClosed(s, 0, 0), true);
});
test('NORMAL : marques au-delà de 3 scorent si un adversaire est ouvert', () => {
  let s = cricket.initialCricketState(['A', 'B']);
  s = cricket.addHit(s, 0, 0, 4); // 3 ferment + 1 scorante × 20
  assert.equal(s.points[0], 20);
});
test('NORMAL : pas de points si la cible est globalement fermée', () => {
  let s = cricket.initialCricketState(['A', 'B']);
  s = cricket.addHit(s, 0, 0, 3);
  s = cricket.addHit(s, 1, 0, 3); // les deux ont fermé le 20
  s = cricket.addHit(s, 0, 0, 1); // marque scorante mais cible globalement fermée
  assert.equal(s.points[0], 0);
});
test('CUT_THROAT : les points vont aux adversaires ouverts', () => {
  let s = cricket.initialCricketState(['A', 'B', 'C'], cricket.CRICKET_MODE.CUT_THROAT);
  s = cricket.addHit(s, 0, 0, 4); // B et C ouverts → +20 chacun
  assert.equal(s.points[1], 20);
  assert.equal(s.points[2], 20);
  assert.equal(s.points[0], 0);
});
test('NORMAL : victoire = tout fermé + score le plus haut', () => {
  let s = cricket.initialCricketState(['A', 'B']);
  for (let t = 0; t < cricket.CRICKET_TARGETS.length; t++) s = cricket.addHit(s, 0, t, 3);
  assert.equal(s.winner, 0);
});

console.log('Super Cricket');
test('scoring spécial (BED) attribué en NORMAL si adversaire ouvert', () => {
  let s = sc.initialSuperCricketState(['A', 'B']);
  s = sc.addSpecialScoring(s, 0, sc.SC_IDX_BED, 60); // triple 20
  assert.equal(s.points[0], 60);
});
test('scoring spécial CUT_THROAT va aux adversaires', () => {
  let s = sc.initialSuperCricketState(['A', 'B'], sc.SC_MODE.CUT_THROAT);
  s = sc.addSpecialScoring(s, 0, sc.SC_IDX_TRIPLE, 30);
  assert.equal(s.points[1], 30);
  assert.equal(s.points[0], 0);
});

console.log('Shanghai');
const CLASSIC_TARGETS = [1, 2, 3, 4, 5, 6, 7];
test('isInstantWin détecte simple+double+triple sur une cible normale', () => {
  assert.equal(shanghai.isInstantWin([1, 2, 3], 5), true);
  assert.equal(shanghai.isInstantWin([3, 2, 1], 5), true);
  assert.equal(shanghai.isInstantWin([1, 1, 3], 5), false);
});
test('isInstantWin sur un round BULL exige 3 doubles (pas de triple bull)', () => {
  assert.equal(shanghai.isInstantWin([2, 2, 2], shanghai.BULL), true);
  assert.equal(shanghai.isInstantWin([1, 2, 3], shanghai.BULL), false); // pas de triple bull possible
  assert.equal(shanghai.isInstantWin([2, 2, 1], shanghai.BULL), false);
});
test('fléchettes lancées : trois par tour joué', () => {
  let s = shanghai.initialShanghaiState(['A', 'B'], CLASSIC_TARGETS);
  s = shanghai.addScore(s, 0, 0, 1, false);
  assert.deepEqual(shanghai.dartsThrown(shanghai.addScore(s, 1, 0, 6, true)), [3, 3]);
  while (!s.finished) s = shanghai.addScore(s, s.currentPlayer, s.currentRound, 0, false);
  assert.deepEqual(shanghai.dartsThrown(s), [21, 21]);
});

test('Shanghai → victoire immédiate', () => {
  let s = shanghai.initialShanghaiState(['A', 'B'], CLASSIC_TARGETS);
  s = shanghai.addScore(s, 0, 0, 6, true);
  assert.equal(s.finished, true);
  assert.equal(shanghai.leader(s), 0);
});
test('progression rounds + leader au plus haut total', () => {
  let s = shanghai.initialShanghaiState(['A', 'B'], CLASSIC_TARGETS);
  // round 0 : A marque 3, B marque 0 → passe au round 1
  s = shanghai.addScore(s, 0, 0, 3);
  assert.equal(s.currentPlayer, 1);
  assert.equal(s.currentRound, 0);
  s = shanghai.addScore(s, 1, 0, 0);
  assert.equal(s.currentRound, 1);
  assert.equal(s.currentPlayer, 0);
});
test('nombre de rounds dérivé de targets.length (pas une constante fixe)', () => {
  let s = shanghai.initialShanghaiState(['A'], shanghaiVariants.bullTargets());
  for (let i = 0; i < 21; i++) s = shanghai.addScore(s, 0, i, 1);
  assert.equal(s.finished, true);
});

console.log('Shanghai variants — génération des cibles');
test('bullTargets : 1 à 20 puis bull, dans l’ordre, 21 cibles', () => {
  const t = shanghaiVariants.bullTargets();
  assert.equal(t.length, 21);
  assert.deepEqual(t.slice(0, 20), Array.from({ length: 20 }, (_, i) => i + 1));
  assert.equal(t[20], shanghai.BULL);
});
test('randomTargets : 7 valeurs distinctes de {1..20, BULL}, triées', () => {
  const pool = new Set([...Array.from({ length: 20 }, (_, i) => i + 1), shanghai.BULL]);
  for (let i = 0; i < 20; i++) {
    const t = shanghaiVariants.randomTargets();
    assert.equal(t.length, 7);
    assert.equal(new Set(t).size, 7); // pas de doublon
    t.forEach(v => assert.equal(pool.has(v), true));
    const sorted = [...t].sort((a, b) => a - b);
    assert.deepEqual(t, sorted); // toujours croissant
  }
});
test('randomTargets : le bull, s’il est tiré, trie en dernier', () => {
  // Force un tirage suffisamment de fois pour voir le bull apparaître au moins une fois.
  let sawBullLast = false;
  for (let i = 0; i < 200 && !sawBullLast; i++) {
    const t = shanghaiVariants.randomTargets();
    if (t.includes(shanghai.BULL)) sawBullLast = t[t.length - 1] === shanghai.BULL;
  }
  assert.equal(sawBullLast, true);
});
test('crazyTargets : 7 valeurs distinctes de {1..20, BULL}, ordre non trié (au moins une fois sur N essais)', () => {
  const pool = new Set([...Array.from({ length: 20 }, (_, i) => i + 1), shanghai.BULL]);
  let sawUnsorted = false;
  for (let i = 0; i < 50 && !sawUnsorted; i++) {
    const t = shanghaiVariants.crazyTargets();
    assert.equal(t.length, 7);
    assert.equal(new Set(t).size, 7);
    t.forEach(v => assert.equal(pool.has(v), true));
    const sorted = [...t].sort((a, b) => a - b);
    if (JSON.stringify(t) !== JSON.stringify(sorted)) sawUnsorted = true;
  }
  assert.equal(sawUnsorted, true);
});

console.log('51');
test('marque uniquement si divisible par 5', () => {
  let s = f51.initialFiftyOneState(['A']);
  s = f51.scoreTurn(s, 0, 27); // non divisible → rien
  assert.equal(s.fives[0], 0);
  s = f51.scoreTurn(s, 0, 25, 1); // +5 cinqs
  assert.deepEqual(s.darts, [4]); // un tour plein, puis une seule fléchette
  assert.equal(s.fives[0], 5);
});
test('closingNumbers : dernière fléchette → multiple de 5 sans bust', () => {
  assert.deepEqual(f51.closingNumbers(37, 0), [3, 8, 13, 18]);
  assert.deepEqual(f51.closingNumbers(20, 0), [5, 10, 15, 20, 25]);
  assert.deepEqual(f51.closingNumbers(37, 42), [3, 8]); // 13 → 10 cinqs, 52 = bust
});
test('bust si dépasse 51', () => {
  let s = f51.initialFiftyOneState(['A']);
  s = f51.scoreTurn(s, 0, 250 * 0 + 50 * 5); // 250 -> 50 cinqs
  assert.equal(s.fives[0], 50);
  s = f51.scoreTurn(s, 0, 10); // +2 → 52 > 51 → bust, reste 50
  assert.equal(s.fives[0], 50);
  s = f51.scoreTurn(s, 0, 5); // +1 → 51 exact → victoire
  assert.equal(s.fives[0], 51);
  assert.equal(s.winner, 0);
});

console.log('Killer');
test('canTarget : soi-même toujours ciblable, adversaire seulement une fois killer', () => {
  const s = killer.initialKillerState(['A', 'B'], [5, 10], 3);
  assert.equal(killer.canTarget(s, 0, 0), true);
  assert.equal(killer.canTarget(s, 0, 1), false);
});
test('toucher son propre numéro devient killer (sans perdre de vie)', () => {
  const s0 = killer.initialKillerState(['A', 'B'], [5, 10], 3);
  const s1 = killer.playDart(s0, 0);
  assert.equal(s1.players[0].isKiller, true);
  assert.equal(s1.players[0].lives, 3);
  assert.equal(s1.currentPlayer, 0); // même tour, 1er des 3 fléchettes
  assert.equal(s1.dartsThisTurn, 1);
});
test('une fois killer, toucher un adversaire lui retire une vie', () => {
  let s = killer.initialKillerState(['A', 'B'], [5, 10], 3);
  s = killer.playDart(s, 0); // A devient killer
  s = killer.playDart(s, 1); // A touche B
  assert.equal(s.players[1].lives, 2);
});
test('attaquer avant d\'être killer n\'a aucun effet (mais consomme la fléchette)', () => {
  let s = killer.initialKillerState(['A', 'B'], [5, 10], 3);
  s = killer.playDart(s, 1); // A pas encore killer, cible B
  assert.equal(s.players[1].lives, 3); // inchangé
  assert.equal(s.dartsThisTurn, 1); // la fléchette est quand même comptée
});
test('re-toucher son propre numéro une fois killer = self-kill', () => {
  let s = killer.initialKillerState(['A', 'B'], [5, 10], 1);
  s = killer.playDart(s, 0); // A devient killer (1 vie, pas éliminé)
  assert.equal(s.players[0].eliminated, false);
  s = killer.playDart(s, 0); // self-kill : 1 -> 0 vies
  assert.equal(s.players[0].eliminated, true);
  assert.deepEqual(s.eliminationOrder, ['A']);
  // il ne reste que B -> partie terminée, B gagne
  assert.equal(s.finished, true);
  assert.equal(s.winner, 'B');
});
test('le tour saute les joueurs éliminés', () => {
  let s = killer.initialKillerState(['A', 'B', 'C'], [1, 2, 3], 1);
  s = killer.playDart(s, 0); // A devient killer
  s = killer.playDart(s, 1); // B éliminé (1 vie)
  s = killer.playDart(s, null); // 3e fléchette : manqué, fin du tour de A
  assert.equal(s.dartsThisTurn, 0);
  assert.equal(s.currentPlayer, 2); // saute B (éliminé), tombe sur C
});
test('eliminationScores : gagnant = N, premier éliminé = 1', () => {
  const s = { players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], eliminationOrder: ['B', 'C'], winner: 'A' };
  assert.deepEqual(killer.eliminationScores(s), [3, 1, 2]);
});

console.log('Halve It');
test('0 point divise le score courant par 2, arrondi vers le bas', () => {
  let s = halveIt.initialHalveItState(['A'], [20, 19]);
  s = halveIt.scoreRound(s, 0, 55);
  assert.equal(s.scores[0], 55);
  assert.equal(s.finished, false);
  s = halveIt.scoreRound(s, 0, 0); // floor(55/2) = 27
  assert.equal(s.scores[0], 27);
  assert.equal(s.finished, true);
});
test('progression des rounds/joueurs + leader au score le plus haut', () => {
  let s = halveIt.initialHalveItState(['A', 'B'], [20, 19]);
  s = halveIt.scoreRound(s, 0, 10);
  assert.equal(s.currentPlayer, 1);
  assert.equal(s.currentRound, 0);
  s = halveIt.scoreRound(s, 1, 20);
  assert.equal(s.currentPlayer, 0);
  assert.equal(s.currentRound, 1);
  s = halveIt.scoreRound(s, 0, 5); // A: 10+5=15
  s = halveIt.scoreRound(s, 1, 0); // B: floor(20/2)=10
  assert.equal(s.finished, true);
  assert.deepEqual(s.scores, [15, 10]);
  assert.equal(halveIt.leader(s), 0);
});
test('égalité -> pas de leader', () => {
  let s = halveIt.initialHalveItState(['A', 'B'], [20]);
  s = halveIt.scoreRound(s, 0, 10);
  s = halveIt.scoreRound(s, 1, 10);
  assert.equal(s.finished, true);
  assert.equal(halveIt.leader(s), null);
});
test('séquences standard (9) et courte (6)', () => {
  assert.equal(halveIt.HALVEIT_SEQUENCES.standard.length, 9);
  assert.equal(halveIt.HALVEIT_SEQUENCES.short.length, 6);
});
test('roundLabel', () => {
  assert.equal(halveIt.roundLabel(20), '20');
  assert.equal(halveIt.roundLabel('doubles'), 'DOUBLES');
  assert.equal(halveIt.roundLabel('triples'), 'TRIPLES');
  assert.equal(halveIt.roundLabel('bull'), 'BULL');
});

console.log('301 / 501');
const S = v => ({ value: v, ring: 'S' });
const D = v => ({ value: v, ring: 'D' });
const T = v => ({ value: v, ring: 'T' });
const DBULL = { value: 25, ring: 'DBULL' };
test('départ à 301 ou 501 pour chaque joueur', () => {
  assert.deepEqual(x01.initialX01State(['A', 'B'], 301).remaining, [301, 301]);
  assert.deepEqual(x01.initialX01State(['A'], 501).remaining, [501]);
});
test('tour normal : le reste descend', () => {
  const r = x01.resolveDarts(501, [T(20), T(20), T(20)]);
  assert.equal(r.status, 'open');
  assert.equal(r.remaining, 321);
  assert.equal(r.scored, 180);
});
test('bust sous zéro : le score revient au début du tour', () => {
  let s = x01.initialX01State(['A', 'B'], 301);
  s = { ...s, remaining: [40, 301] };
  const r = x01.resolveDarts(40, [S(20), T(20)]);
  assert.equal(r.status, 'bust');
  assert.equal(r.dartsUsed, 2);
  s = x01.applyTurn(s, 0, r);
  assert.equal(s.remaining[0], 40);
  assert.equal(s.lastTurn[0], 'BUST');
  assert.equal(s.darts[0], 2);
  assert.equal(s.winner, null);
});
test('double out : finir sur un simple = bust, laisser 1 = bust', () => {
  assert.equal(x01.resolveDarts(40, [S(20), S(20)]).status, 'bust');
  assert.equal(x01.resolveDarts(41, [D(20)]).status, 'bust');
});
test('double out : checkout sur double ou bull', () => {
  const r = x01.resolveDarts(100, [T(20), D(20)]);
  assert.equal(r.status, 'checkout');
  assert.equal(r.dartsUsed, 2);
  assert.equal(x01.resolveDarts(50, [DBULL]).status, 'checkout');
});
test('simple out : n\'importe quelle fléchette finit, 1 est jouable', () => {
  assert.equal(x01.resolveDarts(40, [S(20), S(20)], 'single').status, 'checkout');
  assert.equal(x01.resolveDarts(41, [D(20)], 'single').status, 'open');
});
test('saisie clavier : bust, checkout faisable, checkout impossible', () => {
  assert.equal(x01.resolveTotal(60, 61).status, 'bust');
  assert.equal(x01.resolveTotal(60, 59).status, 'bust'); // laisse 1
  assert.equal(x01.resolveTotal(170, 170).status, 'checkout');
  assert.equal(x01.resolveTotal(169, 169).status, 'bust'); // pas de finition en 169
  assert.equal(x01.resolveTotal(169, 169, 'single').status, 'bust');
  assert.equal(x01.resolveTotal(180, 180, 'single').status, 'checkout');
});
test('victoire + points marqués envoyés au backend', () => {
  let s = x01.initialX01State(['A', 'B'], 301);
  s = { ...s, remaining: [32, 120] };
  s = x01.applyTurn(s, 0, x01.resolveDarts(32, [D(16)]));
  assert.equal(s.winner, 0);
  assert.deepEqual(x01.pointsScored(s), [301, 181]);
});
test('moyenne aux 3 fléchettes', () => {
  let s = x01.initialX01State(['A'], 501);
  s = x01.applyTurn(s, 0, { ...x01.resolveDarts(501, [T(20), S(20), S(20)]), dartsUsed: 3 });
  assert.equal(x01.threeDartAverage(s, 0), 100);
});
test('suggestions de checkout', () => {
  assert.deepEqual(x01.suggestCheckout(170), ['T20', 'T20', 'BULL']);
  assert.deepEqual(x01.suggestCheckout(100), ['T20', 'D20']);
  assert.deepEqual(x01.suggestCheckout(32), ['D16']);
  assert.equal(x01.suggestCheckout(169), null);
  assert.equal(x01.suggestCheckout(171), null);
  assert.equal(x01.suggestCheckout(1), null);
  assert.equal(x01.suggestCheckout(100, 1), null); // 1 fléchette ne suffit pas
});

console.log('Mexicain');
// Joue une manche complète : `pts` dans l'ordre de passage de la manche.
const playRound = (s, ptsByName) => {
  let st = s;
  for (const i of [...s.order]) st = mex.scoreTurn(st, ptsByName[st.players[i].name]);
  return st;
};
test('tirage : 21 cibles par sac, jamais deux fois de suite', () => {
  for (let k = 0; k < 50; k++) {
    const t = mex.drawTargets(105);
    assert.equal(t.length, 105);
    assert.deepEqual([...t.slice(0, 21)].sort((a, b) => a - b), mex.TARGET_POOL);
    for (let i = 1; i < t.length; i++) assert.notEqual(t[i], t[i - 1]);
  }
});
test('points : seul le chiffre tiré compte, bull 25/50', () => {
  assert.equal(mex.turnPoints(20, [3, 0, 1]), 80);
  assert.equal(mex.turnPoints(mex.BULL, [1, 2, 0]), 75);
});
test('le plus petit score perd une vie', () => {
  let s = mex.initialMexicainState(['A', 'B', 'C'], [20, 19, 18]);
  s = playRound(s, { A: 60, B: 20, C: 40 });
  assert.deepEqual(s.players.map(p => p.lives), [3, 2, 3]);
  assert.deepEqual(s.lastRound.losers, ['B']);
  assert.equal(mex.currentTarget(s), 19);
});
test('ex aequo tout en bas : tous perdent une vie', () => {
  let s = mex.initialMexicainState(['A', 'B', 'C'], [20, 19]);
  s = playRound(s, { A: 0, B: 0, C: 40 });
  assert.deepEqual(s.players.map(p => p.lives), [2, 2, 3]);
});
test('égalité générale sans élimination : tout le monde perd une vie', () => {
  let s = mex.initialMexicainState(['A', 'B'], [20, 19]);
  s = playRound(s, { A: 20, B: 20 });
  assert.deepEqual(s.players.map(p => p.lives), [2, 2]);
  assert.equal(s.lastRound.replay, false);
});
test('manche rejouée si elle éliminerait tout le monde', () => {
  let s = mex.initialMexicainState(['A', 'B'], [20, 19, 18], 1);
  s = playRound(s, { A: 0, B: 0 });
  assert.equal(s.lastRound.replay, true);
  assert.deepEqual(s.players.map(p => p.lives), [1, 1]);
  assert.equal(s.finished, false);
  assert.equal(mex.currentTarget(s), 19); // nouveau chiffre
});
test('le premier joueur tourne, les éliminés sont sautés', () => {
  let s = mex.initialMexicainState(['A', 'B', 'C'], [20, 19, 18, 17], 1);
  assert.deepEqual(s.order, [0, 1, 2]);
  s = playRound(s, { A: 60, B: 0, C: 40 }); // B éliminé
  assert.deepEqual(s.order, [2, 0]); // B aurait commencé : on passe à C
});
test('élimination groupée, fin de partie, scores et podium', () => {
  let s = mex.initialMexicainState(['A', 'B', 'C', 'D'], [20, 19, 18], 1);
  s = playRound(s, { A: 0, B: 20, C: 40, D: 60 }); // A out
  s = playRound(s, { B: 0, C: 0, D: 19 }); // B et C out ensemble
  assert.equal(s.finished, true);
  assert.equal(s.winner, 'D');
  assert.deepEqual(s.eliminationOrder, [['A'], ['B', 'C']]);
  assert.deepEqual(mex.eliminationScores(s), [1, 2, 2, 4]);
  assert.deepEqual(mex.podium(s), [
    { names: ['D'], rank: 1 },
    { names: ['B', 'C'], rank: 2 },
    { names: ['A'], rank: 4 },
  ]);
});
test('roulette : finit sur la cible, ralentit, ~1,5 à 3 s', () => {
  for (const target of mex.TARGET_POOL) {
    const seq = mex.spinSequence(target);
    assert.equal(seq[seq.length - 1], target);
    assert.ok(seq.length >= 20);
    const delays = mex.spinDelays(seq.length);
    const total = delays.reduce((a, b) => a + b, 0);
    assert.ok(total > 1200 && total < 3200, `durée ${total} ms pour ${target}`);
    assert.ok(delays[delays.length - 1] > delays[0]);
  }
});

console.log('Golf');
test('la dernière fléchette fait le trou, le moins de coups gagne', () => {
  let s = golf.initialGolfState(['A', 'B'], 9);
  s = golf.playHole(s, [3, 0]); // un triple, puis à côté : 5 coups
  assert.deepEqual([s.card[0][0], s.darts[0], s.currentPlayer, s.currentHole], [5, 2, 1, 0]);
  s = golf.playHole(s, [2]);
  assert.deepEqual([s.card[1][0], s.currentPlayer, s.currentHole], [2, 0, 1]);
  assert.deepEqual([golf.toPar(s, 0), golf.toPar(s, 1), golf.parLabel(golf.toPar(s, 1))], [2, -1, '−1']);
  while (!s.finished) s = golf.playHole(s, [1]);
  assert.deepEqual([golf.strokes(s, 0), golf.strokes(s, 1), golf.leader(s), s.currentHole], [29, 26, 1, 8]);
});
test('égalité : pas de vainqueur', () => {
  let s = golf.initialGolfState(['A', 'B'], 9);
  while (!s.finished) { assert.equal(golf.leader(s), null); s = golf.playHole(s, [1]); }
  assert.equal(golf.leader(s), null);
});

console.log('Handicap');
test('le plus fort part de 301, les autres de moins', () => {
  const elo = { Léo: 12641, Théo: 12008, Thomas: 9645 };
  assert.deepEqual(handicap.startsFor(['Thomas', 'Léo', 'Théo'], elo), [181, 301, 271]);
});
test('jamais sous 101, un inconnu compte comme un débutant', () => {
  assert.deepEqual(handicap.startsFor(['A', 'B'], { A: 20000 }), [301, 101]);
  assert.deepEqual(handicap.startsFor(['A', 'B'], {}), [301, 301]);
  const [, light] = handicap.startsFor(['A', 'B'], { A: 12000 }, 'light');
  const [, heavy] = handicap.startsFor(['A', 'B'], { A: 12000 }, 'heavy');
  assert.deepEqual([light, heavy], [261, 181]);
});
test('chacun descend de son départ, et l’avance compte dans le score', () => {
  let s = x01.initialX01State(['A', 'B'], 301, 'single', [301, 201]);
  s = x01.applyTurn(s, 1, x01.resolveTotal(201, 60, 'single'));
  assert.deepEqual([s.remaining, x01.pointsScored(s), x01.threeDartAverage(s, 1)], [[301, 141], [0, 160], 60]);
  assert.equal(x01.threeDartAverage({ ...s, starts: undefined, remaining: [241, 141], darts: [3, 3] }, 0), 60, 'partie gardée avant le Handicap');
});

console.log('Fantôme');
test('il rejoue sa partie tour par tour, et s’arrête à zéro', () => {
  const g = { left: [201, 101, 0] };
  assert.deepEqual([0, 1, 3, 9].map(t => ghost.ghostLeft(g, 301, t)), [301, 201, 0, 0]);
  assert.deepEqual([ghost.lead(g, 301, 1, 181), ghost.lead(g, 301, 2, 121)], [20, -20]);
  let s = x01.initialX01State(['A'], 301, 'single');
  for (const total of [60, 180, 100]) s = x01.applyTurn(s, 0, x01.resolveTotal(s.remaining[0], total, 'single'));
  assert.deepEqual([s.turns, s.remaining], [3, [61]], 'un bust compte comme un tour');
});

console.log('Patate chaude');
test('il faut faire mieux que le précédent, égaler coûte une vie', () => {
  let s = patate.initialPatateState(['A', 'B', 'C'], 2);
  for (const total of [40, 40, 41]) s = patate.playTurn(s, total);
  assert.deepEqual([s.lives, s.toBeat, s.currentPlayer], [[2, 1, 2], { player: 2, score: 41 }, 0]);
  s = patate.playTurn(s, 10); // raté, mais la barre redescend à 10
  assert.deepEqual([s.lives[0], s.toBeat.score], [1, 10]);
});
test('un éliminé ne joue plus, le dernier debout gagne', () => {
  let s = patate.initialPatateState(['A', 'B', 'C'], 1);
  for (const total of [60, 20]) s = patate.playTurn(s, total);
  assert.deepEqual([s.out, s.currentPlayer, s.winner], [[1], 2, null]);
  s = patate.playTurn(s, 26);
  assert.equal(s.currentPlayer, 0);
  s = patate.playTurn(s, 26);
  assert.deepEqual([s.winner, patate.podium(s), s.best], [2, [2, 0, 1], [60, 20, 26]]);
});

console.log('Roi de la cible');
test('le challenger lance, le roi répond, le perdant va au bout de la file', () => {
  let s = roi.initialRoiState(['A', 'B', 'C', 'D'], 4);
  assert.deepEqual([s.king, s.challenger, s.queue, roi.thenPlayer(s)], [3, 0, [1, 2], 3]);
  s = roi.playTurn(s, 60);
  assert.deepEqual([s.currentPlayer, roi.thenPlayer(s)], [3, 1]);
  s = roi.playTurn(s, 45); // le roi tombe
  assert.deepEqual([s.king, s.challenger, s.queue, s.points, s.streak, s.currentPlayer], [0, 1, [2, 3], [1, 0, 0, 0], 1, 1]);
  s = roi.playTurn(roi.playTurn(s, 30), 30); // égalité : il garde
  assert.deepEqual([s.king, s.streak, s.queue, s.reign[0], s.last], [0, 2, [3, 1], 2, { winner: 0, loser: 1, scores: [30, 30] }]);
});
test('à deux le perdant revient aussitôt, et on s’arrête au bon point', () => {
  let s = roi.initialRoiState(['A', 'B'], 2);
  while (s.winner === null) s = roi.playTurn(s, s.currentPlayer === 1 ? 50 : 20);
  assert.deepEqual([s.winner, s.points, s.reign, roi.podium(s)], [1, [0, 2], [0, 2], [1, 0]]);
});

console.log(`\n${passed} tests OK ✅`);
