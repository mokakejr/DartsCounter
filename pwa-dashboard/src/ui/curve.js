// Des courbes lisses : on adoucit la série, on en garde quelques points, puis on
// passe par eux en courbes de Bézier. Le dernier point reste exact.

/** [[index, valeur adoucie], …], sans les trous du début. */
export function smooth(series, sigma) {
  const first = series.findIndex(v => v != null);
  const v = series.slice(first);
  const spread = sigma * Math.max(1, v.length / 48), reach = Math.ceil(spread * 3);
  const soft = v.map((_, i) => {
    let sum = 0, weight = 0;
    for (let k = -reach; k <= reach; k++) {
      const w = Math.exp((-k * k) / (2 * spread * spread));
      sum += w * v[Math.max(0, Math.min(v.length - 1, i + k))];
      weight += w;
    }
    return sum / weight;
  });
  const gap = v.at(-1) - soft.at(-1);
  return soft.map((y, i) => [first + i, y + gap * Math.max(0, 1 - (v.length - 1 - i) / 5)]);
}

/** Environ `n` points régulièrement espacés, le premier et le dernier compris. */
export function sample(points, n) {
  const step = Math.max(1, Math.floor(points.length / n));
  return points.filter((_, i) => i === 0 || (points.length - 1 - i) % step === 0);
}

export function path(points) {
  const f = v => v.toFixed(1);
  return points.reduce((d, to, i) => {
    if (!i) return `M${f(to[0])} ${f(to[1])}`;
    const from = points[i - 1], before = points[i - 2] ?? from, after = points[i + 1] ?? to;
    return `${d}C${f(from[0] + (to[0] - before[0]) / 6)} ${f(from[1] + (to[1] - before[1]) / 6)} `
      + `${f(to[0] - (after[0] - from[0]) / 6)} ${f(to[1] - (after[1] - from[1]) / 6)} ${f(to[0])} ${f(to[1])}`;
  }, '');
}
