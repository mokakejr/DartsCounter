// L'histoire du match vue des gradins : on rejoue le journal du serveur
// (events du compteur + paris + écharpes) pour savoir qui a fait quoi, tour
// par tour. Module pur : même journal = même histoire chez tout le monde, y
// compris pour un spectateur qui arrive à la fin.

import { MEX_LIVES } from '../modes/mexicain.js';

const KIND_BY_MODE = {
  Cricket: 'cricket', 'Super Cricket': 'cricket',
  301: 'x01', 501: 'x01', 51: 'fiftyOne',
  Shanghai: 'shanghai', Killer: 'killer', 'Halve It': 'halveIt', Mexicain: 'mexicain',
};

// Ce qui fait un tour raté / correct / énorme dans chaque jeu. Sert aux paris,
// aux commentaires et aux réactions de la foule.
const TOUCHES = { unit: 'touche', steps: [1, 3], options: ['Que dalle', '1 ou 2 touches', '3 touches et +'] };
const POINTS = { unit: 'point', steps: [1, 40], options: ['Zéro pointé', 'Moins de 40', '40 et +'] };
export const RULES = {
  cricket: { unit: 'touche', steps: [1, 4], options: ['Que dalle', '1 à 3 touches', '4 touches et +'] },
  x01: { unit: 'point', steps: [30, 60], options: ['Moins de 30', '30 à 59', '60 et +'] },
  fiftyOne: POINTS,
  halveIt: { ...POINTS, options: ['Coupé en deux', 'Moins de 40', '40 et +'] },
  shanghai: TOUCHES,
  mexicain: TOUCHES,
  killer: { ...TOUCHES, steps: [1, 2], options: ['Que dalle', '1 touche', '2 touches et +'] },
};
export const rulesOf = story => RULES[story.kind] ?? POINTS;

export const PAYOUT = [20, 10, 25]; // jetons gagnés si le pari tombe juste
export const BET_LOSS = 5;
const SIDE_BONUS = 60; // soutenir le gagnant depuis le début

const LIVES = new Set(['killer', 'mexicain']);
const COUNTS_TOUCHES = new Set(['cricket', 'shanghai', 'mexicain', 'killer']);

function kindOf(match) {
  return match.detail?.kind ?? KIND_BY_MODE[match.mode] ?? 'other';
}

function newTurn(id, player, story) {
  return {
    id, player,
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
  if (kind === 'killer') return match.options?.lives; // inconnu avec un vieux compteur
  return 0;
}

export function createStory(match) {
  const kind = kindOf(match);
  const start = startingScore(match, kind);
  let story = {
    kind,
    mode: match.mode,
    variant: match.variant,
    players: match.players,
    scores: Object.fromEntries(match.players.map(p => [p, start])),
    detail: null,
    round: null, // seuls certains jeux l'envoient, sinon il se déduit
    turns: [], // tours terminés
    turn: null, // tour en cours
    sides: {}, // spectateur -> { side, turn }
    flips: {}, // spectateur -> nombre d'écharpes retournées
    finished: false,
    aborted: false,
    winner: null,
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
function hitFromMarks(before, after) {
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
      if (hit.player && hit.player !== turn.player) next = openTurn(story, next, hit.player);
      return withTurn(next, { hits: [...next.turn.hits, hit] });
    }

    case 'MOMENT': {
      if (e.kind === 'miss') return withTurn(story, { hits: [...turn.hits, { label: null, n: 0 }] });
      if (e.kind !== 'undo') return withTurn(story, { moments: [...turn.moments, e.kind] });
      // Annulation : soit la dernière touche du tour, soit on revient au tour
      // d'avant (le compteur nomme toujours le joueur à qui on rend la main).
      const last = story.turns.at(-1);
      if (e.player !== turn.player && last?.player === e.player) {
        return { ...story, turns: story.turns.slice(0, -1), turn: { ...last, to: null, hits: last.hits.slice(0, e.hits) } };
      }
      return withTurn(story, { hits: turn.hits.slice(0, e.hits ?? -1) });
    }

    case 'TURN_CHANGED': {
      const next = { ...revive(story), round: e.round ?? story.round };
      if (e.player === turn.player) return next; // simple rappel du tour en cours
      return openTurn(story, next, e.player);
    }

    case 'MATCH_FINISHED':
      return { ...story, finished: true, aborted: !!e.aborted, winner: e.winner ?? null };

    case 'BET': {
      const choice = Number(e.choice);
      // Trop tard une fois la première fléchette lancée ; un seul pari par tour.
      if (!betsOpen(story) || e.sender_id in turn.bets || ![0, 1, 2].includes(choice)) return story;
      return withTurn(story, { bets: { ...turn.bets, [e.sender_id]: choice } });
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
  return { ...next, turns: [...before.turns, closed], turn: newTurn(before.turn.id + 1, player, before) };
}

// Une partie close pour inactivité repart dès qu'on rejoue (même règle que le
// serveur) ; une vraie fin de partie reste finie.
const revive = story => (story.finished && story.aborted ? { ...story, finished: false, aborted: false } : story);

export function betsOpen(story) {
  const { turn, finished } = story;
  return !finished && turn.hits.length === 0 && story.scores === turn.from.scores;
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

/** Classement à un instant donné : [{ name, score }], le premier mène. */
export function ranking(story, at = story) {
  const marks = name => sum(at.detail?.marks?.[story.players.indexOf(name)] ?? []);
  const lowWins = story.kind === 'x01' || (story.kind === 'cricket' && story.variant === 'cutthroat');
  return story.players
    .map(name => ({ name, score: at.scores[name] }))
    .sort((a, b) =>
      (story.finished && at === story ? (b.name === story.winner) - (a.name === story.winner) : 0)
      || (lowWins ? 1 : -1) * ((a.score ?? 0) - (b.score ?? 0))
      || marks(b.name) - marks(a.name));
}

/** Celui qui mène seul, sinon null (égalité, début de partie). */
export function leaderOf(story, at = story) {
  const [first, second] = ranking(story, at);
  if (!second) return first?.name ?? null;
  const marks = name => sum(at.detail?.marks?.[story.players.indexOf(name)] ?? []);
  return first.score === second.score && marks(first.name) === marks(second.name) ? null : first.name;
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
      if (side !== story.winner) continue;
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
