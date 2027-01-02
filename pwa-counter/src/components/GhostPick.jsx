import { useEffect, useState } from 'react';
import Fit from '../../../shared/ui/Fit.jsx';
import { fetchGhosts } from '../api/games.js';
import { plural } from '../watch/labels.js';
import Face from './Face.jsx';
import './Ghost.css';

const key = (mode, variant) => `dartsGhosts:${mode}:${variant}`;
const kept = k => { try { return JSON.parse(localStorage.getItem(k)) ?? []; } catch { return []; } };

/** Contre quelle partie jouer ? Les dernières reçues servent hors ligne. */
export default function GhostPick({ mode, variant, me, label, fighter, value, onChange }) {
  const [ghosts, setGhosts] = useState(() => kept(key(mode, variant)));
  useEffect(() => {
    let on = true;
    setGhosts(kept(key(mode, variant)));
    fetchGhosts(mode, variant).then(list => {
      if (on) setGhosts(list);
      try { localStorage.setItem(key(mode, variant), JSON.stringify(list)); } catch { /* bonus */ }
    }).catch(() => {});
    return () => { on = false; };
  }, [mode, variant]);

  const order = [...ghosts].sort((a, b) => (b.name === me) - (a.name === me) || a.darts - b.darts);
  const picked = order.find(g => g.name === value?.name) ?? null;
  // Une autre règle, un autre départ : ce n'est plus la même partie.
  useEffect(() => { if (value !== picked) onChange(picked); }, [value, picked]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="ghosts">
      <h2>Contre un fantôme</h2>
      {order.length > 0 && (
        <div role="group" aria-label="Fantôme">
          <button aria-pressed={!picked} onClick={() => onChange(null)}><i aria-hidden="true">–</i><Fit>Personne</Fit><span>juste toi</span></button>
          {order.map((g, i) => (
            <button key={g.name} aria-pressed={g === picked} onClick={() => onChange(g)}><Face fighter={fighter(g.name)} seat={i} /><Fit>{g.name === me ? 'Toi' : label(g.name)}</Fit><span>{plural(g.darts, 'fléchette')}</span></button>
          ))}
        </div>
      )}
      <p className="prep__note">{order.length ? 'Sa meilleure partie, rejouée tour par tour à côté de la tienne.' : 'Pas encore de fantôme ici. Finis une partie, et tu pourras la rejouer contre toi-même.'}</p>
    </section>
  );
}
