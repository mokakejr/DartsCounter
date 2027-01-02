import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Capsules from '../../../shared/ui/Capsules.jsx';
import CricketMark from '../../../shared/ui/CricketMark.jsx';
import Decor from '../../../shared/ui/Decor.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import capsule from '../../../shared/ui/capsule.webp';
import { updateProfile } from '../api/players.js';
import { buyItem, fetchShop } from '../api/shop.js';
import crown from '../assets/shop-couronne.webp';
import { fmt, plural } from '../lib/format.js';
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
function Try({ item, balance, aimed, onAim, onClose, onBought }) {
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
    <Sheet tall title={item.name} onClose={onClose} className={`sheet__in try try--${item.rarity}`} style={{ '--seat': player.accent_color ?? fighterColor(player.fighter) }}>
      <Decor id={item.id} />
      <LiveFighter fighter={player.fighter} auto cue={state === 'new' ? 'new' : undefined} />
      {state === 'new' && !isReducedAnimations() && <><i className="burst" aria-hidden="true" /><Rain /></>}
      <div className="try__say">
        {state === 'new' ? <b className="try__mine">C’est à toi</b> : <Rarity of={item.rarity} />}
        <h2><Fit>{item.name}</Fit></h2>
        {item.owned
          ? <button type="button" className="go" disabled={worn || state === 'working'} onClick={wear}>{worn ? 'Tu le portes' : 'Le mettre'}</button>
          : missing > 0
            ? <><p className="try__path"><Price item={item} /><span>Encore {fmt(missing)}, environ {plural(Math.ceil(missing / PER_GAME), 'partie')}</span></p><i className="goal__bar" style={{ '--part': balance / item.price }}><i /><img alt="" src={capsule} /></i><button type="button" className="go" disabled={aimed} onClick={onAim}>{aimed ? 'C’est ton objectif' : 'En faire mon objectif'}</button></>
            : <><button type="button" className="go shine" disabled={state === 'working'} onClick={() => (asked ? buy() : ask(true))}>{asked ? 'Oui, acheter' : 'Acheter'} <Price item={item} /></button><p>{asked ? 'Un achat ne se rend pas.' : `Il t’en restera ${fmt(balance - item.price)}.`}</p></>}
        {!['idle', 'working', 'new'].includes(state) && <p role="alert">{state}</p>}
      </div>
    </Sheet>
  );
}

const GOAL = 'boutique:objectif'; // le fond que je vise, sur cet appareil
/** Ce que je vise : celui que j'ai choisi, sinon le plus beau que je n'ai pas. */
const goalOf = (items, chosen) => items.find(i => i.id === chosen && !i.owned) ?? items.find(i => !i.owned);

/** Mon objectif, et le chemin qu'il reste. */
function Goal({ item, balance, onOpen }) {
  const part = Math.min(1, balance / item.price), missing = item.price - balance;
  return (
    <button type="button" className={`goal${missing <= 0 ? ' goal--ready' : ''}`} onClick={onOpen}>
      <span className="goal__view"><Decor id={item.id} /></span>
      <span className="goal__say">
        <small>{missing > 0 ? 'Ton objectif' : 'Tu peux te l’offrir'}</small>
        <b><Fit>{item.name}</Fit></b>
        <i className="goal__bar" style={{ '--part': part }}><i /><img alt="" src={capsule} /></i>
        <small>{missing > 0 ? `Encore ${fmt(missing)}, environ ${plural(Math.ceil(missing / PER_GAME), 'partie')}` : `${fmt(item.price)} sur ${fmt(balance)} capsules`}</small>
      </span>
    </button>
  );
}

function Item({ item, goal, onOpen, big }) {
  const { player } = useAuth();
  return (
    <button type="button" className={`item item--${item.rarity}`} onClick={onOpen}>
      <span className="item__in">
        <Decor id={item.id} /><img alt="" src={fighterImage(player.fighter)} />
        <span className="item__say">
          {big && <Rarity of={item.rarity} />}
          <b><Fit>{item.name}</Fit></b>
          {item.owned ? <small>{player.decor === item.id ? 'Tu le portes' : 'À toi'}</small> : <Price item={item} />}
        </span>
        {item.owned ? <CricketMark marks={3} /> : goal && <em className="item__goal">Objectif</em>}
      </span>
    </button>
  );
}

