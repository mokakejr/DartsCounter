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

/** Ce que mes niveaux ont ouvert : un décor derrière mon perso, un effet quand je gagne. */
export default function Rewards({ name, fighter, color, decor, victory, onDecor, onVictory }) {
  const { data, error, reload } = useApi(`rewards:${name}`, () => fetchRewards(name));
  if (!data) return error ? <button type="button" className="go go--calm" onClick={reload}>Réessayer</button> : <span className="spinner" />;
  const of = kind => [{ id: null, name: 'Aucun', lv: 0 }, ...data.rewards.filter(r => r.kind === kind)];
  const option = (r, worn, pick, children) => {
    const on = (worn ?? null) === r.id, closed = r.lv > data.level && !on;
    return (
      <button key={r.name} type="button" role="radio" aria-checked={on} disabled={closed} aria-label={closed ? `${r.name}, au niveau ${r.lv}` : r.name} onClick={() => pick(r.id)}>
        {children}<b><Fit>{r.name}</Fit></b>{closed ? <em>niveau {r.lv}</em> : on && <CricketMark marks={3} />}
      </button>
    );
  };
  return (
    <div className="gifts">
      <h2>Décor</h2>
      <div className="gifts__decors" role="radiogroup" aria-label="Décor">
        {of('decor').map(r => option(r, decor, onDecor, <><Decor id={r.id} /><img alt="" src={fighterImage(fighter)} /></>))}
      </div>
      <h2>Quand je gagne</h2>
      <div className="gifts__wins" role="radiogroup" aria-label="Quand je gagne">
        {of('victory').map(r => option(r, victory, id => { onVictory(id); if (id) play(id, color); }))}
      </div>
    </div>
  );
}
