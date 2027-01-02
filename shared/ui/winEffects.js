// Les effets de victoire gagnés avec les niveaux. Chacun reçoit canvas-confetti
// déjà chargé, et la couleur du gagnant ; il rend les tirs : [attente, options].
// Tout est à plat, sans relief.
const DART = 'M9 44L7 22L2 10L2 0L9 6L16 0L16 10L11 22Z'; // la pointe en bas
// Une pluie : deux à la fois, tout le long du haut de l'écran.
const rain = (shapes, colors, more) => Array.from({ length: 32 }, (_, i) => [i * 55, {
  particleCount: 2, startVelocity: 8, spread: 60, ticks: 280, gravity: 1.4, origin: { x: ((i * 0.37) % 1), y: -0.08 }, shapes, colors, flat: true, ...more,
}]);

export const WIN_EFFECTS = {
  confettis: ({ color }) => [[0, 0.1, 60], [0, 0.9, 120], [450, 0.5, 90], [900, 0.2, 75], [900, 0.8, 105]].map(([t, x, angle]) => [t, { particleCount: 60, spread: 70, startVelocity: 48, angle, origin: { x, y: 0.75 }, colors: [color, '#F4F3EF', '#FF9F1C'] }]),
  flechettes: ({ color, path }) => rain([path(DART)], [color, '#F4F3EF'], { scalar: 2.8 }),
  bulles: () => [0, 300, 600, 900, 1200, 1500].map(t => [t, { particleCount: 16, startVelocity: 20, spread: 80, ticks: 240, gravity: -0.5, decay: 0.94, scalar: 2.2, flat: true, origin: { x: 0.1 + ((t / 300) * 0.37) % 0.8, y: 1.05 }, shapes: ['circle'], colors: ['#FFC93C', '#FFF3CF', '#FF9F1C'] }]),
  eclats: ({ color }) => [[0, 0.5, 0.35], [380, 0.22, 0.5], [620, 0.78, 0.45], [1000, 0.5, 0.25], [1300, 0.35, 0.6]].map(([t, x, y]) => [t, { particleCount: 46, spread: 360, startVelocity: 26, gravity: 0.25, ticks: 90, decay: 0.92, scalar: 1.5, flat: true, origin: { x, y }, shapes: ['star'], colors: [color, '#F4F3EF', '#FFC93C'] }]),
  centquatrevingt: ({ color, word }) => rain(['#F4F3EF', color].map(c => word('180', c)), [color], { scalar: 4, particleCount: 1 }),
};

/** Joue un effet ; rend de quoi l'arrêter si on quitte l'écran. */
export function fireWin(confetti, id, color) {
  const word = (text, fill) => confetti.shapeFromText({ text, color: fill, scalar: 4, fontFamily: 'Anton, sans-serif' });
  const shots = WIN_EFFECTS[id]?.({ color: color || '#FF2D3F', path: path => confetti.shapeFromPath({ path }), word }) ?? [];
  const timers = shots.map(([wait, options]) => setTimeout(() => confetti(options), wait));
  return () => timers.forEach(clearTimeout);
}
