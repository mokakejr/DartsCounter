import { Link } from 'react-router-dom';
import CricketMark from '../../../shared/ui/CricketMark.jsx';
import Decor from '../../../shared/ui/Decor.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import capsule from '../../../shared/ui/capsule.webp';
import { fireWin } from '../../../shared/ui/winEffects.js';
import { fetchRewards } from '../api/players.js';
import { isReducedAnimations } from '../lib/performanceMode.js';
import { useApi } from '../lib/useApi.js';
import { fighterImage } from '../ui/fighters.js';
import './Rewards.css';

const play = (id, color) => !isReducedAnimations() && import('canvas-confetti').then(m => fireWin(m.default, id, color)).catch(() => {});
const NONE = { id: null, name: 'Aucun', open: true };

/** Ce que ce joueur a gagné et ce qu'il lui reste à gagner, d'un genre. */
function Choice({ name, kind, children }) {
  const { data, error, reload } = useApi(`rewards:${name}`, () => fetchRewards(name));
  if (!data) return error ? <button type="button" className="go go--calm" onClick={reload}>Réessayer</button> : <span className="spinner" />;
  return <div className="gifts">{children(data.rewards.filter(r => r.kind === kind))}</div>;
}

function Option({ reward: r, worn, onPick, children }) {
  const on = (worn ?? null) === r.id, closed = !r.open && !on, when = r.tier ? `rang ${r.tier}` : `niveau ${r.lv}`;
  return (
    <button type="button" role="radio" aria-checked={on} disabled={closed} aria-label={closed ? `${r.name}, pas encore gagné, ${when}` : r.name} onClick={() => onPick(r.id)}>
      {children}<b><Fit>{r.name}</Fit></b>{closed ? <em>{when}</em> : on && <CricketMark marks={3} />}
    </button>
  );
}

/** Mes fonds, vivants derrière mon perso : ceux des rangs, des niveaux et de la boutique. */
export function Decors({ name, fighter, decor, onDecor }) {
  return (
    <Choice name={name} kind="decor">
      {all => {
        const has = r => r.open || r.id === decor;
        const row = list => list.map(r => <Option key={r.name} reward={r} worn={decor} onPick={onDecor}><Decor id={r.id} /><img alt="" src={fighterImage(fighter)} /></Option>);
        const left = all.filter(r => !has(r) && !r.rarity), toBuy = all.filter(r => !has(r) && r.rarity).length;
        return (
          <>
            <h2>Mes fonds</h2>
            <div className="gifts__decors" role="radiogroup" aria-label="Mes fonds">{row([NONE, ...all.filter(has)])}</div>
            {toBuy > 0 && <Link to="/boutique" className="gifts__shop"><img alt="" src={capsule} /><span><b>{toBuy} autres à la boutique</b>Contre les capsules de tes parties</span></Link>}
            {left.length > 0 && <><h2>À mériter</h2><div className="gifts__decors" role="group" aria-label="À mériter">{row(left)}</div></>}
          </>
        );
      }}
    </Choice>
  );
}

/** L'effet plein écran quand je gagne. */
export function Victories({ name, color, victory, onVictory }) {
  return (
    <Choice name={name} kind="victory">
      {all => (
        <>
          <h2>Quand je gagne</h2>
          <div className="gifts__wins" role="radiogroup" aria-label="Quand je gagne">
            {[NONE, ...all].map(r => <Option key={r.name} reward={r} worn={victory} onPick={id => { onVictory(id); if (id) play(id, color); }} />)}
          </div>
        </>
      )}
    </Choice>
  );
}
