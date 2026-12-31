import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import ChallengeArt from '../../../shared/ui/ChallengeArt.jsx';
import CricketMark from '../../../shared/ui/CricketMark.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import SvgBoard from '../../../shared/ui/SvgBoard.jsx';
import { BULL } from '../../../shared/ui/board.js';
import { AIMS, CHALLENGES, CUSTOM, WHOLE_BOARD, settle, titleOf } from '../../../shared/ui/challenges.js';
import { createTournament } from '../api/tournaments.js';
import { useAction } from '../components/LeagueSheets.jsx';
import { useAuth } from '../lib/useAuth.jsx';
import { captainOf } from '../lib/useChallenges.js';
import { useLeague } from '../lib/useLeague.jsx';
import { useWide } from '../lib/useWide.js';
import Picks from '../ui/Picks.jsx';
import Sheet from '../ui/Sheet.jsx';
import './NewChallenge.css';

const DAY = 86_400_000;
const LENGTHS = [[1, '1 jour'], [2, '2 jours'], [7, '1 semaine']];
const TRIES = [[1, '1'], [3, '3'], [5, '5']];
const FULL = [20, 19, 18, 17, 16, 15, BULL];
const some = () => [...WHOLE_BOARD].sort(() => Math.random() - 0.5).slice(0, 5);

const Choice = ({ label, ...rest }) => <div className="choice"><span>{label}</span><Picks row label={label} {...rest} /></div>;

/** Choisir ses numéros en touchant la cible. */
function Targets({ picked, ring, onChange }) {
  const toggle = n => onChange(picked.includes(n) ? picked.filter(p => p !== n) : [...picked, n]);
  return (
    <div className="targets">
      <SvgBoard theme={null} highlightTarget={picked.length ? picked : null} highlightRing={picked.length && ring !== 'any' ? ring : null} onPick={toggle} />
      <div className="targets__quick">
        <button type="button" onClick={() => onChange(WHOLE_BOARD)}>Tout</button>
        <button type="button" onClick={() => onChange(FULL)}>Cricket</button>
        <button type="button" onClick={() => onChange(some())}>Au hasard</button>
        <button type="button" disabled={!picked.length} onClick={() => onChange([])}>Vider</button>
      </div>
    </div>
  );
}

/** Les réglages d'un challenge, et le bouton qui le lance : il part tout de suite. */
function Setup({ model, leagues, token }) {
  const navigate = useNavigate();
  const own = model === CUSTOM;
  const [params, setParams] = useState(own ? { aim: 'close', picked: [] } : {});
  const [name, setName] = useState(null); // null : celui du modèle
  const [league, setLeague] = useState(leagues[0].id);
  const [days, setDays] = useState(2);
  const [tries, setTries] = useState(3);
  const [error, busy, run] = useAction();

  const { settings, values } = useMemo(() => settle(model, params), [model, params]);
  const missing = model.missing?.(values) ?? null;
  const set = patch => setParams(p => ({ ...p, ...patch }));
  const title = name ?? titleOf(model, values);

  const start = async e => {
    e.preventDefault();
    const now = Date.now();
    await run(async () => {
      await createTournament(token, {
        league_id: league, title: title.trim(), mode: model.id, rules: model.build(values), max_tickets: tries,
        starts_at: new Date(now).toISOString(), ends_at: new Date(now + days * DAY).toISOString(),
      });
      navigate('/tournois');
    });
  };
  return (
    <form className={`setup${own ? ' setup--own' : ''}`} onSubmit={start}>
      {!own && <ChallengeArt mode={model.id} />}
      <header>
        <h2><Fit>{title.trim() || model.name}</Fit></h2>
        <p>{missing ?? model.build(values).text}</p>
      </header>
      {own && <>
        <Picks label="Le but" options={AIMS} value={values.aim} onChange={aim => set({ aim })} />
        <Targets picked={values.picked} ring={values.ring} onChange={picked => set({ picked })} />
      </>}
      {settings.map(s => <Choice key={s.key} label={s.label} options={s.options} value={values[s.key]} onChange={v => set({ [s.key]: v })} />)}
      <Choice label="Pendant" options={LENGTHS} value={days} onChange={setDays} />
      <Choice label="Essais" options={TRIES} value={tries} onChange={setTries} />
      {leagues.length > 1 && <div className="choice"><span>Ligue</span><Picks label="Ligue" options={leagues.map(l => [l.id, l.name])} value={league} onChange={setLeague} /></div>}
      <label className="choice"><span>Nom</span><input value={title} maxLength={30} placeholder="Donne-lui un nom" onChange={e => setName(e.target.value)} /></label>
      {error && <p className="fail">{error}</p>}
      <button className="go" disabled={busy || !title.trim() || !!missing}>Lancer</button>
    </form>
  );
}

function Brick({ model, on, onPick }) {
  return (
    <button type="button" className={`cbrick${on ? ' is-on' : ''}${model === CUSTOM ? ' cbrick--own' : ''}`} data-game={model.game} aria-pressed={on} onClick={onPick}>
      <ChallengeArt mode={model.id} />
      {on && <CricketMark marks={3} />}
      <span className="cbrick__text"><b><Fit>{model.name}</Fit></b><span>{model.pitch}</span></span>
    </button>
  );
}

/** Le catalogue : dix challenges à régler, ou le sien. À droite les réglages ; sur
 *  téléphone, ils montent du bas quand on touche une brique. */
export default function NewChallenge() {
  const { player, token } = useAuth();
  const { activeLeague, leagues } = useLeague();
  const wide = useWide();
  const [picked, setPicked] = useState(null);
  const mine = captainOf(activeLeague ? [activeLeague] : leagues, player);
  if (!mine.length) return <Navigate to="/tournois" replace />;
  const model = picked ?? (wide ? CHALLENGES[0] : null);
  const setup = model && <Setup key={model.id} model={model} leagues={mine} token={token} />;
  return (
    <main className="page launch">
      <h1>Lancer un challenge</h1>
      <section className="launch__grid">
        {[CUSTOM, ...CHALLENGES].map(m => <Brick key={m.id} model={m} on={m === model} onPick={() => setPicked(m)} />)}
      </section>
      {wide
        ? <aside className="launch__side" data-game={model.game}>{setup}</aside>
        : model && <Sheet title={model.name} tall={model === CUSTOM} data-game={model.game} onClose={() => setPicked(null)}>{setup}</Sheet>}
      <Link className="launch__back" to="/tournois">Retour aux challenges</Link>
    </main>
  );
}
