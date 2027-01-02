// Les jeux tels qu'on les choisit : un univers par jeu (ModeArt, universes.css),
// sa règle en une phrase, et ses réglages (le premier choix est celui par défaut).
const CRICKET_VARIANTS = [
  { id: 'normal', label: 'Normal', hint: 'Le plus de points gagne.' },
  { id: 'cutthroat', label: 'Cut Throat', hint: 'Tu donnes tes points aux autres : le moins de points gagne.' },
];

export const GAMES = [
  {
    id: 'cricket', label: 'Cricket', pitch: 'Du 20 au 15 et la bull',
    rule: 'Touche trois fois chaque numéro du 20 au 15, et la bull, avant les autres.',
    options: { variant: CRICKET_VARIANTS }, teams: true,
  },
  {
    id: 'superCricket', label: 'Super Cricket', pitch: 'Le même, en plus dur',
    rule: 'Le Cricket, avec un double, un triple et un bed à fermer en plus.',
    options: { variant: CRICKET_VARIANTS },
  },
  {
    id: 'mexicain', label: 'Mexicain', pitch: 'Un chiffre, trois vies',
    rule: 'Un chiffre tiré au sort, trois fléchettes chacun. Le plus petit score perd une vie.',
  },
  {
    id: 'x501', label: '301 / 501', pitch: 'Pile à zéro, même seul', alone: true, teams: true,
    rule: 'Descends jusqu’à zéro, pile, avant les autres.',
    ruleAlone: 'Descends jusqu’à zéro, pile, avec le moins de fléchettes possible.',
    options: {
      start: [{ id: 'x501', label: '501' }, { id: 'x301', label: '301' }],
      variant: [
        { id: 'double', label: 'Finir sur un double' },
        { id: 'single', label: 'Finir comme on veut' },
      ],
    },
  },
  {
    id: 'fiftyOne', label: '51', pitch: 'De cinq en cinq',
    rule: 'Seuls les tours multiples de 5 comptent : un point par 5. Il faut finir pile à 51.',
  },
  {
    id: 'shanghai', label: 'Shanghai', pitch: 'Un numéro par tour',
    rule: 'Un numéro par tour. Simple, double et triple dans le même tour : victoire directe.',
    options: {
      variant: [
        { id: 'classic', label: 'Classique', hint: 'Du 1 au 7.' },
        { id: 'bull', label: 'Bull', hint: 'Du 1 au 20, puis la bull : 21 tours.' },
        { id: 'random', label: 'Random', hint: 'Sept numéros au hasard, dans l’ordre.' },
        { id: 'crazy', label: 'Crazy', hint: 'Sept numéros au hasard, dans le désordre.' },
      ],
    },
  },
  {
    id: 'golf', label: 'Golf', pitch: 'Un trou, trois fléchettes',
    rule: 'Un numéro par trou. Ta dernière fléchette compte, arrête-toi quand tu veux. Le moins de coups gagne.',
    options: { variant: [{ id: 'nine', label: '9 trous' }, { id: 'eighteen', label: '18 trous' }] },
  },
  {
    id: 'handicap', label: 'Handicap', pitch: 'Plus fort, plus loin', casual: true,
    rule: 'Un 301 équilibré par l’Elo : plus tu es fort, plus tu pars de loin. Finis pile à zéro, comme tu veux.',
    options: {
      variant: [
        { id: 'normal', label: 'Normal' },
        { id: 'light', label: 'Léger', hint: 'Deux fois moins d’avance.' },
        { id: 'heavy', label: 'Costaud', hint: 'Moitié plus d’avance.' },
      ],
    },
  },
  {
    id: 'patate', label: 'Patate chaude', pitch: 'Mieux que le précédent', casual: true, lives: true,
    rule: 'Trois fléchettes pour faire mieux que le joueur juste avant toi, sinon tu perds une vie. Le dernier debout gagne.',
  },
  {
    id: 'roi', label: 'Roi de la cible', pitch: 'Le gagnant reste', casual: true,
    rule: 'Le premier de la file défie le roi, trois fléchettes chacun. Le plus gros total prend la couronne et un point.',
    options: {
      variant: [
        { id: 'normal', label: 'En 7 points' },
        { id: 'short', label: 'En 4' },
        { id: 'long', label: 'En 10' },
      ],
    },
  },
  {
    id: 'killer', label: 'Killer', pitch: 'Le dernier debout gagne', casual: true, lives: true,
    rule: 'Touche ton numéro pour devenir killer, puis prends les vies des autres.',
    options: { variant: [{ id: 'any', label: 'Toutes les zones' }, { id: 'double', label: 'Doubles seulement' }] },
  },
  {
    id: 'halveIt', label: 'Halve It', pitch: 'Raté ? Divisé par deux', casual: true,
    rule: 'Une cible par tour. Si tu la rates, ton total est coupé en deux.',
    options: { variant: [{ id: 'standard', label: '9 manches' }, { id: 'short', label: '6 manches' }] },
  },
  {
    id: 'bob27', label: 'Bob’s 27', pitch: 'Seul, face aux doubles', casual: true, solo: true,
    rule: 'Seul face aux doubles, du 1 au 20. Descends à zéro et c’est fini.',
  },
  {
    id: 'roundTheClock', label: 'Le tour', pitch: 'Seul, du 1 à la bull', casual: true, solo: true,
    rule: 'Seul, touche chaque numéro du 1 au 20 dans l’ordre, puis la bull.',
  },
];

/** La brique d'un mode de jeu : 301 et 501 partagent la même. */
export const gameOf = mode => GAMES.find(g => g.id === (mode === 'x301' ? 'x501' : mode)) ?? GAMES[0];

/** Les jeux proposés à la table : à plusieurs, pas de jeu en solo ; seul, ceux qui
 *  se jouent seul d'abord (`alone` : seul ou à plusieurs). */
export function gamesFor(count) {
  const group = GAMES.filter(g => !g.solo);
  if (count > 1) return group;
  const first = count === 1 ? g => g.solo || g.alone : g => !g.solo;
  return [...GAMES.filter(first), ...GAMES.filter(g => !first(g))];
}
