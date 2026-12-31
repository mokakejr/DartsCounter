const TIERS = {
  Bronze: ['Bronze', '--tier-bronze'], Silver: ['Argent', '--tier-silver'], Gold: ['Or', '--tier-gold'],
  Platinum: ['Platine', '--tier-platinum'], Diamond: ['Diamant', '--tier-diamond'],
  Champion: ['Champion', '--tier-champion'], 'Grand Champion': ['Grand champion', '--tier-grand-champion'],
};
export const tierName = tier => TIERS[tier]?.[0] ?? tier;
const named = (tier, division) => tierName(tier) + (division ? ` ${'I'.repeat(division)}` : '');
export const rankName = rank => named(rank.tier, rank.division);
export const nextName = rank => named(rank.next_tier, rank.next_division);
/** « Platinum II », tel que le serveur l'archive, vers { tier, division }. */
export const parseRank = label => {
  const [, tier, roman] = label.match(/^(.*?)(?: (I{1,3}))?$/);
  return { tier, division: roman?.length ?? 0 };
};

const at = deg => {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${(50 + 38 * Math.cos(a)).toFixed(1)} ${(50 + 38 * Math.sin(a)).toFixed(1)}`;
};
const PARTS = [0, 120, 240].map(from => `M ${at(from + 7)} A 38 38 0 0 1 ${at(from + 113)}`);

/** Trois parts d'anneau : la division dans le palier, comme une marque de Cricket. */
export function RankRing({ rank, size }) {
  const lit = rank.division || (rank.tier === 'Bronze' ? 1 : 3);
  return (
    <svg className="ring" viewBox="0 0 100 100" role="img" aria-label={rankName(rank)}
      style={{ width: size, height: size, '--tier': `var(${TIERS[rank.tier]?.[1] ?? '--text'})` }}>
      {PARTS.map((d, i) => <path key={d} className={i < lit ? 'is-on' : undefined} d={d} />)}
    </svg>
  );
}
