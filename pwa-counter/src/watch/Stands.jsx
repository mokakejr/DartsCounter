import { useLayoutEffect, useRef } from 'react';
import { censorName } from '../censor.js';
import { reduced } from '../juice.js';
import Mascot, { mascotFor } from './Mascot.jsx';
import { HYPE_GOAL } from './useStands.js';
import { online } from './labels.js';
import './Stands.css';

const MAX_BUBBLES = 2; // une par étage ; le reste est dans l'historique
const NAMED = 12; // au-delà, les noms ne se liraient plus

/** Les gradins : la foule derrière sa barrière, qui parle, lance et réagit.
 *  La barrière se remplit quand ça s'agite ; pleine, c'est la ola. */
export default function Stands({ me, fans, chat, gauge, ola, colorOf, moodOf }) {
  const seated = online(fans).sort(([a], [b]) => (b === me) - (a === me));
  // Une bulle par personne : la dernière chose qu'elle a dite.
  const talking = new Map(chat.filter(m => m.fresh && !m.from_player).slice(-MAX_BUBBLES).map(m => [m.sender_id, m]));
  const lanes = [...talking.keys()]; // une bulle sur deux monte d'un cran

  return (
    <section className="stands" aria-label="Les gradins">
      <div className="stands__row" key={ola ?? 'calme'}>
        {seated.map(([name, fan], i) => {
          const said = talking.get(name);
          return (
            <div
              key={name}
              data-fan={name}
              className={`stands__fan${ola ? ' stands__fan--ola' : ''}`}
              style={{ '--i': i, '--beat': `${(i * 0.7) % 3}s` }}
            >
              {said && (
                <p
                  key={said.key}
                  className={`stands__bubble${lanes.indexOf(name) % 2 ? ' stands__bubble--high' : ''}${i > 1 && i >= seated.length / 2 ? ' stands__bubble--left' : ''}`}
                >
                  {said.message}
                </p>
              )}
              <Mascot id={mascotFor(name, fan.avatar)} scarf={colorOf(fan.side)} mood={said ? 'talk' : moodOf(fan)} />
              {(name === me || seated.length <= NAMED) && <span className="stands__name">{name === me ? 'Toi' : censorName(name)}</span>}
            </div>
          );
        })}
      </div>
      <div className="stands__fence" style={{ '--hype': Math.min(gauge / HYPE_GOAL, 1) }} />
    </section>
  );
}

/** Un objet lancé : il part de la mascotte et finit sur la cible. */
export function Projectile({ item, targetRef, onDone }) {
  const el = useRef(null);
  const done = useRef(onDone);
  useLayoutEffect(() => { done.current = onDone; });
  useLayoutEffect(() => {
    const finish = () => done.current(item.key);
    const seat = [...document.querySelectorAll('[data-fan]')].find(n => n.dataset.fan === item.from);
    const from = seat?.getBoundingClientRect();
    const to = targetRef.current?.getBoundingClientRect();
    if (reduced() || !from || !to) { finish(); return undefined; }

    const x0 = from.left + from.width / 2;
    const y0 = from.top + from.height / 3;
    const at = (x, y, rest) => `translate(${x}px, ${y}px) translate(-50%, -50%) ${rest}`;
    let frames;
    if (item.emote === '👏') { // on n'envoie pas ses mains : elles montent et s'effacent
      frames = [
        { transform: at(x0, y0, 'scale(0.4)'), opacity: 0 },
        { transform: at(x0, y0 - 50, 'scale(1.2)'), opacity: 1, offset: 0.3 },
        { transform: at(x0, y0 - 110, 'scale(1)'), opacity: 0 },
      ];
    } else {
      const spread = k => (((item.key * k) % 10) / 10 - 0.45) * 0.6;
      const x1 = to.left + to.width * (0.5 + spread(7));
      const y1 = to.top + to.height * (0.5 + spread(3));
      const spin = item.emote === '💨' ? 0 : 540;
      const steps = 8;
      frames = Array.from({ length: steps + 1 }, (_, k) => {
        const t = k / steps;
        const lift = Math.sin(Math.PI * t) * 90;
        return { transform: at(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - lift, `rotate(${spin * t}deg) scale(${1.5 - 0.5 * t})`) };
      });
    }
    const fly = el.current.animate(frames, { duration: 750, easing: 'linear', fill: 'forwards' });
    let end;
    fly.onfinish = () => {
      if (item.emote === '👏') { finish(); return; }
      const last = frames.at(-1).transform.replace(/scale\(.*\)/, '');
      if (item.emote === '🍅') el.current.classList.add('projectile--splat');
      end = el.current.animate(
        [{ transform: `${last} scale(1.6)`, opacity: 1 }, { transform: `${last} scale(1.2)`, opacity: 1, offset: 0.4 }, { transform: `${last} translateY(30px) scale(1)`, opacity: 0 }],
        { duration: item.emote === '🍅' ? 1300 : 500, easing: 'ease-out', fill: 'forwards' },
      );
      end.onfinish = finish;
    };
    return () => { fly.cancel(); end?.cancel(); };
  }, [item, targetRef]);

  return (
    <span ref={el} className="projectile" aria-hidden>
      <span className="projectile__glyph">{item.emote}</span>
      <svg className="projectile__splat" viewBox="0 0 60 60">
        <path d="M30 6C36 6 36 15 42 13C50 10 54 18 48 24C44 28 56 30 54 37C52 44 43 38 41 44C39 51 33 56 28 50C25 46 19 54 13 48C7 42 17 38 13 32C9 27 3 24 8 17C13 11 19 20 23 14C25 11 25 6 30 6Z" />
        <circle cx="52" cy="50" r="3.5" /><circle cx="6" cy="42" r="2.5" /><circle cx="50" cy="8" r="2.5" />
      </svg>
    </span>
  );
}
