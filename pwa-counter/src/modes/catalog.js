// Les jeux tels qu'on les choisit : un univers par jeu (cf. ModeArt et
// universes.css), sa règle en une phrase, et ses réglages.
export const GAMES = [
  { id: 'cricket', label: 'Cricket', pitch: 'Ferme du 20 au 15', rule: 'Touche trois fois chaque numéro du 20 au 15, puis le bull, avant les autres.' },
  { id: 'superCricket', label: 'Super Cricket', pitch: 'Le même, en plus dur', rule: 'Le Cricket, avec un double, un triple et un bed à fermer en plus.' },
  { id: 'mexicain', label: 'Mexicain', pitch: 'Un chiffre, trois vies', rule: 'Un chiffre tiré au sort, trois fléchettes chacun. Le plus petit score perd une vie.' },
  { id: 'x501', label: '501', pitch: 'ou 301, jusqu’à zéro', rule: 'Pars de 501 ou de 301 et tombe pile à zéro avant les autres.' },
  { id: 'fiftyOne', label: '51', pitch: 'De cinq en cinq', rule: 'Seuls les tours multiples de 5 comptent : un point par 5. Il faut finir pile à 51.' },
  { id: 'shanghai', label: 'Shanghai', pitch: 'Un numéro par tour', rule: 'Un numéro par tour. Simple, double et triple dans le même tour : victoire directe.' },
  { id: 'killer', label: 'Killer', pitch: 'Le dernier debout gagne', rule: 'Touche ton numéro pour devenir killer, puis prends les vies des autres.' },
  { id: 'halveIt', label: 'Halve It', pitch: 'Raté ? Divisé par deux', rule: 'Une cible par tour. Si tu la rates, ton total est coupé en deux.' },
  { id: 'bob27', label: 'Bob’s 27', pitch: 'Seul, face aux doubles', rule: 'Seul face aux doubles, du 1 au 20. Descends à zéro et c’est fini.', solo: true },
  { id: 'roundTheClock', label: 'Le tour', pitch: 'Seul, du 1 au 20', rule: 'Seul, touche chaque numéro du 1 au 20 dans l’ordre, puis le bull.', solo: true },
];
export const gameOf = id => GAMES.find(g => g.id === (id === 'x301' ? 'x501' : id)) ?? GAMES[0];
