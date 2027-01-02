// Chaque mode de jeu : son univers (ModeArt, universes.css) et son nom.
const MODES = {
  Cricket: ['cricket', 'Cricket'],
  SuperCricket: ['superCricket', 'Super Cricket'],
  Mexicain: ['mexicain', 'Mexicain'],
  Shanghai: ['shanghai', 'Shanghai'],
  ShanghaiBull: ['shanghai', 'Shanghai Bull'],
  ShanghaiRandom: ['shanghai', 'Shanghai Random'],
  ShanghaiCrazy: ['shanghai', 'Shanghai Crazy'],
  FiftyOne: ['fiftyOne', '51'],
  301: ['x501', '301'],
  501: ['x501', '501'],
  Golf: ['golf', 'Golf'],
  Handicap: ['handicap', 'Handicap'],
  PatateChaude: ['patate', 'Patate chaude'],
  RoiDeLaCible: ['roi', 'Roi de la cible'],
  Killer: ['killer', 'Killer'],
  HalveIt: ['halveIt', 'Halve It'],
  Bob27: ['bob27', 'Bob’s 27'],
  RoundTheClock: ['roundTheClock', 'Le tour'],
  Challenge: ['atelier', 'Challenge'], // un essai, joué seul
};
export const artOf = mode => MODES[mode]?.[0] ?? 'halveIt';
export const modeLabel = mode => MODES[mode]?.[1] ?? mode;
