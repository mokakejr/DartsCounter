// Le commentateur des gradins. Le choix d'une phrase dépend du match et du
// tour, pas du hasard : tous les spectateurs lisent la même, et deux tours de
// suite ne disent jamais la même chose.

const LINES = [
  [
    '{p} fait trembler le mur.',
    'La cible est intacte. Merci {p}.',
    '{p} visait sûrement la tireuse à bière.',
    '{p} invente le lancer décoratif.',
    'On demande un médecin pour le bras {de}.',
    '{p} entretient le suspense. Et le plâtre.',
    'Même les yeux fermés, c’était jouable.',
    '{p} garde ses forces pour l’apéro.',
    'Rien. Le néant. Le grand vide.',
    'Le mur porte plainte contre {p}.',
  ],
  [
    'Propre, sans plus.',
    '{p} fait tourner la boutique.',
    'Ça avance chez {p}, doucement.',
    'Service minimum assuré par {p}.',
    'Pas beau, mais ça compte.',
    '{p} gratte ce qu’il y a à gratter.',
    '{p} reste dans la course.',
    'On prend. On ne fait pas la fine bouche.',
    'Du travail d’artisan signé {p}.',
  ],
  [
    'Appelez les pompiers, {p} brûle tout !',
    'Contrôle antidopage pour {p}.',
    '{p} ne joue plus au même jeu que les autres.',
    'Vérifiez les fléchettes {de} !',
    'Les gradins sont debout pour {p} !',
    '{p} met la table, sert et débarrasse.',
    'Énorme volée {de} !',
    'Quelqu’un a filmé ?!',
    'Éloignez les rideaux, {p} est en feu !',
  ],
];

const SPECIAL = {
  // Sans nom : au tableau, le bouton peut être pressé avant la première touche
  // du joueur, donc encore au nom du précédent.
  mexicaine: ['MEXICAINE ! Tout le bar danse.', 'Une mexicaine, sortez les sombreros !'],
  gaufre: ['Une belle gaufre, bien dorée.', 'GAUFRE ! Quelqu’un a du sucre ?'],
  bust: ['Trop gourmand : {p} dépasse et repart à zéro.', '{p} avait les yeux plus gros que le ventre.'],
  halved: ['Coupé en deux ! Ça fait mal à voir.', '{p} vient de perdre la moitié de sa vie.'],
  out: ['{out} prend la porte. Merci d’être passé.', 'Rideau pour {out}. Le bar est ouvert.'],
};

const pick = (list, n) => list[n % list.length];
export const de = name => (/^[aeiouyhàâäéèêëîïôöùûü]/i.test(name) ? `d’${name}` : `de ${name}`);

export function comment(turn, { level, facts }) {
  const n = turn.id + (turn.salt ?? 0);
  const special = facts.find(f => SPECIAL[f.type]);
  return pick(special ? SPECIAL[special.type] : LINES[level], n)
    .replaceAll('{p}', turn.player)
    .replaceAll('{de}', de(turn.player))
    .replaceAll('{out}', special?.name ?? '');
}

// Des vannes prêtes à lancer, selon ce qui vient de se passer. 60 caractères
// maximum, nom compris (limite du serveur).
const TAUNTS = [
  [
    'VAR ! VAR ! VAR !', 'La cible, c’est le truc rond', 'Rends les fléchettes, {p}', 'Le mur n’a rien demandé',
    'Ma grand-mère fait mieux. Sans lunettes', 'On t’a vu hier soir, {p}…', 'Il faut les lâcher, les fléchettes ?',
    'Minute de silence', '{p}, c’est ma tournée. De mouchoirs',
  ],
  [
    'Mouais.', 'Allez {p}, on se réveille !', 'C’est mou tout ça', 'Un peu de spectacle !', 'J’ai payé ma place, moi',
    'Tout ça pour ça ?', 'Encore un effort {p}', 'Ça passe crème', 'Qui remet une tournée ?',
  ],
  [
    'QUEL BRAS !', 'Contrôle antidopage !', '{p} président !', 'C’est du vol !', 'Quelqu’un a filmé ??',
    'Je veux un maillot {de}', 'Arrêtez le match, c’est fini', 'Il fait chaud ou c’est {p} ?', 'ILS SONT LÀ !',
  ],
];

export function taunts(player, level, shuffle, count = 5) {
  const list = TAUNTS[level];
  return Array.from({ length: count }, (_, i) => pick(list, shuffle * count + i))
    .map(line => line.replaceAll('{p}', player).replaceAll('{de}', de(player)))
    .filter((line, i, all) => line.length <= 60 && all.indexOf(line) === i);
}

// Ce que les joueurs répondent aux gradins.
const COMEBACKS = [
  'C’était voulu', 'Merci le public !', 'Chut, je vise', 'Regarde et apprends', 'Viens le faire, toi',
  'J’ai eu du soleil', 'Tu paries contre moi ??', 'C’est l’échauffement', 'La prochaine est pour toi',
  'Je t’ai entendu', 'Remets une tournée', 'On en reparle à la fin', 'Trop de vent ici', 'Notez bien celle-là',
  'Même pas mal', 'Continuez, j’adore',
];
export const comebacks = (shuffle, count = 4) =>
  Array.from({ length: count }, (_, i) => pick(COMEBACKS, shuffle * count + i));

export const AWARDS = {
  oracle: { title: 'L’Oracle', text: n => `${n} jetons, tout était écrit` },
  girouette: { title: 'La Girouette', text: n => `écharpe retournée ${n} fois` },
  pigeon: { title: 'Le Pigeon', text: n => `${n} pari${n > 1 ? 's' : ''} dans le vent` },
  gueule: { title: 'La Grande Gueule', text: n => `${n} vanne${n > 1 ? 's' : ''} lancée${n > 1 ? 's' : ''}` },
  maraicher: { title: 'Le Maraîcher', text: n => `${n} projectile${n > 1 ? 's' : ''} lancé${n > 1 ? 's' : ''}` },
};
