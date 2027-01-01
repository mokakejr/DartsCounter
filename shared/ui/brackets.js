// Un tournoi à élimination directe, tel que l'envoie le serveur (services/brackets.py).
const ROUNDS = ['Finale', 'Demi-finale', 'Quart', 'Huitième'];
const last = bracket => bracket.matches.at(-1).round;

/** « Finale », « Demi-finale 2 », « Quart 3 ». */
export const matchName = (bracket, match) => {
  const name = ROUNDS[last(bracket) - match.round];
  return match.round === last(bracket) ? name : `${name} ${match.slot + 1}`;
};
/** Là où va le vainqueur : « en finale », « en demi-finale ». */
export const nextStage = (bracket, match) => `en ${ROUNDS[last(bracket) - match.round - 1].toLowerCase()}${last(bracket) - match.round - 1 > 1 ? ' de finale' : ''}`;
/** Le match d'où vient ce côté. */
export const feeder = (bracket, match, side) => bracket.matches.find(m => m.round === match.round - 1 && m.slot === match.slot * 2 + side);
