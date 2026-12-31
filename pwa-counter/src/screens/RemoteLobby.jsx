import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import Fit from '../../../shared/ui/Fit.jsx';
import { apiGet } from '../api/client.js';
import FighterCard from '../components/FighterCard.jsx';
import { connectLive } from '../live.js';
import { gameOf } from '../modes/catalog.js';
import { MODE_LABEL, MODE_ROUTE } from '../modes/registry.js';
import { loadResume } from '../resume.js';
import { rememberGame } from '../setup.js';
import useSetup from '../useSetup.js';
import './RemoteLobby.css';

const MINE_KEY = 'dartsMine'; // qui joue d'habitude sur ce téléphone
const GONE = 'Cette partie n’existe plus.';
const lastMine = () => { try { return JSON.parse(localStorage.getItem(MINE_KEY)) ?? []; } catch { return []; } };
const and = names => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} et ${names.at(-1)}`);

/**
 * La salle d'attente d'une partie à distance. Sur chaque téléphone, on touche
 * ceux qui y jouent ; la partie commence toute seule quand tout le monde est là.
 * On y repasse aussi pour revenir dans une partie en cours : si ce téléphone y
 * avait déjà ses joueurs, on ne fait que traverser.
 */
export default function RemoteLobby() {
  const { matchId } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const { label, fighter } = useSetup();
  const [match, setMatch] = useState(null);
  const [picked, setPicked] = useState(null);
  const [mine, setMine] = useState([]);
  const [here, setHere] = useState([]);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const conn = useRef(null);
  const latest = useRef(null);
  latest.current = { match, fighter, mine };

  useEffect(() => {
    apiGet(`/live/matches/${matchId}`).then(m => {
      setHere(m.seated);
      setMatch(m);
    }).catch(() => setError(GONE));
  }, [matchId]);

  const enter = useCallback((seats, startedAt) => {
    const { match: m, fighter: look } = latest.current;
    // Le créateur a posé le mode et ses réglages (variante, vies, tirages au
    // sort) dans les options du match : tous les téléphones lancent la même partie.
    const { mode, variant, isCasual = false, lives, targets, numbers } = m.options;
    const game = { mode, players: m.players, variant: variant ?? undefined, isCasual, lives };
    rememberGame(game);
    navigate(MODE_ROUTE[mode], {
      replace: true,
      state: {
        ...game, targets, numbers, liveId: matchId, remote: true, mine: seats, gameId: m.game_id,
        startedAt: startedAt * 1000, fighters: Object.fromEntries(m.players.map(p => [p, look(p)])),
      },
    });
  }, [matchId, navigate]);

  const loaded = !!match;
  useEffect(() => {
    if (!loaded) return undefined;
    // De retour (revanche, onglet fermé) : ce téléphone reprend ses joueurs.
    const { players } = latest.current.match;
    const back = state?.mine ?? loadResume(`/lobby/${matchId}`, players)?.nav.mine ?? [];
    let seats = back.filter(n => players.includes(n));
    let started = null;
    const c = connectLive(matchId, {
      role: 'player',
      names: () => seats,
      keep: true,
      onClose: code => { if (code === 4404) setError(GONE); },
      onEvent(e) {
        if (e.event === 'STATE' && e.match.started) started = e.match.started_at;
        if (e.event === 'MATCH_STARTED') started = e.started_at;
        if (e.event === 'SEATS') {
          seats = e.mine;
          setMine(e.mine);
          setHere(e.here);
        }
        if (started && seats.length) enter(seats, started);
      },
    });
    conn.current = c;
    return () => c.close();
  }, [loaded, matchId, enter]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error || !match) {
    return (
      <main className="lobby" data-game="home">
        <header><h1>{error ?? 'Un instant'}</h1></header>
        {error && <button className="u-go lobby__last" onClick={() => navigate('/')}>Accueil</button>}
      </main>
    );
  }

  const { players, options } = match;
  const game = gameOf(options.mode);
  const taken = here.filter(n => !mine.includes(n));
  const free = players.filter(p => !taken.includes(p));
  const waiting = players.filter(p => !here.includes(p));
  const seated = mine.length > 0;
  // D'avance : ceux de la dernière fois, le créateur, ou la seule place qui reste.
  const usual = lastMine().filter(n => free.includes(n));
  const guess = usual.length ? usual : state?.host ? players.slice(0, 1) : free.length === 1 ? free : [];
  const chosen = (picked ?? guess).filter(n => free.includes(n));

  const toggle = name => setPicked(chosen.includes(name) ? chosen.filter(n => n !== name) : [...chosen, name]);
  function sit() {
    try { localStorage.setItem(MINE_KEY, JSON.stringify(chosen)); } catch { /* bonus */ }
    conn.current.send({ event: 'SEATS', names: chosen });
    if (state?.host && chosen.length < players.length) share();
  }
  function change() {
    setPicked(mine);
    conn.current.send({ event: 'SEATS', names: [] });
  }
  async function share() {
    const url = `${window.location.origin}/lobby/${matchId}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Fléchettes', text: `${MODE_LABEL[options.mode]} à distance, on t’attend.`, url });
        return;
      }
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
    navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }).catch(() => {});
  }

  return (
    <main className="lobby" data-game={game.id}>
      <header>
        <button className="lobby__back" aria-label="Retour" onClick={() => navigate('/')}>←</button>
        <p>{MODE_LABEL[options.mode]} à distance</p>
        <h1>{!free.length ? 'Complet' : !seated ? 'Qui joue ici ?' : waiting.length > 1 ? `Il en manque ${waiting.length}` : <Fit>{`On attend ${label(waiting[0] ?? '')}`}</Fit>}</h1>
        <p>
          {!free.length ? 'Tout le monde a déjà sa place dans cette partie.'
            : !seated ? 'Touche ceux qui jouent sur cet écran. Les autres rejoignent avec le lien.'
              : 'La partie commence toute seule dès que tout le monde est là.'}
        </p>
      </header>

      <ul className={`lobby__cards${players.length > 4 ? ' lobby__cards--many' : ''}`}>
        {players.map((p, i) => {
          const away = taken.includes(p);
          const on = seated ? here.includes(p) : chosen.includes(p);
          const status = mine.includes(p) ? 'Sur cet écran' : away ? 'Sur un autre écran' : seated ? 'Pas encore là' : null;
          return (
            <li key={p} className={away && !seated ? 'lobby__away' : undefined}>
              <FighterCard
                name={label(p)}
                fighter={fighter(p)}
                seat={on || away ? i : -1}
                tag={status ?? 'joue ici'}
                disabled={seated || away}
                onToggle={() => toggle(p)}
              />
              <small>{status}</small>
            </li>
          );
        })}
      </ul>

      <div className="lobby__last">
        {!free.length ? (
          <button className="u-go" onClick={() => navigate(`/watch/${matchId}`)}>Regarder la partie</button>
        ) : !seated ? (
          <button className="u-go" disabled={!chosen.length} onClick={sit}>
            {!chosen.length ? 'Choisis au moins un joueur' : state?.host ? 'Envoyer le lien' : `C’est ${and(chosen.map(label))}`}
          </button>
        ) : (
          <>
            <button className="lobby__change" onClick={change}>Changer qui joue ici</button>
            <button className="u-go" onClick={share}>{copied ? 'Lien copié' : 'Envoyer le lien'}</button>
          </>
        )}
      </div>
    </main>
  );
}
