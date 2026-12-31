import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Fit from '../../../shared/ui/Fit.jsx';
import { fetchSeasons } from '../api/seasons.js';
import { fetchAchievements } from '../api/stats.js';
import { FAMILIES, tone, trophyImage, trophyImageLarge } from '../lib/trophyArt.js';
import { fmt, plural } from '../lib/format.js';
import { useApi } from '../lib/useApi.js';
import { useAuth } from '../lib/useAuth.jsx';
import { useLeague } from '../lib/useLeague.jsx';
import { playerPath, usePlayers } from '../lib/usePlayers.jsx';
import Dartboard from '../ui/Dartboard.jsx';
import Head from '../ui/Head.jsx';
import Sheet from '../ui/Sheet.jsx';
import { Note, Title } from '../ui/bricks.jsx';
import './Trophies.css';

const RARITY = ['legendary', 'epic', 'rare', 'common'];
const share = t => (t.unlocked ? 1 : t.progress ? t.progress[0] / t.progress[1] : 0);
// Les mots qui ne tiennent pas dans une case de trois par rangée.
const SHORT = { 'Score Plancher': 'Plancher', 'Fifty-One': '51' };
const short = name => Object.entries(SHORT).reduce((s, [from, to]) => s.replace(from, to), name);

/** L'objet, qui se remplit du bas vers le haut avec la progression. */
function Item({ trophy, large }) {
  const src = (large ? trophyImageLarge : trophyImage)(trophy.id);
  const part = share(trophy);
  return (
    <span className="item">
      {part < 1 && <img className="item__shadow" alt="" src={src} />}
      {part > 0 && <img alt="" src={src} style={part < 1 ? { clipPath: `inset(${(92 - part * 84).toFixed(1)}% 0 0 0)` } : undefined} />}
    </span>
  );
}

/** La progression en crans : dix au plus. */
function Steps({ progress: [done, goal] }) {
  const n = Math.min(goal, 10), lit = Math.floor((done / goal) * n);
  return <span className="steps" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>{Array.from({ length: n }, (_, i) => <i key={i} className={i < lit ? 'is-on' : undefined} />)}</span>;
}
const Count = ({ progress }) => <strong className={`count${progress[1] > 99 ? ' count--long' : ''}`}>{fmt(progress[0])}<i>/{fmt(progress[1])}</i></strong>;

function Case({ trophy, onOpen }) {
  const longest = Math.max(...short(trophy.name).split(/\s/).map(w => w.length));
  return (
    <button type="button" className={`case${trophy.unlocked ? ' case--won' : ''}`} style={{ ...tone(trophy.cat), '--longest': longest }} onClick={onOpen}>
      <Item trophy={trophy} /><span className="case__text"><b>{short(trophy.name)}</b><small>{trophy.desc}</small></span>
    </button>
  );
}

/** Un trophée en grand : l'objet, comment l'avoir, où on en est, qui l'a. */
function TrophySheet({ trophy, onClose }) {
  const { of } = usePlayers();
  const { earners, progress, unlocked } = trophy;
  return (
    <Sheet tall title={trophy.name} onClose={onClose} style={{ ...tone(trophy.cat), '--seat': 'var(--tone)' }} data-trophy="">
      <Dartboard part={share(trophy)} /><Item trophy={trophy} large />
      <div className="fiche__text">
        <h1><Fit>{trophy.name}</Fit></h1><p>{trophy.desc}</p>
        {trophy.my_value && <p>{trophy.my_value}</p>}
        {!unlocked && progress && <div className="fiche__progress"><Count progress={progress} /><Steps progress={progress} /></div>}
        <h2>{earners.length === 0 ? 'Personne ne l’a' : earners.length === 1 ? '1 joueur l’a' : `${earners.length} joueurs l’ont`}</h2>
        <div className="fiche__who">{earners.map(e => <Link key={e.name} to={playerPath(e.name)}><Head name={e.name} size={64} /><Fit>{of(e.name).label}</Fit></Link>)}</div>
      </div>
    </Sheet>
  );
}

