import { useEffect, useRef, useState } from 'react';
import { censorName } from '../censor.js';
import Mascot, { mascotFor } from '../watch/Mascot.jsx';
import './CrowdOverlay.css';

// MAQUETTE : trois façons de montrer qui regarde (localStorage.dartsCrowdLook)
const look = () => localStorage.getItem('dartsCrowdLook') ?? '1';

export default function CrowdOverlay({ crowd, current, muted }) {
  const { fans, players, news } = crowd;
  const color = name => (players.includes(name) ? `var(--cat-${(players.indexOf(name) % 8) + 1})` : null);
  const here = Object.entries(fans).filter(([, f]) => f.online);
  const mine = here.filter(([, f]) => f.side === current);
  const [shown, setShown] = useState(null);
  const [turn, setTurn] = useState(null);
  const timers = useRef([]);

  useEffect(() => {
    if (!news) return undefined;
    setShown(news);
    const t = setTimeout(() => setShown(null), 3500);
    return () => clearTimeout(t);
  }, [news]);
  useEffect(() => {
    setTurn(current);
    timers.current.forEach(clearTimeout);
    timers.current = [setTimeout(() => setTurn(null), 3000)];
  }, [current]);

  if (muted || !here.length) return null;
  if (look() === '1') {
    if (!shown) return null;
    return (
      <div className="crowd-hello" key={shown.key}>
        <Mascot id={mascotFor(shown.name, fans[shown.name]?.avatar)} scarf={color(shown.side)} mood="cheer" />
        <p><b>{censorName(shown.name)}</b>{shown.side ? `est pour ${shown.side}` : 'vient regarder'}</p>
      </div>
    );
  }
  if (look() === '2') {
    if (!turn || !mine.length) return null;
    return (
      <div className="crowd-cheer" key={turn}>
        <p style={{ background: color(turn) }}>{mine.length > 1 ? `${mine.length} fans avec ${turn}` : `${censorName(mine[0][0])} est avec ${turn}`}</p>
        <div>{mine.slice(0, 5).map(([who, f], i) => <span key={who} style={{ '--i': i }}><Mascot id={mascotFor(who, f.avatar)} scarf={color(turn)} mood="cheer" /></span>)}</div>
      </div>
    );
  }
  return (
    <div className="crowd-side">
      {here.slice(0, 6).map(([who, f]) => (
        <span key={who} className={f.side === current ? 'crowd-side__on' : ''}>
          <Mascot id={mascotFor(who, f.avatar)} scarf={color(f.side)} mood={f.side === current ? 'cheer' : 'idle'} />
        </span>
      ))}
    </div>
  );
}
