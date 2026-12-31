// Le Mexicain — jeu d'élimination à vies. À chaque manche un chiffre (1-20
// ou la bull) est tiré au hasard, le même pour tout le monde ; chacun lance
// 3 fléchettes et seul ce chiffre rapporte (simple/double/triple, bull 25/50).
// Le plus petit score de la manche perd une vie — tous les ex aequo tout en
// bas aussi. 3 vies chacun, éliminé à 0, le dernier en vie gagne.
//
// Égalité fatale : si la manche éliminerait TOUS les joueurs encore en vie
// (les derniers à 1 vie font le même score), elle est rejouée sur un nouveau
// chiffre — personne ne perd de vie.
//
// Ordre de passage : le premier joueur tourne à chaque manche (passer en
// dernier est un avantage : on connaît le score à battre). Les éliminés sont
// sautés.

import { SECTORS } from '../../../shared/ui/board.js';
import { BULL } from './shanghai.js';

export { BULL };
export const MEX_LIVES = 3;
export const TARGET_POOL = [...Array.from({ length: 20 }, (_, i) => i + 1), BULL];

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Tirage « sans répétition » : un sac des 21 cibles, puis un autre, etc.
// Chaque cible sort une fois avant de pouvoir revenir, et jamais deux fois de
// suite (au raccord entre deux sacs, la tête du nouveau sac est échangée si
// elle répète la dernière cible). Tiré une seule fois par partie : persisté
// avec la reprise et partagé aux deux écrans à distance.
export function drawTargets(n = 105) {
  const out = [];
  while (out.length < n) {
    const bag = shuffle(TARGET_POOL);
    if (out.length && bag[0] === out[out.length - 1]) {
      [bag[0], bag[1]] = [bag[1], bag[0]];
    }
    out.push(...bag);
  }
  return out.slice(0, n);
}

export const isBullTarget = target => target === BULL;
export const targetLabel = target => (isBullTarget(target) ? 'BULL' : String(target));

// zones : 0 = raté, 1 = simple, 2 = double, 3 = triple (bull : 1 = 25, 2 = 50).
export const turnPoints = (target, zones) => zones.reduce((s, z) => s + z * target, 0);

const aliveIndexes = players => players.map((p, i) => (p.eliminated ? -1 : i)).filter(i => i !== -1);

// Joueurs vivants dans l'ordre de passage, en commençant par `starter`.
function playOrder(players, starter) {
  const n = players.length;
  const order = [];
  for (let k = 0; k < n; k++) {
    const i = (starter + k) % n;
    if (!players[i].eliminated) order.push(i);
  }
  return order;
}

// Prochain joueur vivant après `from` (cyclique).
function nextAlive(players, from) {
  const n = players.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    if (!players[i].eliminated) return i;
  }
  return from;
}

export function initialMexicainState(playerNames, targets, lives = MEX_LIVES) {
  const players = playerNames.map(name => ({ name, lives, eliminated: false }));
  return {
    players,
    targets,
    round: 0, // index dans targets (les manches rejouées comptent)
    starter: 0,
    order: playOrder(players, 0),
    turn: 0, // index dans order
    roundScores: players.map(() => null),
    eliminationOrder: [], // groupes de noms, une entrée par manche éliminatoire
    rounds: [], // historique : { target, scores, losers, eliminated, replay }
    lastRound: null,
    finished: false,
    winner: null,
  };
}

export const currentTarget = s => s.targets[s.round % s.targets.length];
export const currentPlayerIndex = s => s.order[s.turn];

// Score à battre : le plus petit score déjà fait dans la manche (null si
// personne n'a encore joué).
export function scoreToBeat(s) {
  const done = s.roundScores.filter(v => v != null);
  return done.length ? Math.min(...done) : null;
}

export function scoreTurn(s, points) {
  if (s.finished) return s;
  const roundScores = s.roundScores.slice();
  roundScores[currentPlayerIndex(s)] = points;
  const next = { ...s, roundScores, turn: s.turn + 1 };
  return next.turn >= next.order.length ? resolveRound(next) : next;
}

