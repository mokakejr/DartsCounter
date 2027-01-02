import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Capsules from '../../../shared/ui/Capsules.jsx';
import capsule from '../../../shared/ui/capsule.webp';
import Fit from '../../../shared/ui/Fit.jsx';
import { reduced } from '../juice.js';
import { pseudo } from '../names.js';
import { GAME_SAVED } from '../postGame.js';
import './CapsulesEnd.css';

const WAIT = 900, STAY = 8000; // le vainqueur d'abord ; puis le temps de lire

/** En fin de partie, les capsules de chacun tombent du haut. Toucher montre d'où elles viennent. */
export default function CapsulesEnd() {
  const { key } = useLocation();
  const [paid, setPaid] = useState(null);
  const [detail, setDetail] = useState(false);

  useEffect(() => {
    let timer;
    const saved = e => {
      const rows = Object.entries(e.detail.capsules ?? {}).map(([name, gains]) => ({ name, gains, sum: gains.reduce((n, g) => n + g.amount, 0) }));
      if (!rows.length) return;
      clearTimeout(timer);
      setDetail(false);
      timer = setTimeout(() => setPaid(rows.sort((a, b) => b.sum - a.sum)), WAIT);
    };
    window.addEventListener(GAME_SAVED, saved);
    return () => { clearTimeout(timer); setPaid(null); window.removeEventListener(GAME_SAVED, saved); };
  }, [key]); // on quitte l'écran : il s'en va

  useEffect(() => {
    if (!paid || detail) return undefined;
    const timer = setTimeout(() => setPaid(null), STAY);
    return () => clearTimeout(timer);
  }, [paid, detail]);

  if (!paid) return null;
  return (
    <>
      {!reduced() && <div className="capsrain" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <img key={i} alt="" src={capsule} style={{ left: `${(i * 37) % 100}%`, width: 24 + (i * 13) % 30, animationDelay: `${(i * 0.11) % 0.9}s` }} />)}</div>}
      <button type="button" className={`capsend${detail ? ' is-open' : ''}`} onClick={() => (detail ? setPaid(null) : setDetail(true))} aria-label={detail ? 'Fermer' : 'Voir d’où viennent les capsules'}>
        {paid.map(({ name, gains, sum }) => (
          <span key={name} className="capsend__who">
            <b><Fit>{pseudo(name)}</Fit></b><Capsules n={sum} plus />
            {detail && <small>{gains.map(g => `${g.label} ${g.amount}`).join(' · ')}</small>}
          </span>
        ))}
      </button>
    </>
  );
}
