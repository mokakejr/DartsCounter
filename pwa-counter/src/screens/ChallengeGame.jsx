import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import CricketMark from '../../../shared/ui/CricketMark.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import { BULL, hitLabel } from '../../../shared/ui/board.js';
import { challengeOf, unitFor } from '../../../shared/ui/challenges.js';
import { fighterImage } from '../../../shared/ui/fighters.js';
import { CHALLENGE_ROUTE, beats, startAttempt, submitAttempt, toBeat, whyNot } from '../challenges.js';
import SvgBoard from '../components/SvgBoard.jsx';
import { aim, current, left, play, said } from '../modes/challenge.js';
import { pseudo } from '../names.js';
import { postGame } from '../postGame.js';
import { loadResume, saveResume } from '../resume.js';
import { storedFighter } from '../useSetup.js';
import ExitConfirmModal from './ExitConfirmModal.jsx';
import './ChallengeGame.css';

const FEW = 7; // jusque-là, chaque numéro a la place d'une grosse marque
const short = target => (target === BULL ? 'Bull' : target);

/** Où on en est : ce qui est fermé, les cibles passées, ou le tour. */
function Progress({ rules, s }) {
  const { kind, targets = [], marks = 1, order } = rules;
  if (kind === 'close') {
    const big = targets.length <= FEW;
    return (
      <ol className={`chal__marks${big ? '' : ' chal__marks--small'}`}>
        {targets.map((t, i) => {
          const done = s.hits[i] >= marks;
          return (
            <li key={t} className={done ? 'is-done' : order && s.hits.findIndex(n => n < marks) === i ? 'is-now' : ''}>
              {short(t)}{big && <CricketMark marks={done ? 3 : s.hits[i]} />}
            </li>
          );
        })}
      </ol>
    );
  }
  if (kind === 'rounds' && rules.miss !== 'out') {
    return (
      <ol className={`chal__marks${targets.length <= FEW + 3 ? ' chal__marks--line' : ' chal__marks--small'}`}>
        {targets.map((t, i) => <li key={i} className={i === s.turns ? 'is-now' : i > s.turns ? '' : s.rounds[i] ? 'is-done' : 'is-lost'}>{t === 'D' ? '×2' : t === 'T' ? '×3' : short(t)}</li>)}
      </ol>
    );
  }
  return null;
}

/** Ce qu'il faut faire, en très grand ; à côté, le compteur. */
function Goal({ rules, s, target, unit }) {
  const { kind } = rules;
  const count = current(rules, s);
  const big = kind === 'points' ? count : kind === 'fives' || kind === 'zero' ? Math.max(0, left(rules, s)) : target.name ?? s.hits.filter(n => n < (rules.marks ?? 1)).length;
  const over = kind === 'points' ? 'Total' : target.name ? target.over || 'Vise' : kind === 'close' ? 'Encore à toucher' : 'Encore';
  return (
    <div className="chal__goal">
      <p className="chal__big"><span>{over}</span><b key={big}>{big}</b></p>
      {kind === 'points'
        ? <p className="chal__count"><b>{s.turns + 1}/{rules.turns}</b><span>tours</span></p>
        : <p className="chal__count"><b>{count}</b><span>{unitFor(count, unit)}</span></p>}
    </div>
  );
}

/** Un challenge, seul face à la cible. Le tour se compte tout seul ; annuler retire
 *  la dernière fléchette, d'aussi loin qu'on veut, même celle qui a tout fini. */
export default function ChallengeGame() {
  const { state } = useLocation();
  // Un nouvel essai repart de zéro : une clé par essai, pas d'état à remettre.
  return state?.challenge ? <Attempt key={state.startedAt} nav={state} /> : <Navigate to="/" replace />;
}

