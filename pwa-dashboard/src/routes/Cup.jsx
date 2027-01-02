import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Capsules from '../../../shared/ui/Capsules.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import { matchName } from '../../../shared/ui/brackets.js';
import Bracket, { Duel, useRoom } from '../components/Bracket.jsx';
import { useAction } from '../components/LeagueSheets.jsx';
import { plural } from '../lib/format.js';
import { trophyImageLarge } from '../lib/trophyArt.js';
import { useAuth } from '../lib/useAuth.jsx';
import { captainOf } from '../lib/useChallenges.js';
import { cupGame, forfeitMatch, stopCup, useCup, useCups } from '../lib/useCups.js';
import { useLeague } from '../lib/useLeague.jsx';
import { playerPath, usePlayers } from '../lib/usePlayers.jsx';
import LiveFighter from '../ui/LiveFighter.jsx';
import Sheet from '../ui/Sheet.jsx';
import { Title } from '../ui/bricks.jsx';
import { fighterImage } from '../ui/fighters.js';
import './Cup.css';

const EVERY = 5_000; // les scores en direct, tant qu'on regarde
const Wait = () => <main className="page page--wait" aria-busy="true"><span className="spinner" /></main>;
const playersOf = cup => new Set(cup.matches.filter(m => m.round === 0).flatMap(m => m.players).filter(Boolean));

/** Pour qui tient le tournoi : un joueur parti, ou tout arrêter. */
function Manage({ cup, token, onChange, onClose }) {
  const { of } = usePlayers();
  const navigate = useNavigate();
  const [error, busy, run] = useAction();
  const [sure, setSure] = useState(null);
  const ready = cup.matches.filter(m => m.game_id);
  const ask = (key, text, confirm, action) => (
    <button key={key} type="button" className={`go go--small ${sure === key ? 'go--danger' : 'go--calm'}`} disabled={busy} onClick={() => (sure === key ? run(action) : setSure(key))}><Fit>{sure === key ? confirm : text}</Fit></button>
  );
  const forfeit = (match, gone) => () => forfeitMatch(token, cup.id, match.number, match.players[gone ^ 1]).then(() => { setSure(null); onChange(); });
  return (
    <Sheet title="Gérer le tournoi" onClose={onClose}>
      <h2>Gérer le tournoi</h2>
      {ready.length > 0 && <p className="manage__hint">Un joueur est parti ? Son adversaire passe au tour suivant, sans partie comptée.</p>}
      {ready.map(m => (
        <div key={m.number} className="manage__match">
          <span>{matchName(cup, m)}</span>
          {m.players.map((p, i) => ask(`${m.number}-${i}`, `${of(p).label} est parti`, 'Oui, confirmer', forfeit(m, i)))}
        </div>
      ))}
      {error && <p className="fail">{error}</p>}
      {ask('stop', 'Arrêter le tournoi', 'Oui, l’effacer', () => stopCup(token, cup.id).then(() => navigate('/')))}
      <p className="manage__hint">Le tableau s’efface. Les parties jouées restent comptées.</p>
    </Sheet>
  );
}

/** Le champion : lui en grand, ceux qu'il a battus, et qui le suivait. */
function Champion({ cup, canLaunch }) {
  const { of, seat } = usePlayers();
  const [copied, setCopied] = useState(false);
  const name = cup.champion;
  const path = cup.matches.filter(m => m.winner === name && m.players.every(Boolean));
  const loser = m => m.players.find(p => p !== m.winner);
  const behind = cup.matches.filter(m => m.winner && m.players.every(Boolean) && m.round >= cup.matches.at(-1).round - 1).reverse();
  const share = async () => {
    const text = `${of(name).label} gagne le ${cup.title.toLowerCase()}`;
    if (navigator.share) await navigator.share({ title: cup.title, text, url: window.location.href }).catch(() => {});
    else await navigator.clipboard?.writeText(`${text} : ${window.location.href}`).then(() => setCopied(true)).catch(() => {});
  };
  return (
    <section className="champ" style={seat(name)}>
      <div className="champ__who">
        <LiveFighter fighter={of(name).fighter} />
        <div><img alt="" src={trophyImageLarge('dominator')} /><h1><Fit>{of(name).label}</Fit></h1><p>{cup.title}, {plural(playersOf(cup).size, 'joueur')}</p>{cup.prizes[name] && <p className="cup__stake"><Capsules n={cup.prizes[name]} plus /></p>}</div>
      </div>
      <div className="champ__side">
        <h2>Son parcours</h2>
        <ul>{path.map(m => {
          const i = m.players.indexOf(name), wins = cup.legs > 1 ? m.wins : m.scores.at(-1), left = wins && cup.legs === 1 && ['x301', 'x501', 'handicap'].includes(cup.mode);
          return <li key={m.number} style={seat(loser(m))}><img alt="" src={fighterImage(of(loser(m)).fighter)} /><div><span>{matchName(cup, m)}</span><b><Fit>{of(loser(m)).label}</Fit></b></div><strong>{m.forfeit ? 'Forfait' : left ? `Reste ${wins[i ^ 1]}` : wins && `${wins[i]} à ${wins[i ^ 1]}`}</strong></li>;
        })}</ul>
        <h2>Derrière</h2>
        <div className="champ__behind">{behind.map((m, i) => (
          <Link key={m.number} to={playerPath(loser(m))} style={seat(loser(m))}><img alt="" src={fighterImage(of(loser(m)).fighter)} /><b><Fit>{of(loser(m)).label}</Fit></b><span>{i ? 'Demi-finale' : 'Finaliste'}</span></Link>
        ))}</div>
        <div className="champ__go">
          {canLaunch && <Link className="go" to={`/tournoi/nouveau?de=${cup.id}`}>La revanche</Link>}
          <button type="button" className="go champ__share" onClick={share}>{copied ? 'Lien copié' : 'Partager'}</button>
        </div>
      </div>
    </section>
  );
}

