import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import confetti from 'canvas-confetti';
import { censorName } from '../censor.js';
import { pseudo, usePseudos } from '../names.js';
import { playSample, plop, reduced } from '../juice.js';
import { speak } from '../speech.js';
import BetStrip from '../watch/BetStrip.jsx';
import ChatSheet from '../watch/ChatSheet.jsx';
import Entrance from '../watch/Entrance.jsx';
import NowPlaying from '../watch/NowPlaying.jsx';
import { CrowdPanel, Feed, PlayerCards, ScorePanel } from '../watch/Panels.jsx';
import Stands, { Projectile } from '../watch/Stands.jsx';
import { comment } from '../watch/commentary.js';
import { computeMatchPoint } from '../watch/matchPoint.js';
import { nextPlayer, readTurn, roundOf } from '../watch/story.js';
import useFresh from '../watch/useFresh.js';
import { campColor, online, plural } from '../watch/labels.js';
import useStands from '../watch/useStands.js';
import './WatchGame.css';

const NAME_KEY = 'dartsSpectatorName';
const AVATAR_KEY = 'dartsSpectatorAvatar';
const SOUND_KEY = 'dartsStandsSound';
const THROWS = [['👏', 'Applaudir'], ['🌹', 'Lancer une rose'], ['🍺', 'Payer sa bière'], ['🍅', 'Lancer une tomate'], ['💨', 'Souffler un vent']];
const TABS = [['score', 'Score'], ['fil', 'Le fil'], ['joueurs', 'Joueurs'], ['gradins', 'Gradins']];
const WIDE = '(min-width: 768px) and (min-height: 600px)';