function Attempt({ nav }) {
  const navigate = useNavigate();
  const { challenge, players, startedAt } = nav;
  const { rules, unit, title } = challenge;
  const [name] = players;
  const [darts, setDarts] = useState(() => {
    const saved = loadResume(CHALLENGE_ROUTE, players);
    return saved?.nav.startedAt === startedAt ? saved.darts : [];
  });
  const [leaving, setLeaving] = useState(false);
  const [result, setResult] = useState(null); // le challenge à jour, une fois l'essai enregistré
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const s = play(rules, darts);
  const over = s.value !== null;
  const { best, mine } = toBeat(challenge, name);

  useEffect(() => {
    if (!result) saveResume(CHALLENGE_ROUTE, players, { darts, nav });
  }, [darts]); // eslint-disable-line react-hooks/exhaustive-deps

  const throwDart = hit => { if (!over) setDarts(d => [...d, hit]); };
  const undo = () => { setError(null); setDarts(d => d.slice(0, -1)); };

  async function attempt(action) {
    setError(null);
    setBusy(true);
    try { await action(); } catch (err) { setError(whyNot(err)); }
    setBusy(false);
  }
  const save = () => attempt(async () => {
    const updated = await submitAttempt(challenge, name, s.value);
    await postGame({
      mode: 'Challenge', variant: title, players, scores: [s.value], winner: name, startedAt, isCasual: true,
      extra: { darts: { [name]: s.darts }, challenge: challenge.mode, unit },
    });
    setResult(updated);
  });
  const again = () => attempt(async () => navigate(CHALLENGE_ROUTE, { replace: true, state: await startAttempt(result, name) }));

  const game = challengeOf(challenge.mode).game;
  if (over) {
    const first = !mine || beats(challenge, s.value, mine.best_value);
    const entry = result?.entries.find(e => e.name === name);
    const ranking = result?.entries.filter(e => e.best_value !== null) ?? [];
    return (
      <main className="chal chal--over" data-game={game}>
        <header className="chal__top"><h1><Fit>{title}</Fit></h1></header>
        <div className="chal__result">
          <img src={fighterImage(storedFighter(name))} alt="" />
          <div>
            <p>{pseudo(name)}</p>
            <b>{s.value}</b>
            <p>{unitFor(s.value, unit)}</p>
            <p className="chal__verdict">{!mine ? 'Ton premier résultat' : first ? `Mieux que ton record de ${mine.best_value}` : `Ton record reste à ${mine.best_value}`}</p>
          </div>
        </div>
        {result && (
          <ol className="chal__ranking">
            {ranking.filter((e, i) => i < 3 || e.name === name).map(e => (
              <li key={e.name} className={e.name === name ? 'is-me' : ''}><span>{e.rank}</span><Fit className="chal__who">{pseudo(e.name)}</Fit><b>{e.best_value}</b></li>
            ))}
          </ol>
        )}
        <div className="chal__end">
          {error && <p role="alert">{error}</p>}
          {!result && <>
            <button className="u-go" disabled={busy} onClick={save}>Enregistrer</button>
            <button className="chal__undo" disabled={busy} onClick={undo}>Corriger la dernière fléchette</button>
          </>}
          {result && entry.tickets_left > 0 && result.phase === 'live' && (
            <button className="u-go" disabled={busy} onClick={again}>Encore un essai<small>{entry.tickets_left > 1 ? `il en reste ${entry.tickets_left}` : 'le dernier'}</small></button>
          )}
          {result && <button className={entry.tickets_left > 0 && result.phase === 'live' ? 'chal__undo' : 'u-go'} onClick={() => navigate('/')}>Accueil</button>}
        </div>
      </main>
    );
  }

  const target = aim(rules, s);
  const shown = s.turn.length ? s.turn : s.last?.darts ?? [];
  const word = said(rules, s);
  return (
    <main className="chal" data-game={game}>
      <ExitConfirmModal
        open={leaving}
        body="Ton essai t’attend une heure à l’accueil, sur cet appareil."
        onConfirm={() => navigate('/')}
        onCancel={() => setLeaving(false)}
      />
      <header className="chal__top">
        <button className="chal__back" aria-label="Quitter" onClick={() => setLeaving(true)}>←</button>
        <h1><Fit>{title}</Fit></h1>
        {best && <p><span>À battre</span><b>{best.best_value}</b></p>}
      </header>

      <Goal rules={rules} s={s} target={target} unit={unit} />
      <Progress rules={rules} s={s} />

      <SvgBoard
        onHit={throwDart} darts={s.turn} hints={target.hints}
        highlightTarget={target.target ?? null} highlightRing={target.ring ?? null} onlyRing={target.tap ?? null}
      />

      <div className="chal__turn">
        <ol className={s.turn.length ? '' : 'is-past'}>
          {Array.from({ length: rules.darts ?? 3 }, (_, i) => <li key={i} className={shown[i] ? 'is-in' : ''}>{shown[i] ? (shown[i].ring === 'MISS' ? '–' : hitLabel(shown[i])) : ''}</li>)}
        </ol>
        <p className={word?.good ? 'is-good' : ''} aria-live="polite">{word?.text ?? (target.way?.length ? target.way.join('  ') : '')}</p>
      </div>
      <div className="chal__keys">
        <button className="chal__undo" disabled={!darts.length} onClick={undo}>Annuler</button>
        <button className="u-go" onClick={() => throwDart({ value: 0, ring: 'MISS' })}>Raté</button>
      </div>
    </main>
  );
}