const Earn = ({ image, title, list, children }) => (
  <article><img alt="" src={image} /><h3>{title}</h3><ul>{list.map(r => <li key={r.label}>{r.label}<Capsules n={r.amount} plus /></li>)}</ul><p>{children}</p></article>
);

function Shelves({ shop, reload }) {
  const { player } = useAuth();
  const [bought, setBought] = useState(null); // la boutique après un achat, sans attendre de la relire
  const [open, setOpen] = useState(null);
  const [chosen, choose] = useState(() => localStorage.getItem(GOAL));
  useEffect(() => setBought(null), [shop]);
  const now = bought ?? shop;
  const left = useCountdown(now.until);
  const deal = now.items.find(i => i.id === now.deal), shown = now.items.find(i => i.id === open), goal = goalOf(now.items, chosen);
  const aim = id => { localStorage.setItem(GOAL, id); choose(id); };
  const earn = () => document.getElementById('gagner').scrollIntoView({ behavior: 'smooth' });
  return (
    <main className="page shop" style={{ '--seat': player.accent_color ?? fighterColor(player.fighter) }}>
      <section className={`deal deal--${deal.rarity}`}>
        <Decor id={deal.id} /><LiveFighter fighter={player.fighter} auto />
        <header className="deal__top"><h1>Boutique</h1><button type="button" className="purse" onClick={earn} aria-label={`${fmt(now.balance)} capsules, comment en gagner`}><Capsules n={now.balance} /></button></header>
        <div className="deal__foot">
          <p><Rarity of={deal.rarity} /><span>Fond du jour, encore {left}</span></p>
          <h2><Fit>{deal.name}</Fit></h2>
          <button type="button" className="go shine" onClick={() => setOpen(deal.id)}>{deal.owned ? 'À toi' : <>Je le veux <Price item={deal} /></>}</button>
        </div>
      </section>
      <div className="shop__mine">
        {goal && <Goal item={goal} balance={now.balance} onOpen={() => setOpen(goal.id)} />}
        {now.won.map((w, i) => <p key={i} className="won"><img alt="" src={crown} /><span><b>{w.label}</b>Ton prix est arrivé</span><Capsules n={w.amount} plus /></p>)}
      </div>
      {Object.entries(RARITY).map(([rarity, [, many]]) => {
        const items = now.items.filter(i => i.rarity === rarity);
        return (
          <section key={rarity} className={`shelf shelf--${rarity}`}>
            <h2>{many}<small>{items.filter(i => i.owned).length} sur {items.length}</small></h2>
            <div>{items.map(i => <Item key={i.id} item={i} big={rarity === 'legendaire'} goal={i === goal} onOpen={() => setOpen(i.id)} />)}</div>
          </section>
        );
      })}
      <section className="earn" id="gagner">
        <h2>Gagner des capsules</h2>
        <p>Elles se gagnent en jouant. Aucune ne s’achète.</p>
        <div>
          <Earn image={capsule} title="À chaque partie" list={now.rules}>Il faut être au moins deux à avoir un compte. Après {now.games_full} parties dans la journée, c’est moitié moins ; après {now.games_paid}, plus rien jusqu’à demain. Aujourd’hui, tu en es à {now.games_today}.</Earn>
          <Earn image={crown} title="Tournois et challenges" list={now.prizes}>Dès 4 inscrits pour un tournoi, 3 classés pour un challenge. Un prix de tournoi par jour, un de challenge par semaine.</Earn>
        </div>
      </section>
      <p className="shop__other">Les fonds de rang et de niveau ne sont pas à vendre : ils se méritent. <Link to="/profile" state={{ tab: 'Fond' }}>Voir mes fonds</Link></p>
      {shown && <Try key={shown.id} item={shown} balance={now.balance} aimed={shown === goal} onAim={() => aim(shown.id)} onClose={() => setOpen(null)} onBought={next => { if (next) setBought(next); reload(); }} />}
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
