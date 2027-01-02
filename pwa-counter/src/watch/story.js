// L'histoire du match vue des gradins : on rejoue le journal du serveur
// (events du compteur + paris + écharpes) pour savoir qui a fait quoi, tour
// par tour. Module pur : même journal = même histoire chez tout le monde, y
// compris pour un spectateur qui arrive à la fin.

import { toPar } from '../modes/golf.js';
import { MEX_LIVES } from '../modes/mexicain.js';

const KIND_BY_MODE = {
  Cricket: 'cricket', 'Super Cricket': 'cricket',
  301: 'x01', 501: 'x01', 51: 'fiftyOne',
  Golf: 'golf', Handicap: 'x01',
  Shanghai: 'shanghai', Killer: 'killer', 'Halve It': 'halveIt', Mexicain: 'mexicain',
  'Patate chaude': 'patate', 'Roi de la cible': 'roi',
};

// Ce qui fait un tour raté / correct / énorme dans chaque jeu. Sert aux paris,
// aux commentaires et aux réactions de la foule.
const TOUCHES = { unit: 'touche', steps: [1, 3], options: ['Que dalle', '1 ou 2 touches', '3 touches et +'] };
const POINTS = { unit: 'point', steps: [1, 40], options: ['Zéro pointé', 'Moins de 40', '40 et +'] };
const VOLLEY = { unit: 'point', steps: [30, 60], options: ['Moins de 30', '30 à 59', '60 et +'] };
export const RULES = {
  cricket: { unit: 'touche', steps: [1, 4], options: ['Que dalle', '1 à 3 touches', '4 touches et +'] },
  x01: VOLLEY,
  fiftyOne: POINTS,
  halveIt: { ...POINTS, options: ['Coupé en deux', 'Moins de 40', '40 et +'] },
  shanghai: TOUCHES,
  golf: { ...TOUCHES, steps: [1, 2], options: ['À côté', 'Le par', 'Mieux que le par'] },
  mexicain: TOUCHES,
  patate: VOLLEY,
  roi: VOLLEY,
  killer: { ...TOUCHES, steps: [1, 2], options: ['Que dalle', '1 touche', '2 touches et +'] },
};
export const rulesOf = story => RULES[story.kind] ?? POINTS;

export const PAYOUT = [20, 10, 25]; // jetons gagnés si le pari tombe juste
export const BET_LOSS = 5;
const SIDE_BONUS = 60; // soutenir le gagnant depuis le début

const LIVES = new Set(['killer', 'mexicain', 'patate']);
const COUNTS_TOUCHES = new Set(['golf', 'cricket', 'shanghai', 'mexicain', 'killer']);

function kindOf(match) {
  return match.detail?.kind ?? KIND_BY_MODE[match.mode] ?? 'other';
}

function newTurn(id, player, story) {
  return {
    id, player,
    salt: story.salt,
    hits: [], // { label, n } — n = 0 : raté
    moments: [], // 'mexicaine' | 'gaufre'
    bets: {}, // spectateur -> 0 | 1 | 2
    flips: [], // écharpes retournées pendant le tour
    from: { scores: story.scores, detail: story.detail },
    to: null, // posé quand le tour se termine
  };
}

function startingScore(match, kind) {
  if (kind === 'x01') return match.detail?.start ?? Number(match.mode);
  if (kind === 'mexicain') return MEX_LIVES;
  if (kind === 'killer' || kind === 'patate') return match.options?.lives; // inconnu avec un vieux compteur
  return 0;
}