export function resolveRound(s) {
  const target = currentTarget(s);
  const played = s.order;
  const min = Math.min(...played.map(i => s.roundScores[i]));
  const loserIdx = played.filter(i => s.roundScores[i] === min);
  const replay = loserIdx.length === played.length && loserIdx.every(i => s.players[i].lives <= 1);

  const players = s.players.map(p => ({ ...p }));
  const eliminatedNow = [];
  if (!replay) {
    for (const i of loserIdx) {
      players[i].lives -= 1;
      if (players[i].lives <= 0) {
        players[i].lives = 0;
        players[i].eliminated = true;
        eliminatedNow.push(players[i].name);
      }
    }
  }

  const record = {
    target,
    scores: Object.fromEntries(played.map(i => [s.players[i].name, s.roundScores[i]])),
    losers: replay ? [] : loserIdx.map(i => s.players[i].name),
    eliminated: eliminatedNow,
    replay,
  };
  const eliminationOrder = eliminatedNow.length ? [...s.eliminationOrder, eliminatedNow] : s.eliminationOrder;
  const alive = aliveIndexes(players);
  const finished = alive.length <= 1;
  const starter = nextAlive(players, s.starter);

  return {
    ...s,
    players,
    eliminationOrder,
    rounds: [...s.rounds, record],
    lastRound: record,
    finished,
    winner: finished && alive.length === 1 ? players[alive[0]].name : null,
    round: finished ? s.round : s.round + 1,
    starter: finished ? s.starter : starter,
    order: finished ? s.order : playOrder(players, starter),
    turn: 0,
    roundScores: players.map(() => null),
  };
}

// Score proxy envoyé au backend (plus haut = mieux) : vainqueur = nombre de
// joueurs, sinon 1 + nombre d'éliminés avant soi. Les éliminés d'une même
// manche ont le même score — l'Elo les compte comme un match nul entre eux.
export function eliminationScores(s) {
  const n = s.players.length;
  const byName = {};
  let before = 0;
  for (const group of s.eliminationOrder) {
    for (const name of group) byName[name] = before + 1;
    before += group.length;
  }
  if (s.winner != null) byName[s.winner] = n;
  return s.players.map(p => byName[p.name] ?? 0);
}

// Podium : [{ names, rank }] — vainqueur, puis les éliminés du dernier au
// premier ; un groupe éliminé dans la même manche partage son rang.
export function podium(s) {
  const rows = [];
  if (s.winner != null) rows.push({ names: [s.winner], rank: 1 });
  let rank = rows.length + 1;
  for (const group of [...s.eliminationOrder].reverse()) {
    rows.push({ names: group, rank });
    rank += group.length;
  }
  return rows;
}

// ── Animation du tirage (roulette) ─────────────────────────────────────
// Séquence des valeurs mises en surbrillance, secteur par secteur dans le
// sens des aiguilles, jusqu'à la cible : un tour complet puis la distance
// jusqu'au secteur tiré. Pour la bull : un tour et demi puis la bull.
export function spinSequence(target, startIndex = 0, laps = 1) {
  const len = SECTORS.length;
  const seq = [];
  const steps = isBullTarget(target)
    ? laps * len + Math.floor(len / 2)
    : laps * len + ((SECTORS.indexOf(target) - startIndex + len) % len);
  for (let k = 0; k <= steps; k++) seq.push(SECTORS[(startIndex + k) % len]);
  if (isBullTarget(target)) seq.push(BULL);
  return seq;
}

// Délais entre deux crans : rapides au début, ralentissement en fin de
// course (ease-out cubique) — environ 2,5 s au total.
export function spinDelays(count) {
  if (count <= 1) return [];
  return Array.from({ length: count - 1 }, (_, i) => {
    const t = i / Math.max(1, count - 2);
    return Math.round(24 + 210 * t ** 3);
  });
}
