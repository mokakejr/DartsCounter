import CricketMark from '../../../shared/ui/CricketMark.jsx';
import Decor from '../../../shared/ui/Decor.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import { fireWin } from '../../../shared/ui/winEffects.js';
import { fetchRewards } from '../api/players.js';
import { isReducedAnimations } from '../lib/performanceMode.js';
import { useApi } from '../lib/useApi.js';
import { fighterImage } from '../ui/fighters.js';
import './Rewards.css';

const play = (id, color) => !isReducedAnimations() && import('canvas-confetti').then(m => fireWin(m.default, id, color)).catch(() => {});

/** Ce que mes rangs et mes niveaux ont ouvert : un décor derrière mon perso, un effet quand je gagne. */
export default function Rewards({ name, fighter, color, decor, victory, onDecor, onVictory }) {
  const { data, error, reload } = useApi(`rewards:${name}`, () => fetchRewards(name));
  if (!data) return error ? <button type="button" className="go go--calm" onClick={reload}>Réessayer</button> : <span className="spinner" />;
  const none = { id: null, name: 'Aucun', open: true };
  const ranks = data.rewards.filter(r => r.tier), decors = data.rewards.filter(r => r.kind === 'decor' && r.lv), wins = data.rewards.filter(r => r.kind === 'victory');
  const option = (r, worn, pick, children) => {
    const on = (worn ?? null) === r.id, closed = !r.open && !on, when = r.tier ? 'à atteindre' : `niveau ${r.lv}`;
    return (
      <button key={r.name} type="button" role="radio" aria-checked={on} disabled={closed} aria-label={closed ? `${r.name}, pas encore gagné, ${when}` : r.name} onClick={() => pick(r.id)}>
        {children}<b><Fit>{r.name}</Fit></b>{closed ? <em>{when}</em> : on && <CricketMark marks={3} />}
      </button>
    );
  };
  const scene = r => option(r, decor, onDecor, <><Decor id={r.id} /><img alt="" src={fighterImage(fighter)} /></>);
  return (
    <div className="gifts">
      <h2>Décors de rang</h2>
      <p>Plus tu montes, plus c’est beau. Un rang atteint une fois, son décor reste à toi.</p>
      <div className="gifts__decors gifts__decors--ranks" role="radiogroup" aria-label="Décors de rang">{ranks.map(scene)}</div>
      <h2>Décors de niveau</h2>
      <div className="gifts__decors" role="radiogroup" aria-label="Décors de niveau">{[none, ...decors].map(scene)}</div>
      <h2>Quand je gagne</h2>
      <div className="gifts__wins" role="radiogroup" aria-label="Quand je gagne">
        {[none, ...wins].map(r => option(r, victory, id => { onVictory(id); if (id) play(id, color); }))}
      </div>
    </div>
  );
}