/** La collection d'un joueur : la mienne, ou celle de ?joueur=. */
export default function Trophies() {
  const { player } = useAuth();
  const { leagues, activeLeague } = useLeague();
  const { of, seat } = usePlayers();
  const [params, setParams] = useSearchParams();
  const [season, setSeason] = useState('all');
  const [family, setFamily] = useState(null);
  const name = params.get('joueur') ?? player?.name ?? null;
  const { data: seasons } = useApi('seasons', fetchSeasons);
  const { data, error, reload } = useApi(`${name}:${season}`, () => fetchAchievements({ player: name ?? undefined, season }));

  // Dans une ligue, on ne montre que ses membres parmi ceux qui ont le trophée.
  const trophies = useMemo(() => {
    const members = activeLeague?.players ?? (leagues.length ? leagues.flatMap(l => l.players) : null);
    return data?.map(t => ({ ...t, earners: members ? t.earners.filter(e => members.includes(e.name)) : t.earners }));
  }, [data, activeLeague, leagues]);

  const id = params.get('t'); // les annonces ouvrent un trophée : /#/trophees?t=<id>
  const open = trophies?.find(t => t.id === id);
  const show = next => setParams(p => { if (next) p.set('t', next); else p.delete('t'); return p; }, { replace: true });
  useEffect(() => { setFamily(null); }, [name]);

  if (!trophies) {
    return error
      ? <main className="page"><Note onRetry={reload}>Impossible de charger les trophées.</Note></main>
      : <main className="page page--wait" aria-busy="true"><span className="spinner" /></main>;
  }
  const won = trophies.filter(t => t.unlocked);
  const close = trophies.filter(t => !t.unlocked && t.progress && t.progress[0] > 0 && t.cat !== 'loss').sort((a, b) => share(b) - share(a)).slice(0, 3);
  const rank = t => RARITY.indexOf(t.rarity?.key ?? 'common');
  // En vitrine : les plus rares qu'il a. Sinon les plus proches.
  const front = [...[...won].sort((a, b) => rank(a) - rank(b)), ...close].slice(0, 3);
  const mine = name === player?.name;
  const past = seasons?.filter(s => s.start_date).sort((a, b) => b.start_date.localeCompare(a.start_date)) ?? [];
  return (
    <main className="page trophies" style={name ? seat(name) : { '--seat': 'var(--mx-orange)' }}>
      <section className="showcase">
        <Dartboard part={won.length / trophies.length} />
        {front.map((t, i) => <img key={t.id} className={`showcase__${i + 1}`} alt="" src={trophyImageLarge(t.id)} />)}
        <div><h1><Fit>{mine || !name ? 'Trophées' : of(name).label}</Fit></h1><strong>{won.length}</strong><span>sur {trophies.length}</span></div>
      </section>
      {close.length > 0 && (
        <section className="close"><Title>Presque</Title>
          <div>{close.map(t => (
            <button key={t.id} type="button" style={tone(t.cat)} onClick={() => show(t.id)}>
              <Item trophy={t} /><span className="close__text"><b><Fit>{t.name}</Fit></b><small>{t.desc}</small><Steps progress={t.progress} /></span><Count progress={t.progress} />
            </button>
          ))}</div>
        </section>
      )}
      <div className="families" role="group" aria-label="Familles de trophées">
        {past.length > 0 && (
          <label className="families__season"><select value={season} aria-label="Période" onChange={e => setSeason(e.target.value)}>
            <option value="all">Depuis toujours</option>{past.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select></label>
        )}
        <button type="button" className={family ? '' : 'is-on'} aria-pressed={!family} onClick={() => setFamily(null)}>Tous</button>
        {FAMILIES.map(([key, label]) => <button key={key} type="button" style={tone(key)} className={family === key ? 'is-on' : ''} aria-pressed={family === key} onClick={() => setFamily(key)}>{label}</button>)}
      </div>
      {FAMILIES.filter(([key]) => !family || key === family).map(([key, label]) => {
        const list = trophies.filter(t => t.cat === key), got = list.filter(t => t.unlocked);
        return (
          <section key={key} className="family" style={tone(key)}>
            <div className="title"><h2>{label}</h2><em>{got.length} <i>sur {list.length}</i></em></div>
            <div className="cases">{[...got, ...list.filter(t => !t.unlocked)].map(t => <Case key={t.id} trophy={t} onOpen={() => show(t.id)} />)}</div>
          </section>
        );
      })}
      {!name && <Note>Connecte-toi pour voir ta collection. Ici, {plural(won.length, 'trophée')} déjà gagné{won.length > 1 ? 's' : ''} par quelqu’un.</Note>}
      {open && <TrophySheet trophy={open} onClose={() => show(null)} />}
    </main>
  );
}
