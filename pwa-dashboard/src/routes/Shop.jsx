import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Capsules from '../../../shared/ui/Capsules.jsx';
import CricketMark from '../../../shared/ui/CricketMark.jsx';
import Decor from '../../../shared/ui/Decor.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import capsule from '../../../shared/ui/capsule.webp';
import { updateProfile } from '../api/players.js';
import { buyItem, fetchShop } from '../api/shop.js';
import { fmt } from '../lib/format.js';
import { isReducedAnimations } from '../lib/performanceMode.js';
import { useApi } from '../lib/useApi.js';
import { useAuth } from '../lib/useAuth.jsx';
import { useCountdown } from '../lib/useCountdown.js';
import { usePlayers } from '../lib/usePlayers.jsx';
import LiveFighter from '../ui/LiveFighter.jsx';
import Sheet from '../ui/Sheet.jsx';
import { fighterImage } from '../ui/fighters.js';
import { fighterColor } from '../lib/usePlayers.jsx';
import './Shop.css';

const RARITY = { legendaire: ['Légendaire', 'Légendaires'], epique: ['Épique', 'Épiques'], rare: ['Rare', 'Rares'], commun: ['Commun', 'Communs'] };
const PER_GAME = 17; // ce que rapporte une partie en moyenne (scripts/simulate_capsules.py)
const Rarity = ({ of }) => <span className={`rarity rarity--${of}`}>{RARITY[of][0]}</span>;
const Price = ({ item }) => <span className="price">{item.was && <s>{fmt(item.was)}</s>}<Capsules n={item.price} /></span>;

/** Les capsules qui pleuvent, à l'achat. */
const Rain = () => <div className="rain" aria-hidden="true">{Array.from({ length: 22 }, (_, i) => <img key={i} alt="" src={capsule} style={{ left: `${(i * 37) % 100}%`, width: 26 + (i * 13) % 34, animationDelay: `${(i * 0.13) % 1.1}s` }} />)}</div>;

/** Un fond en grand, porté par mon perso : on l'essaie, on l'achète, on le met. */
function Try({ item, balance, onClose, onBought }) {
  const { player, token, updatePlayer } = useAuth();
  const { refresh } = usePlayers();
  const [state, setState] = useState('idle'); // idle | working | new | <erreur>
  const busy = useRef(false);
  const [asked, ask] = useState(false);
  const missing = item.price - balance, worn = player.decor === item.id;

  async function act(job) {
    if (busy.current) return; // deux appuis d'affilée
    busy.current = true;
    setState('working');
    try { await job(); } catch (e) { setState(e.status === 409 ? 'Le prix vient de changer. Regarde encore.' : e.status === 402 ? 'Il te manque des capsules.' : 'Ça n’a pas marché. Réessaie.'); if (e.status === 409) onBought(); }
    busy.current = false;
  }
  const buy = () => act(async () => { onBought(await buyItem(token, item.id, item.price)); setState('new'); });
  const wear = () => act(async () => { updatePlayer(await updateProfile(token, { decor: item.id })); refresh(); setState('idle'); });

  return (
    <Sheet tall title={item.name} onClose={onClose} className="sheet__in try" style={{ '--seat': player.accent_color ?? fighterColor(player.fighter) }}>
      <Decor id={item.id} />
      <LiveFighter fighter={player.fighter} auto cue={state === 'new' ? 'new' : undefined} />
      {state === 'new' && !isReducedAnimations() && <Rain />}
      <div className="try__say">
        {state === 'new' ? <b className="try__mine">C’est à toi</b> : <Rarity of={item.rarity} />}
        <h2><Fit>{item.name}</Fit></h2>
        {item.owned
          ? <button type="button" className="go" disabled={worn || state === 'working'} onClick={wear}>{worn ? 'Tu le portes' : 'Le mettre'}</button>
          : missing > 0
            ? <><button type="button" className="go" disabled><Price item={item} /></button><p>Il t’en manque {fmt(missing)}, environ {Math.ceil(missing / PER_GAME)} parties.</p></>
            : <><button type="button" className="go" disabled={state === 'working'} onClick={() => (asked ? buy() : ask(true))}>{asked ? 'Oui, acheter' : 'Acheter'} <Price item={item} /></button><p>{asked ? 'Un achat ne se rend pas.' : `Il t’en restera ${fmt(balance - item.price)}.`}</p></>}
        {!['idle', 'working', 'new'].includes(state) && <p role="alert">{state}</p>}
      </div>
    </Sheet>
  );
}

