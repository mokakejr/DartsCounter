import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import Fit from '../../../shared/ui/Fit.jsx';
import { apiGet } from '../api/client.js';
import FighterCard from '../components/FighterCard.jsx';
import PlayerPicker from '../components/PlayerPicker.jsx';
import { CallLink } from '../components/RemoteBar.jsx';
import { connectLive } from '../live.js';
import { gameOf } from '../modes/catalog.js';
import { MODE_LABEL, MODE_ROUTE } from '../modes/registry.js';
import { MAX_REMOTE, openRemote } from '../remoteTable.js';
import { loadResume } from '../resume.js';
import { rememberGame } from '../setup.js';
import useSetup from '../useSetup.js';
import './RemoteLobby.css';

const MINE_KEY = 'dartsMine'; // qui joue d'habitude sur ce téléphone
const DASHBOARD_URL = import.meta.env.VITE_DASHBOARD_URL || 'http://localhost:5174';
// Ce qu'est devenu le message au salon de la ligue (voir dispatch_remote_invite).
const TOLD = {
  sent: 'Le salon est prévenu, avec le lien.',
  friendly: 'Partie amicale\u00a0: le salon n’est pas prévenu.',
  closed: 'Le salon n’est prévenu qu’entre 9 h et 18 h 30.',
  outsider: 'Un joueur n’est pas dans la ligue\u00a0: le salon n’est pas prévenu.',
};
const GONE = 'Cette partie n’existe plus.';
const lastMine = () => { try { return JSON.parse(localStorage.getItem(MINE_KEY)) ?? []; } catch { return []; } };
const and = names => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} et ${names.at(-1)}`);

/**
 * La salle d'attente d'une partie à distance. Sur chaque téléphone, on touche
 * ceux qui y jouent ; la partie commence toute seule quand tout le monde est là.
 * On y repasse aussi pour revenir dans une partie en cours : si ce téléphone y
 * avait déjà ses joueurs, on ne fait que traverser. Le lien vaut pour toute la
 * soirée : d'une partie à l'autre, il mène à celle du moment.
 */
export default function RemoteLobby() {
  const { matchId } = useParams();
  return <Lobby key={matchId} matchId={matchId} />; // de l'une à la suivante, on repart de zéro
}

function Lobby({ matchId }) {
  const { state } = useLocation();
  const navigate = useNavigate();
  const { names, add, label, fighter } = useSetup();
  const [match, setMatch] = useState(null);
  const [picked, setPicked] = useState(null);
  const [mine, setMine] = useState(state?.mine ?? []);
  const [here, setHere] = useState([]);
  const [call, setCall] = useState(null); // l'appel de la ligue : { url }, vide si elle n'en a pas réglé
  const [told, setTold] = useState(null);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [team, setTeam] = useState(null); // les joueurs, pendant qu'on en ajoute ou en retire
  const conn = useRef(null);
  const latest = useRef(null);
  latest.current = { match, fighter, mine };

  useEffect(() => {
    apiGet(`/live/matches/${matchId}`).then(m => {
      // Le lien d'une partie passée mène à celle du moment.
      if (m.next) { navigate(`/lobby/${m.next}`, { replace: true, state }); return; }
      setHere(m.seated);
      setMatch(m);
    }).catch(() => setError(GONE));
  }, [matchId]); // eslint-disable-line react-hooks/exhaustive-deps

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
          if (e.call) setCall(e.call);
          if (e.told) setTold(e.told);
        }
        // La table passe à une autre partie : on suit.
        if (e.event === 'NEXT') navigate(`/lobby/${e.match_id}`, { replace: true, state: { ...state, mine: seats } });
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
  // Un joueur de plus ou de moins : la partie est refaite, tout le monde suit
  // (NEXT) et le lien déjà envoyé reste le bon.
  async function regroup() {
    const same = team.length === players.length && team.every((n, i) => n === players[i]);
    if (!same && team.length > 1) {
      const { mode, variant, lives, isCasual } = options;
      setError(await openRemote({ mode, variant, lives, isCasual, players: team, follows: matchId }) ? null : 'Pas de réseau');
    }
    setTeam(null);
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
        <button className="lobby__back" aria-label="Retour" onClick={() => navigate('/', { state: { again: { follows: matchId, mine } } })}>←</button>
        <p>{MODE_LABEL[options.mode]} à distance</p>
        <h1>{!free.length ? 'Complet' : !seated ? 'Qui joue ici ?' : waiting.length > 1 ? `Il en manque ${waiting.length}` : <Fit>{`On attend ${label(waiting[0] ?? '')}`}</Fit>}</h1>
        <p>
          {!free.length ? 'Tout le monde a déjà sa place. Garde cette page ouverte pour entrer dans la prochaine partie.'
            : !seated ? 'Touche ceux qui jouent sur cet écran. Les autres rejoignent avec le lien.'
              : 'La partie commence toute seule dès que tout le monde est là.'}
        </p>
        {seated && TOLD[told] && <p>{TOLD[told]}</p>}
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
        {free.length > 0 && (
          <p className="lobby__links">
            {seated && <button className="lobby__change" onClick={change}>Changer qui joue ici</button>}
            <button className="lobby__change" onClick={() => setTeam(players)}>Ajouter ou retirer un joueur</button>
          </p>
        )}
        {!free.length ? (
          <button className="u-go" onClick={() => navigate(`/watch/${matchId}`)}>Regarder la partie</button>
        ) : !seated ? (
          <button className="u-go" disabled={!chosen.length} onClick={sit}>
            {!chosen.length ? 'Choisis au moins un joueur' : state?.host ? 'Envoyer le lien' : `C’est ${and(chosen.map(label))}`}
          </button>
        ) : (
          <>
            {call && !call.url && <a className="lobby__change" href={`${DASHBOARD_URL}/#/ligues`} target="_blank" rel="noreferrer">Pas de Meet&nbsp;: à ajouter dans Ligues, Annonces et Meet</a>}
            {call?.url && <CallLink className="u-go lobby__call" url={call.url} named />}
            <button className="u-go" onClick={share}>{copied ? 'Lien copié' : 'Envoyer le lien'}</button>
          </>
        )}
      </div>

      {team && (
        <PlayerPicker
          players={team}
          names={[...new Set([...names, ...players])]}
          label={label}
          fighter={fighter}
          onChange={list => list.length <= MAX_REMOTE && setTeam(list)}
          onAdd={add}
          onClose={regroup}
        />
      )}
    </main>
  );
}
