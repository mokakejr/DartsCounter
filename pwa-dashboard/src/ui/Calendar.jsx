const DAY = 86400000;
const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const MONTH = new Intl.DateTimeFormat('fr-FR', { month: 'short' });

/** Une case par jour, à la couleur du joueur : plus il a joué, plus elle est claire.
 *  counts : { '2026-06-16': 6 } ; la dernière colonne est la semaine en cours. */
export default function Calendar({ counts, weeks }) {
  const today = new Date(new Date().setHours(12, 0, 0, 0));
  const monday = new Date(today.getTime() - ((today.getDay() + 6) % 7) * DAY - (weeks - 1) * 7 * DAY);
  const columns = Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => new Date(monday.getTime() + (w * 7 + d) * DAY)));
  // Le nom du mois se pose sur la première semaine qui en contient le 1er, sauf tout à droite.
  const months = columns.flatMap((days, w) => {
    const first = days.find(d => d.getDate() === 1);
    return first && w < weeks - 2 ? [[w, MONTH.format(first)]] : [];
  });
  return (
    <div className="cal" style={{ '--weeks': weeks }} role="img" aria-label={`Parties des ${weeks} dernières semaines`}>
      {months.map(([w, name]) => <small key={w} style={{ gridColumn: `${w + 1} / span 4` }}>{name}</small>)}
      {columns.map((days, w) => days.map((day, d) => day <= today && (
        <i key={`${w}-${d}`} data-n={Math.min(4, counts[iso(day)] ?? 0)} style={{ gridColumn: w + 1, gridRow: d + 2 }}
          title={counts[iso(day)] ? `${day.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} : ${counts[iso(day)]}` : undefined} />
      )))}
    </div>
  );
}