export function createStory(match) {
  const kind = kindOf(match);
  const start = startingScore(match, kind);
  const starts = match.detail?.starts ?? match.options?.starts; // Handicap : chacun le sien
  let story = {
    kind,
    salt: [...(match.id ?? '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 0),
    mode: match.mode,
    variant: match.variant,
    players: match.players,
    scores: Object.fromEntries(match.players.map((p, i) => [p, starts?.[i] ?? start])),
    detail: null,
    round: null, // seuls certains jeux l'envoient, sinon il se déduit
    turns: [], // tours terminés
    turn: null, // tour en cours
    nextBets: null, // { player, bets } : paris pris d'avance sur le prochain tour
    sides: {}, // spectateur -> { side, turn }
    flips: {}, // spectateur -> nombre d'écharpes retournées
    finished: false,
    aborted: false,
    winner: null,
    winners: [], // à 2 contre 2, ils sont deux
  };
  const log = match.log ?? [];
  const opener = log.find(e => e.player_id)?.player_id ?? match.turn_player ?? match.players[0];
  story.turn = newTurn(0, log.length ? opener : (match.turn_player ?? opener), story);
  for (const event of log) story = applyEvent(story, event);

  // Le snapshot du serveur a le dernier mot (serveur sans journal, journal
  // tronqué). Des scores tous à 0 ne disent rien : c'est sa valeur de départ.
  if (match.detail) story = { ...story, detail: match.detail };
  if (match.detail || Object.values(match.scores ?? {}).some(Boolean)) {
    story = { ...story, scores: { ...story.scores, ...match.scores } };
  }
  if (!log.length) {
    story.turn = newTurn(0, match.turn_player ?? match.players[0], story);
    if (match.round > 1) story.round = match.round;
  }
  return { ...story, finished: match.finished ?? false, aborted: match.aborted ?? false };
}

const withTurn = (story, patch) => ({ ...story, turn: { ...story.turn, ...patch } });

function dartLabel({ multiplier = 0, zone = 0 } = {}) {
  if (!multiplier) return null;
  if (zone === 25) return multiplier >= 2 ? 'DBULL' : 'BULL';
  return `${multiplier === 3 ? 'T' : multiplier === 2 ? 'D' : ''}${zone}`;
}

// Ancien compteur (sans `hit`) : la touche se lit dans le tableau.
export function hitFromMarks(before, after) {
  for (let p = 0; p < after.marks.length; p++) {
    for (let t = 0; t < after.marks[p].length; t++) {
      const n = after.marks[p][t] - (before?.marks?.[p]?.[t] ?? 0);
      if (n > 0) return { label: after.labels[t], n };
    }
  }
  return null;
}

export function applyEvent(story, e) {
  const { turn } = story;
  switch (e.event) {
    case 'DART_THROWN':
      return withTurn(revive(story), {
        hits: [...turn.hits, { label: dartLabel(e.score_hit), n: e.score_hit?.multiplier ?? 0, zone: e.score_hit?.zone }],
      });

    case 'SCORE_UPDATED': {
      const detail = e.detail ?? story.detail;
      let next = { ...revive(story), detail, scores: { ...story.scores, ...e.scores }, round: e.round ?? story.round };
      if (detail?.kind) next.kind = detail.kind;
      const hit = e.hit ?? (next.kind === 'cricket' && detail?.marks ? hitFromMarks(story.detail, detail) : null);
      if (!hit) return next;
      // Tableau de Cricket : toucher la case d'un autre joueur lui donne la
      // main, et cette touche ouvre son tour (TURN_CHANGED n'arrive qu'après).
      if (hit.player && hit.player !== turn.player) next = handOver(story, next, hit.player);
      return withTurn(next, { hits: [...next.turn.hits, hit] });
    }

    case 'MOMENT': {
      if (e.kind === 'miss') return withTurn(story, { hits: [...turn.hits, { label: null, n: 0 }] });
      if (e.kind !== 'undo') return withTurn(story, { moments: [...turn.moments, e.kind] });
      // Annulation : soit la dernière touche du tour, soit on revient au tour
      // d'avant (le compteur nomme toujours le joueur à qui on rend la main).
      if (e.player !== turn.player) {
        let i = story.turns.length - 1;
        while (story.turns[i]?.blank && story.turns[i].player !== e.player) i--;
        const last = story.turns[i];
        if (last?.player === e.player) {
          const undone = story.turns[i + 1] ?? turn;
          return {
            ...story,
            turns: story.turns.slice(0, i),
            turn: { ...last, to: null, hits: last.hits.slice(0, e.hits) },
            nextBets: { player: undone.player, bets: undone.bets },
          };
        }
      }
      return withTurn(story, { hits: turn.hits.slice(0, e.hits ?? -1) });
    }

    case 'TURN_CHANGED': {
      const next = { ...revive(story), round: e.round ?? story.round };
      if (e.player === turn.player) return next; // simple rappel du tour en cours
      return openTurn(story, next, e.player);
    }

    case 'MATCH_FINISHED':
      return { ...story, finished: true, aborted: !!e.aborted, winner: e.winner ?? null, winners: e.winners ?? [e.winner].filter(Boolean) };

    case 'BET': {
      const choice = Number(e.choice);
      const target = betTarget(story);
      // Un seul pari par tour, et on ne revient pas dessus.
      if (!target || e.sender_id in target.bets || ![0, 1, 2].includes(choice)) return story;
      const bets = { ...target.bets, [e.sender_id]: choice };
      return target.now ? withTurn(story, { bets }) : { ...story, nextBets: { player: target.player, bets } };
    }

    case 'SIDE': {
      const from = story.sides[e.sender_id]?.side;
      const next = { ...story, sides: { ...story.sides, [e.sender_id]: { side: e.side, turn: story.turns.length } } };
      if (!from || from === e.side) return next;
      return withTurn(
        { ...next, flips: { ...story.flips, [e.sender_id]: (story.flips[e.sender_id] ?? 0) + 1 } },
        { flips: [...turn.flips, { name: e.sender_id, from, to: e.side }] },
      );
    }

    default:
      return story;
  }
}

// Clôt le tour en cours sur l'état `before` et ouvre celui de `player`.
function openTurn(before, next, player) {
  const closed = { ...before.turn, to: { scores: before.scores, detail: before.detail } };
  const turn = newTurn(before.turn.id + 1, player, before);
  if (before.nextBets?.player === player) turn.bets = before.nextBets.bets;
  return { ...next, turns: [...before.turns, closed], turn, nextBets: null };
}

// Au tableau de Cricket, un joueur qui rate tout ne touche aucune case : s'il
// manque quelqu'un entre les deux, c'est qu'il a fait un tour blanc.
function handOver(before, next, player) {
  let from = before;
  for (let n = 1; n < before.players.length; n++) {
    const skipped = nextPlayer(from);
    if (skipped === player) break;
    from = openTurn(from, from, skipped);
    from.turn.blank = true;
  }
  return openTurn(from, { ...next, turns: from.turns }, player);
}

/** Le prochain à lancer (les éliminés ne jouent plus). */
export function nextPlayer(story) {
  const { players, turn } = story;
  // Roi de la cible : la file tourne, c'est le compteur qui sait.
  if (story.kind === 'roi') return story.detail?.then ?? players.at(-1);
  const i = players.indexOf(turn.player);
  const order = [...players.slice(i + 1), ...players.slice(0, i + 1)];
  return order.find(p => !LIVES.has(story.kind) || !(story.scores[p] <= 0)) ?? turn.player;
}

// Une partie close pour inactivité repart dès qu'on rejoue (même règle que le
// serveur) ; une vraie fin de partie reste finie.
const revive = story => (story.finished && story.aborted ? { ...story, finished: false, aborted: false } : story);

/** Sur qui on parie : le tour en cours tant que rien n'est lancé, sinon le
 *  suivant. Il y a donc toujours un pari à prendre. null si la partie est finie. */
export function betTarget(story) {
  const { turn, finished, nextBets } = story;
  if (finished) return null;
  if (turn.hits.length === 0 && story.scores === turn.from.scores) return { now: true, player: turn.player, bets: turn.bets };
  const player = nextPlayer(story);
  return { now: false, player, bets: nextBets?.player === player ? nextBets.bets : {} };
}

// ── Lecture d'un tour ────────────────────────────────────────────────────────

const sum = list => list.reduce((a, b) => a + b, 0);
const known = n => typeof n === 'number';

/** Bilan d'un tour : valeur (touches ou points), niveau 0-1-2 et faits marquants. */
export function readTurn(story, turn) {
  const p = turn.player;
  const to = turn.to ?? story;
  const before = turn.from.scores[p];
  const after = to.scores[p];
  const delta = known(before) && known(after) ? after - before : 0;
  const touches = sum(turn.hits.map(h => h.n));

  let value = touches;
  if (!COUNTS_TOUCHES.has(story.kind)) {
    value = story.kind === 'x01' ? -delta : story.kind === 'fiftyOne' ? delta * 5 : Math.max(delta, 0);
  }
  // Golf : la dernière fléchette fait le trou, 5 coups si elle est à côté.
  if (story.kind === 'golf') value = turn.hits.at(-1)?.n ?? 0;
  // À la volée, le score du match n'est pas celui du tour : on additionne les fléchettes.
  if (rulesOf(story) === VOLLEY && story.kind !== 'x01') value = sum(turn.hits.map(h => h.n * (h.zone ?? 0)));
  const { steps } = rulesOf(story);
  const level = value < steps[0] ? 0 : value < steps[1] ? 1 : 2;

  const facts = turn.moments.map(type => ({ type }));
  if (story.kind === 'cricket' && to.detail?.marks) {
    const i = story.players.indexOf(p);
    const closed = to.detail.labels.filter((_, t) =>
      (to.detail.marks[i]?.[t] ?? 0) >= 3 && (turn.from.detail?.marks?.[i]?.[t] ?? 0) < 3);
    if (closed.length) facts.push({ type: 'close', labels: closed });
  }
  if (story.kind === 'x01' && delta === 0 && touches > 0 && turn.to) facts.push({ type: 'bust' });
  if (story.kind === 'halveIt' && delta < 0) facts.push({ type: 'halved' });
  if (LIVES.has(story.kind)) {
    for (const name of story.players) {
      if (known(turn.from.scores[name]) && to.scores[name] < turn.from.scores[name]) {
        facts.push(to.scores[name] > 0 ? { type: 'life', name, left: to.scores[name] } : { type: 'out', name });
      }
    }
  }
  const leader = leaderOf(story, to);
  if (leader === p && leaderOf(story, turn.from) !== p) facts.push({ type: 'lead' });
  return { value, level, points: delta, facts };
}

/** Classement à un instant donné : [{ name, score, place }], le premier mène
 *  (place 0). Les ex æquo partagent leur place. */
export function ranking(story, at = story) {
  const marks = name => sum(at.detail?.marks?.[story.players.indexOf(name)] ?? []);
  const lowWins = story.kind === 'x01' || story.kind === 'golf' || (story.kind === 'cricket' && story.variant === 'cutthroat');
  // Golf : l'écart au par, sinon celui qui n'a pas encore joué le trou passe devant.
  const card = story.kind === 'golf' && at.detail?.card;
  const value = ({ name, score }) => (card ? toPar({ card }, story.players.indexOf(name)) : score ?? 0);
  const won = name => story.finished && at === story && story.winners.includes(name);
  const order = story.players
    .map(name => ({ name, score: at.scores[name] }))
    .sort((a, b) =>
      won(b.name) - won(a.name)
      || (lowWins ? 1 : -1) * (value(a) - value(b))
      || marks(b.name) - marks(a.name));
  const level = (a, b) => value(a) === value(b) && marks(a.name) === marks(b.name) && !won(a.name);
  return order.map(row => ({ ...row, place: order.findIndex(other => other === row || level(other, row)) }));
}

/** Celui qui mène seul, sinon null (égalité, début de partie). */
export function leaderOf(story, at = story) {
  const [first, second] = ranking(story, at);
  return second?.place === 0 ? null : first?.name ?? null;
}

/** Tours joués, le dernier compris si la partie est finie. */
export const playedTurns = story => (story.finished && !story.aborted ? [...story.turns, story.turn] : story.turns);

export function roundOf(story) {
  return story.round ?? Math.floor(story.turns.length / story.players.length) + 1;
}

/** La forme du soir d'un joueur, sur ce match uniquement. */
export function formOf(story, name) {
  const turns = playedTurns(story).filter(t => t.player === name).map(t => ({ id: t.id, ...readTurn(story, t), hits: t.hits }));
  const values = turns.map(t => t.value);
  const streak = [...turns].reverse().findIndex(t => t.level < 2);
  return {
    turns,
    average: values.length ? sum(values) / values.length : null,
    best: values.length ? Math.max(...values) : null,
    misses: sum(turns.map(t => t.hits.filter(h => h.n === 0).length)),
    onFire: (streak === -1 ? turns.length : streak) >= 2,
  };
}

// ── Le jeu des gradins ───────────────────────────────────────────────────────

/** Jetons de chaque spectateur, recalculés depuis le début : une annulation
 *  côté joueurs annule aussi les paris du tour. */
export function crowdTable(story, names = []) {
  const table = {};
  const seat = name => (table[name] ??= { name, jetons: 0, streak: 0, best: 0, won: 0, lost: 0, last: null });
  names.forEach(seat);
  for (const turn of playedTurns(story)) {
    const { level } = readTurn(story, turn);
    for (const [name, choice] of Object.entries(turn.bets)) {
      const fan = seat(name);
      const won = choice === level;
      const gain = won ? PAYOUT[choice] : -BET_LOSS;
      fan.jetons += gain;
      fan.streak = won ? fan.streak + 1 : 0;
      fan.best = Math.max(fan.best, fan.streak);
      fan[won ? 'won' : 'lost'] += 1;
      fan.last = { turn: turn.id, won, gain };
    }
  }
  if (story.finished && story.winner) {
    for (const [name, { side, turn }] of Object.entries(story.sides)) {
      if (!story.winners.includes(side)) continue;
      // Rejoindre le gagnant au dernier moment ne rapporte presque rien.
      const fan = seat(name);
      fan.bonus = Math.max(5, SIDE_BONUS - 5 * turn);
      fan.jetons += fan.bonus;
    }
  }
  return Object.values(table).sort((a, b) => b.jetons - a.jetons || b.won - a.won || a.name.localeCompare(b.name));
}

/** Le palmarès des gradins en fin de match : un prix par personne au plus. */
export function crowdAwards(story, fans = {}) {
  const table = crowdTable(story, Object.keys(fans));
  const given = new Set();
  const awards = [];
  const give = (id, rows, score) => {
    const best = rows
      .filter(r => !given.has(r.name) && score(r) > 0)
      .sort((a, b) => score(b) - score(a))[0];
    if (!best) return;
    given.add(best.name);
    awards.push({ id, name: best.name, score: score(best) });
  };
  give('oracle', table, r => r.jetons);
  give('girouette', table, r => story.flips[r.name] ?? 0);
  give('pigeon', table, r => r.lost);
  give('gueule', table, r => fans[r.name]?.messages ?? 0);
  give('maraicher', table, r => fans[r.name]?.throws ?? 0);
  return awards;
}