function useWide() {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  useEffect(() => {
    const query = window.matchMedia(WIDE);
    const update = () => setWide(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return wide;
}

/** Ce qui mérite d'être crié : { key, text }, ou null. */
function shoutOf(story, live, matchPoint) {
  const { id } = story.turn;
  if (story.finished) return story.winner ? { key: 'fin', text: `${pseudo(story.winner)} gagne !` } : null;
  if (matchPoint) return matchPoint.player ? { key: `point-${id}`, text: 'Balle de match' } : { key: 'derniere', text: 'Dernière manche' };
  const out = live.facts.find(f => f.type === 'out');
  if (out) return { key: `out-${out.name}`, text: `${pseudo(out.name)} est mort` };
  const moment = story.turn.moments.at(-1);
  if (moment) return { key: `${moment}-${id}-${story.turn.moments.length}`, text: `${moment} !` };
  return null;
}

function Shout({ shout }) {
  const fresh = useFresh(shout?.key ?? null, 2000);
  return fresh ? <p key={shout.key} className="watch__shout" aria-live="polite"><span>{shout.text}</span></p> : null;
}

/** Les gradins : tout savoir du match, et le vivre à plusieurs. */
export default function WatchGame() {
  usePseudos();
  const { matchId } = useParams();
  const navigate = useNavigate();
  const [me, setMe] = useState(() => localStorage.getItem(NAME_KEY));
  const [avatar, setAvatar] = useState(() => localStorage.getItem(AVATAR_KEY));
  const seated = me && avatar;
  const stands = useStands(matchId, seated ? me : null, avatar);

  if (!seated) {
    return (
      <Entrance
        initial={{ name: me, avatar }}
        onLeave={() => navigate('/')}
        onEnter={(name, mascot) => {
          const chosen = censorName(name.slice(0, 20));
          localStorage.setItem(NAME_KEY, chosen);
          localStorage.setItem(AVATAR_KEY, mascot);
          setMe(chosen);
          setAvatar(mascot);
        }}
      />
    );
  }
  if (!stands.story) {
    return (
      <div className="watch watch--empty">
        <p>{{ gone: 'Ce match est terminé ou introuvable.', lost: 'Impossible de joindre le match.' }[stands.status] ?? 'On te cherche une place…'}</p>
        {stands.status === 'lost' && <button className="watch__btn" onClick={stands.retry}>RÉESSAYER</button>}
        <button className="watch__btn watch__btn--quiet" onClick={() => navigate('/')}>Retour à l’accueil</button>
      </div>
    );
  }
  return <Match key={matchId} stands={stands} me={me} onLeave={() => navigate('/')} onNext={id => navigate(`/watch/${id}`, { replace: true })} onChangeFace={() => setAvatar(null)} />;
}

function Match({ stands, me, onLeave, onNext, onChangeFace }) {
  const { story, meta, fans, chat, throws, landed, gauge, ola, flash, darts, status, send, throwEmote, retry } = stands;
  const wide = useWide();
  const [tab, setTab] = useState('score');
  const [chatOpen, setChatOpen] = useState(false);
  const [sound, setSound] = useState(() => localStorage.getItem(SOUND_KEY) === 'on');
  const [note, setNote] = useState(null);
  const board = useRef(null);
  const shown = wide && tab === 'score' ? 'fil' : tab;

  const side = fans[me]?.side ?? null;
  const colorOf = useCallback(
    name => campColor(story.players, name),
    [story.players],
  );

  const live = useMemo(() => readTurn(story, story.turn), [story]);
  const last = story.turns.at(-1);
  const lastRead = useMemo(() => last && readTurn(story, last), [story, last]);

  const matchPoint = useMemo(() => {
    const snapshot = player => ({ ...meta, ...story, round: roundOf(story), turn_player: player });
    // Au Cricket, le tour d'un joueur n'apparaît qu'à sa première touche :
    // on prévient dès que le suivant peut conclure.
    return computeMatchPoint(snapshot(story.turn.player), pseudo)
      ?? (story.kind === 'cricket' ? computeMatchPoint(snapshot(nextPlayer(story)), pseudo) : null);
  }, [story, meta]);

  // La foule réagit au tour énorme dès qu'il se dessine, au tour raté quand il
  // est fini.
  const reaction = live.level === 2 ? { id: story.turn.id, level: 2, player: story.turn.player }
    : lastRead?.level === 0 ? { id: last.id, level: 0, player: last.player } : null;
  const reacting = useFresh(reaction && `${reaction.id}-${reaction.level}`, 4000);
  const partying = useFresh(ola, 3000);
  function moodOf(fan) {
    if (story.finished && story.winner) return fan.side === story.winner ? 'cheer' : fan.side ? 'sad' : 'laugh';
    if (partying) return 'cheer';
    if (!reacting) return 'idle';
    const mine = fan.side === reaction.player;
    if (reaction.level === 2) return mine || !fan.side ? 'cheer' : 'shock';
    return mine ? 'sad' : 'laugh';
  }

  // ── Son et commentateur ────────────────────────────────────────────────
  const reply = chat.findLast(m => m.fresh && m.from_player) ?? null;
  useEffect(() => { if (sound && reply) speak(`${pseudo(reply.sender_id)} répond : ${reply.message}`); }, [reply?.key, sound]); // eslint-disable-line react-hooks/exhaustive-deps
  const toldTurn = useRef(story.turns.length);
  useEffect(() => {
    const isNew = story.turns.length > toldTurn.current;
    toldTurn.current = story.turns.length;
    if (!sound || !isNew) return;
    const turn = story.turns.at(-1);
    speak(comment({ ...turn, player: pseudo(turn.player) }, readTurn(story, turn)));
  }, [story, sound]);
  const moment = story.turn.moments.at(-1);
  const heard = useRef(story.turn.moments.length);
  useEffect(() => {
    const isNew = story.turn.moments.length > heard.current;
    heard.current = story.turn.moments.length;
    if (sound && isNew) playSample(moment === 'mexicaine' ? '/sounds/mexicaine1.wav' : '/sounds/gaufre.wav');
  }, [story.turn.moments, moment, sound]);
  useEffect(() => { if (sound && throws.length) plop(); }, [throws.length, sound]);

  const wasFinished = useRef(story.finished);
  useEffect(() => {
    if (story.finished && !wasFinished.current && story.winner && !reduced()) {
      confetti({ particleCount: 160, spread: 100, origin: { y: 0.7 }, disableForReducedMotion: true });
    }
    wasFinished.current = story.finished;
  }, [story.finished, story.winner]);

  // Le lien d'une partie passée, refaite ou arrêtée mène à celle du moment. À la
  // fin d'une partie qu'on a vue, on garde le podium : c'est « Suivre » qui y va.
  const follows = meta.next && (meta.passed || !story.finished) ? meta.next : null;
  useEffect(() => { if (follows) onNext(follows); }, [follows]); // eslint-disable-line react-hooks/exhaustive-deps

  function toggleSound() {
    localStorage.setItem(SOUND_KEY, sound ? 'off' : 'on');
    setSound(!sound);
    if (!sound) speak('Commentateur en place.');
  }
  async function invite() {
    const url = window.location.href;
    try {
      if (navigator.share) { await navigator.share({ title: 'Match de fléchettes en direct', url }); return; }
      await navigator.clipboard.writeText(url);
      setNote('Lien copié');
    } catch (e) {
      if (e?.name === 'AbortError') return;
      setNote(url);
    }
    setTimeout(() => setNote(null), 4000);
  }
  const support = name => send({ event: 'FAN', avatar: fans[me]?.avatar, side: name });

  const count = online(fans).length;
  const shout = partying ? { key: `ola-${ola}`, text: 'La ola !' } : shoutOf(story, live, matchPoint);
  const about = live.level > 0 || !last ? { player: story.turn.player, level: live.level } : { player: last.player, level: lastRead.level };
  const panels = {
    score: <ScorePanel story={story} />,
    fil: <Feed story={story} />,
    joueurs: <PlayerCards story={story} fans={fans} side={side} colorOf={colorOf} onSide={support} />,
    gradins: <CrowdPanel story={story} fans={fans} me={me} colorOf={colorOf} onInvite={invite} onChangeFace={onChangeFace} />,
  };

  return (
    <div className="watch">
      <header className="watch__header">
        <button className="watch__icon" aria-label="Quitter les gradins" onClick={onLeave}>←</button>
        <p className="watch__title">
          {story.mode}
          <span>{story.finished ? 'terminé' : `tour ${roundOf(story)}`}</span>
        </p>
        <button className="watch__count" onClick={() => setTab('gradins')}>{wide ? `${count} dans les gradins` : plural(count, 'fan')}</button>
        <button className="watch__icon" aria-pressed={sound} aria-label={sound ? 'Couper le commentateur' : 'Activer le commentateur'} onClick={toggleSound}>
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" fill="currentColor" />
            <path d={sound ? 'M15.5 9.5a3.5 3.5 0 0 1 0 5M18 7a7 7 0 0 1 0 10' : 'M16 9.5l5 5M21 9.5l-5 5'} />
          </svg>
        </button>
      </header>

      <NowPlaying ref={board} story={story} flash={flash} darts={darts} matchPoint={matchPoint} reply={reply} />

      {wide && <div className="watch__score">{panels.score}</div>}

      <div className="watch__side">
        <nav className="watch__tabs">
          {TABS.filter(([id]) => !wide || id !== 'score').map(([id, label]) => (
            <button key={id} className={`watch__tab${id === shown ? ' watch__tab--on' : ''}`} aria-pressed={id === shown} onClick={() => setTab(id)}>{label}</button>
          ))}
        </nav>
        <div className="watch__panel" key={shown}>{panels[shown]}</div>
      </div>

      <Stands me={me} fans={fans} chat={chat} gauge={gauge} ola={partying ? ola : null} colorOf={colorOf} moodOf={moodOf} />

      <div className="watch__play">
        <BetStrip
          story={story} me={me} side={side} colorOf={colorOf}
          onSide={support}
          onBet={choice => send({ event: 'BET', choice })}
          onAwards={shown === 'gradins' ? null : () => setTab('gradins')}
        />
        <div className="watch__bar">
          {THROWS.map(([emote, label]) => (
            <button key={emote} className="watch__throw" aria-label={label} onClick={() => throwEmote(emote)}>{emote}</button>
          ))}
          <button className="watch__say" onClick={() => setChatOpen(true)}>VANNER</button>
        </div>
      </div>

      <Shout shout={shout} />
      {throws.map(t => <Projectile key={t.key} item={t} targetRef={board} onDone={landed} />)}
      {chatOpen && (
        <ChatSheet
          chat={chat} fans={fans} players={story.players} me={me} about={about}
          onSend={message => { send({ event: 'CHAT_MESSAGE', message }); setChatOpen(false); }}
          onClose={() => setChatOpen(false)}
        />
      )}
      {status === 'lost' && <p className="watch__note">Connexion perdue <button onClick={retry}>REVENIR</button></p>}
      {meta.next && <p className="watch__note">Ils enchaînent <button onClick={() => onNext(meta.next)}>SUIVRE</button></p>}
      {note && <p className="watch__note" role="status">{note}</p>}
    </div>
  );
}