function Shelves({ shop, reload }) {
  const { player } = useAuth();
  const [bought, setBought] = useState(null); // la boutique après un achat, sans attendre de la relire
  const [open, setOpen] = useState(null);
  useEffect(() => setBought(null), [shop]);
  const now = bought ?? shop;
  const left = useCountdown(now.until);
  const deal = now.items.find(i => i.id === now.deal), shown = now.items.find(i => i.id === open);
  const close = () => setOpen(null);
  return (
    <main className="page shop" style={{ '--seat': player.accent_color ?? fighterColor(player.fighter) }}>
      <header className="shop__top"><h1>Boutique</h1><a href="#gagner" className="shop__purse" onClick={e => { e.preventDefault(); document.getElementById('gagner').scrollIntoView({ behavior: 'smooth' }); }}><Capsules n={now.balance} /></a></header>
      <button type="button" className="deal" onClick={() => setOpen(deal.id)}>
        <Decor id={deal.id} /><LiveFighter fighter={player.fighter} auto />
        <span className="deal__chips"><em>Le fond du jour</em><em>encore {left}</em></span>
        <span className="deal__foot"><b><Fit>{deal.name}</Fit></b><Rarity of={deal.rarity} /><span className="go">{deal.owned ? 'À toi' : <Price item={deal} />}</span></span>
      </button>
      {Object.entries(RARITY).map(([rarity, [, many]]) => (
        <section key={rarity} className={`shelf shelf--${rarity}`}>
          <h2>{many}</h2>
          <div>
            {now.items.filter(i => i.rarity === rarity).map(i => (
              <button key={i.id} type="button" className="item" onClick={() => setOpen(i.id)}>
                <Decor id={i.id} /><img alt="" src={fighterImage(player.fighter)} />
                <span><b><Fit>{i.name}</Fit></b>{i.owned ? <small>{player.decor === i.id ? 'Tu le portes' : 'À toi'}</small> : <Price item={i} />}</span>
                {i.owned && <CricketMark marks={3} />}
              </button>
            ))}
          </div>
        </section>
      ))}
      <section className="earn" id="gagner">
        <h2>Gagner des capsules</h2>
        <p>Elles tombent à la fin de chaque partie. Aucune ne s’achète.</p>
        <ul>{now.rules.map(r => <li key={r.label}>{r.label}<Capsules n={r.amount} plus /></li>)}</ul>
        <p>Il faut être au moins deux à avoir un compte. Après {now.games_full} parties dans la journée, c’est moitié moins ; après {now.games_paid}, plus rien jusqu’à demain. Aujourd’hui, tu en es à {now.games_today}.</p>
      </section>
      <p className="shop__other">Les fonds de rang et de niveau ne sont pas à vendre : ils se méritent. <Link to="/profile" state={{ tab: 'Fond' }}>Voir mes fonds</Link></p>
      {shown && <Try key={shown.id} item={shown} balance={now.balance} onClose={close} onBought={next => { if (next) setBought(next); reload(); }} />}
    </main>
  );
}

/** La boutique : des fonds vivants, contre des capsules gagnées en jouant. */
export default function Shop() {
  const { token, player } = useAuth();
  const { data, error, reload } = useApi(player ? `shop:${player.id}` : null, () => fetchShop(token));
  if (!player) return <main className="page page--oops"><h1>Boutique</h1><p>Connecte-toi pour voir tes capsules.</p><Link className="go" to="/login">Connexion</Link></main>;
  if (!data) return error
    ? <main className="page page--oops"><h1>Boutique</h1><p>Elle ne répond pas.</p><button type="button" className="go" onClick={reload}>Réessayer</button></main>
    : <main className="page page--wait" aria-busy="true"><span className="spinner" /></main>;
  return <Shelves shop={data} reload={reload} />;
}
