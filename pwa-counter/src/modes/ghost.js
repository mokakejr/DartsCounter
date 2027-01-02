// Le fantôme : au 301 ou au 501 joué seul, la meilleure partie de quelqu'un,
// rejouée tour par tour à côté de la sienne. ghost = { name, date, darts, left },
// `left` étant ce qu'il lui restait après chacun de ses tours.

/** Ce qui reste au fantôme après `turns` tours ; arrivé à zéro, il y reste. */
export const ghostLeft = (ghost, start, turns) => (turns < 1 ? start : ghost.left[Math.min(turns, ghost.left.length) - 1]);

/** L'écart, une fois nos `turns` tours joués : positif si on est devant. */
export const lead = (ghost, start, turns, mine) => ghostLeft(ghost, start, turns) - mine;