function Running({ cup, onChange, children }) {
  const { player, token } = useAuth();
  const { leagues } = useLeague();
  const wide = useRoom();
  const [managing, setManaging] = useState(false);
  const [, game,, variants] = cupGame(cup.mode) ?? ['', cup.mode];
  const member = leagues.some(l => l.id === cup.league_id);
  const rule = variants?.find(v => v[0] === cup.variant)?.[1];
  const live = cup.matches.filter(m => m.live);
  const manages = !cup.champion && player && (cup.created_by === player.name || captainOf(leagues.filter(l => l.id === cup.league_id), player).length > 0);
  return (
    <main className="page cup">
      {children}
      {cup.champion
        ? <><Champion cup={cup} canLaunch={member} /><Title>Le tableau</Title></>
        : (
          <header className="cup__head">
            <div><h1><Fit>{cup.title}</Fit></h1><p>{[game, rule?.toLowerCase(), plural(playersOf(cup).size, 'joueur').replace(' ', '\u00a0'), cup.legs > 1 && `${cup.legs} manches gagnantes`].filter(Boolean).join(', ')}</p>{cup.stake && <p className="cup__stake"><Capsules n={cup.stake[0]} plus /> au vainqueur, <Capsules n={cup.stake[1]} plus /> au finaliste</p>}</div>
            {manages && <button type="button" className="go go--small go--calm" onClick={() => setManaging(true)}>Gérer</button>}
          </header>
        )}
      {!wide && live.map(m => <Duel key={m.number} cup={cup} match={m} />)}
      <Bracket cup={cup} />
      {managing && <Manage cup={cup} token={token} onChange={onChange} onClose={() => setManaging(false)} />}
    </main>
  );
}

/** Un tournoi, par son lien. */
export function Cup() {
  const { id } = useParams();
  const [live, setLive] = useState(true);
  const { data, error, reload } = useCup(id, live ? EVERY : 0);
  if (data && live === !!data.champion) setLive(!data.champion);
  if (!data || data.id !== id) {
    return error ? <main className="page page--oops"><h1>Introuvable</h1><p>Ce tournoi n’existe plus, ou le réseau manque.</p><Link className="go" to="/tournoi">Les tournois</Link></main> : <Wait />;
  }
  return <Running cup={data} onChange={reload} />;
}

/** « Tournoi » : celui en cours, sinon le dernier ; sinon de quoi en lancer un. */
export default function CupHome() {
  const { player } = useAuth();
  const { leagues, scope } = useLeague();
  const { cups, error, reload } = useCups(scope, EVERY);
  const [picked, setPicked] = useState(null);
  if (!cups && !error) return <Wait />;
  const running = (cups ?? []).filter(c => !c.champion);
  const cup = running.find(c => c.id === picked) ?? cups?.[0];
  const free = leagues.some(l => scope.includes(l.id) && !running.some(c => c.league_id === l.id));
  if (!cup) {
    return (
      <main className="page">
        <section className="nocup">
          <img alt="" src={trophyImageLarge('dominator')} />
          <h1>Tournoi</h1>
          <p>De 3 à 16 joueurs, à élimination directe. On tire le tableau, et chaque match se lance d’ici.</p>
          {leagues.length ? <Link className="go" to="/tournoi/nouveau">Lancer un tournoi</Link>
            : <Link className="go" to={player ? '/ligues' : '/login?next=/tournoi'}>{player ? 'Trouver une ligue' : 'Connexion'}</Link>}
        </section>
      </main>
    );
  }
  return (
    <Running key={cup.id} cup={cup} onChange={reload}>
      {(running.length > 1 || (free && (cup.champion || running.length > 0) && leagues.length > 1)) && (
        <nav className="cup__others" aria-label="Autres tournois">
          {running.length > 1 && running.map(c => <button key={c.id} type="button" className={`go go--small${c === cup ? '' : ' go--calm'}`} aria-pressed={c === cup} onClick={() => setPicked(c.id)}>{leagues.find(l => l.id === c.league_id)?.name ?? c.title}</button>)}
          {free && <Link className="go go--small go--calm" to="/tournoi/nouveau">Nouveau tournoi</Link>}
        </nav>
      )}
    </Running>
  );
}
