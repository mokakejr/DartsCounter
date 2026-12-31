import { fetchEloSettings } from '../api/elo.js';
import { useApi } from '../lib/useApi.js';
import { fmt } from '../lib/format.js';
import { RankRing, tierName } from '../ui/Rank.jsx';
import { Note } from '../ui/bricks.jsx';
import './Guide.css';

const DIVIDED = ['Silver', 'Gold', 'Platinum', 'Diamond'];

/** Les paliers viennent des réglages du serveur : [palier, plancher, plafond]. */
function tiers({ bronze_ceiling: floor, rank_tier_value: step, champion_multiplier: champion }) {
  const top = floor + DIVIDED.length * step, last = top + champion * step;
  return [['Bronze', null, floor], ...DIVIDED.map((t, i) => [t, floor + i * step, floor + (i + 1) * step]), ['Champion', top, last], ['Grand Champion', last, null]].reverse();
}
/** De combien une partie peut bouger l'Elo, selon le nombre de parties jouées. */
function weights({ k_factors: ks, k_thresholds: at }) {
  return ks.map((k, i) => [i === 0 ? `les ${at[0]} premières parties` : i < at.length ? `de la ${at[i - 1] + 1}e à la ${at[i]}e` : `après ${at[i - 1]} parties`, k]);
}

export default function RankGuide() {
  const { data, error, reload } = useApi('elo-settings', fetchEloSettings);
  return (
    <main className="page guide">
      <h1>Les rangs</h1>
      <p>L’Elo dit ton niveau. Bats plus fort que toi, il monte beaucoup. Perds contre plus faible, il descend beaucoup.</p>
      {error && <Note onRetry={reload}>Impossible de charger les rangs.</Note>}
      {data && (
        <section className="board">
          <header className="board__head"><h2>Les paliers</h2><i>Elo</i></header>
          {tiers(data).map(([tier, from, to]) => (
            <div key={tier} className="board__row"><RankRing rank={{ tier, division: 0 }} size={44} /><b className="board__name">{tierName(tier)}{DIVIDED.includes(tier) && <small>trois marches de {fmt(data.rank_tier_value / 3)} points</small>}</b><strong className="guide__range">{from === null ? `moins de ${fmt(to)}` : to === null ? `${fmt(from)} et plus` : fmt(from)}</strong></div>
          ))}
        </section>
      )}
      <section className="guide__text">
        <h2>Comment on gagne des points</h2>
        <p>À trois ou plus, chaque partie compte comme un duel contre chacun des autres. Tu gagnes des points contre ceux que tu as battus et tu en perds contre ceux qui t’ont battu.</p>
        <p>Les duels se jouent au score. Le vainqueur de la partie gagne tous les siens, même s’il était derrière au score, comme sur un Shanghai.</p>
        {data && <p>Un gros score fait gagner plus, un score raté fait perdre plus : de {fmt(data.perf_multiplier_min * 100)} % à {fmt(data.perf_multiplier_max * 100)} % des points. Si un Shanghai a coupé la partie, ça ne joue pas.</p>}
        <p>Tu as un Elo général et un Elo par jeu. Tu peux être Diamant au Cricket et Bronze au Shanghai.{data && ` Tout le monde part de ${fmt(data.starting_rating)}.`}</p>
        <h2>Au début, ça bouge vite</h2>
        <p>Tes premières parties pèsent plus lourd, pour que ton Elo rejoigne vite ton niveau.</p>
        {data && <ul>{weights(data).map(([when, k]) => <li key={when}><span>{when}</span><b>{fmt(k)} points au plus par duel</b></li>)}</ul>}
      </section>
    </main>
  );
}
