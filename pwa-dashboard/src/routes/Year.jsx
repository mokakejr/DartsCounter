import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Fit from '../../../shared/ui/Fit.jsx';
import ModeArt from '../../../shared/ui/ModeArt.jsx';
import { fighterOf, parseFighter } from '../../../shared/ui/fighters.js';
import { fetchYear, fetchYearCard } from '../api/players.js';
import { fmt, hours, monthName, pct, plural } from '../lib/format.js';
import { artOf, modeLabel } from '../lib/modes.js';
import { useApi } from '../lib/useApi.js';
import { useAuth } from '../lib/useAuth.jsx';
import { markYearSeen } from '../lib/year.js';
import { playerPath, usePlayers } from '../lib/usePlayers.jsx';
import { useWide } from '../lib/useWide.js';
import Dartboard from '../ui/Dartboard.jsx';
import { Flames } from '../ui/Flames.jsx';
import { RankRing, rankName } from '../ui/Rank.jsx';
import { Note } from '../ui/bricks.jsx';
import { path } from '../ui/curve.js';
import { fighterImage } from '../ui/fighters.js';
import './Year.css';

const dayName = date => new Date(`${date}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ');
const time = seconds => (seconds < 5400 ? plural(Math.max(1, Math.round(seconds / 60)), 'minute') : plural(Math.round(seconds / 3600), 'heure'));
/** « Du 3 au 7 novembre », « Du 28 juin au 2 juillet », « Le 3 juin ». */
function span(start, end) {
  if (start === end) return `Le ${dayName(start)}`;
  const from = dayName(start), to = dayName(end);
  return `Du ${start.slice(0, 7) === end.slice(0, 7) ? from.split(' ')[0] : from} au ${to}`;
}

/** Une partie, un bâton de craie ; le cinquième barre le paquet. Toute l'année tient dans le carré. */
function Chalk({ n }) {
  const packs = Math.ceil(n / 5), cols = Math.max(3, Math.ceil(Math.sqrt(packs * 1.16)));
  return (
    <svg className="chalk" viewBox={`0 0 ${cols * 55} ${cols * 55}`} aria-hidden="true">
      {Array.from({ length: packs }, (_, k) => {
        const here = Math.min(5, n - k * 5);
        return (
          <g key={k} transform={`translate(${8 + (k % cols) * 55} ${8 + Math.floor(k / cols) * 64}) rotate(${((k * 7) % 5) - 2} 18 22)`}>
            {[0, 1, 2, 3].slice(0, here).map(i => <path key={i} d={`M${i * 10 + ((k + i) % 2)} ${(i * k) % 3}V${44 - ((i + k) % 4)}`} />)}
            {here === 5 && <path d={`M-6 ${35 - (k % 4)}L37 ${9 + (k % 4)}`} />}
          </g>
        );
      })}
    </svg>
  );
}

/** La courbe, et un point sur son sommet (`low` : sur son creux). */
function Climb({ points, low }) {
  const lo = Math.min(...points), hi = Math.max(...points), top = points.indexOf(low ? lo : hi);
  const at = points.map((v, i) => [(i / (points.length - 1)) * 360, 262 - ((v - lo) / (hi - lo || 1)) * 220]);
  const line = path(at);
  return (
    <svg className="climb" viewBox="0 0 360 300" aria-hidden="true">
      <linearGradient id="climb" x1="0" x2="0" y1="0" y2="1"><stop offset="0.2" /><stop offset="1" /></linearGradient>
      <path fill="url(#climb)" d={`${line}V300H0Z`} /><path className="climb__line" d={line} /><circle cx={at[top][0]} cy={at[top][1]} r="11" />
    </svg>
  );
}

const DAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const place = n => (n === 1 ? '1er' : `${n}e`);
const decimal = n => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

/** Des bâtons, le plus haut allumé (ou `lit`) : les heures de la journée, ou les places. */
function Bars({ bars, every = 1, lit }) {
  const top = Math.max(...bars.map(b => b.n)), best = lit ?? bars.findIndex(b => b.n === top);
  const step = 320 / bars.length, w = Math.min(64, step * 0.74);
  return (
    <svg className="bars" viewBox="0 0 360 400" aria-hidden="true">
      {bars.map(({ label, n }, i) => {
        const h = n ? Math.max(8, (n / top) * 290) : 3, x = 20 + step * i + step / 2;
        return (
          <g key={label} className={i === best ? 'is-on' : undefined}>
            <rect x={x - w / 2} y={350 - h} width={w} height={h} rx={Math.min(8, w / 3)} />
            {n > 0 && (every === 1 || i === best) && <text x={x} y={338 - h}>{n}</text>}
            {(i === best || (i % every === 0 && Math.abs(i - best) >= (every > 1 ? 2 : 0))) && <text className="bars__axis" x={x} y="380">{label}</text>}
          </g>
        );
      })}
    </svg>
  );
}

/** Une liste de faits : à gauche ce que c'est, à droite le chiffre. */
const Rows = ({ rows }) => <dl className="story__rows">{rows.map(r => <div key={r.what} className={r.first ? 'is-first' : undefined}><dt>{r.what}{r.more && <small>{r.more}</small>}</dt><dd>{r.value}</dd></div>)}</dl>;

/** Les heures où l'on joue, de la première à la dernière de l'année. */
function hourBars(counts) {
  const from = counts.findIndex(Boolean), to = counts.findLastIndex(Boolean);
  const a = Math.max(0, Math.min(from, 20)), b = Math.max(to, a + 3);
  return counts.slice(a, b + 1).map((n, i) => ({ label: `${a + i} h`, n }));
}

const RECORDS = {
  longest: { what: 'La plus longue', value: r => hours(r.value) },
  fastest: { what: 'La victoire éclair', value: r => hours(r.value) },
  tightest: { what: 'La plus serrée', value: r => plural(r.value, 'point') },
  turn: { what: 'Le plus gros tour', value: r => plural(r.value, 'point') },
  average: { what: 'La meilleure moyenne', value: r => decimal(r.value) },
  checkout: { what: 'La plus grosse sortie', value: r => r.value },
};
const STANDINGS = {
  games: { what: 'Parties', more: v => fmt(v) },
  wins: { what: 'Victoires', more: v => fmt(v) },
  rate: { what: 'Réussite', more: v => `${v} %` },
  seconds: { what: 'Temps de jeu', more: v => hours(v) },
  streak: { what: 'Plus belle série', more: v => `${v} d’affilée` },
  peak: { what: 'Sommet', more: v => fmt(v) },
};
const share = v => `${Math.round(v * 100)} %`;
/** Ce qui vaut ce style, en une phrase. */
const STYLES = {
  boss: v => `${share(v)} de victoires.`,
  second: v => `2e dans ${share(v)} des parties. Si près.`,
  early: v => `${share(v)} des parties avant 11 h.`,
  late: v => `${share(v)} des parties après 18 h.`,
  loyal: v => `${share(v)} des parties sur le même jeu.`,
  curious: v => `${v} jeux différents dans l’année.`,
  slow: v => `${hours(v)} par partie en moyenne.`,
  busy: v => `${plural(v, 'partie')} classées dans l’année.`,
};

const Txt = ({ up, big, sub, children }) => <div className="story__txt"><p>{up}</p><strong><Fit>{big}</Fit></strong>{children}{sub && <span>{sub}</span>}</div>;

/** Les cartes de l'année. Celles qui n'ont rien à raconter ne sont pas là. */
function chapters(y, mine, { of, seat }) {
  const { label, fighter } = of(y.player);
  const me = parseFighter(fighter);
  const my = (yours, theirs) => (mine ? yours : theirs);
  const { favourite: game, best_game: best, nemesis: foe, victim, exploit, rhythm, streak, peak, style, comeback, clutch, fan, bets } = y;
  const ranks = [...y.standings].sort((a, b) => a.rank - b.rank);
  const favouritePlace = y.places.indexOf(Math.max(...y.places)) + 1;
  const luck = Math.round(y.expected);
  const solo = game && modeLabel(game.mode);
  return [
    { key: 'cover', style: seat(y.player), body: <><em>{y.year}</em><img alt="" src={fighterImage(fighter)} /><Txt up={my('Ton année', 'L’année de')} big={label} sub="Ça s’est passé comme ça." /></> },
    {
      key: 'chalk', game: 'fiftyOne',
      body: <><Chalk n={y.games} /><Txt up={my('Tu as joué', 'A joué')} big={plural(y.games, 'partie')}
        sub={`${time(y.seconds)} debout devant la cible.${y.busiest.games > 1 ? ` ${my('Ton', 'Son')} plus gros jour : ${plural(y.busiest.games, 'partie')}, le ${dayName(y.busiest.date)}.` : ''}${y.darts ? ` Au moins ${fmt(y.darts)} fléchettes lancées.` : ''}`} /></>,
    },
    y.games >= 5 && {
      key: 'hours', game: 'tour',
      body: <><Bars bars={hourBars(rhythm.hours)} every={3} /><Txt up={my('Ton heure', 'Son heure')} big={`${rhythm.hour} h`}
        sub={`${plural(rhythm.hours[rhythm.hour], 'partie')} lancée${rhythm.hours[rhythm.hour] > 1 ? 's' : ''} entre ${rhythm.hour} h et ${(rhythm.hour + 1) % 24} h. ${my('Ton', 'Son')} jour : le ${DAYS[rhythm.weekday]}, ${plural(rhythm.weekday_games, 'partie')}.`} /></>,
    },
    y.wins > 0 && {
      key: 'wins', game: 'cricket',
      body: <><Dartboard part={y.wins / y.counted} /><Txt up={my('Tu as gagné', 'A gagné')} big={`${y.wins} fois`}
        sub={`${pct(y.wins, y.counted)} % de ${my('tes', 'ses')} parties classées. Au hasard, ce serait ${luck}. ${my('Ton', 'Son')} meilleur mois : ${monthName(y.best_month, true)}.`} /></>,
    },
    y.counted >= 5 && y.places.length > 2 && {
      key: 'places', game: 'total',
      body: <><Bars bars={y.places.map((n, i) => ({ label: place(i + 1), n }))} /><Txt up={my('Ta place préférée', 'Sa place préférée')} big={place(favouritePlace)}
        sub={`${y.places[favouritePlace - 1]} fois sur ${y.counted}. ${y.last ? `Dernière place : ${y.last} fois.` : 'Jamais dernier à trois ou plus.'}`} /></>,
    },
    game && {
      key: 'game', game: artOf(game.mode),
      body: <><ModeArt game={artOf(game.mode)} /><Txt up={my('Ton jeu', 'Son jeu')} big={solo} sub={`${plural(game.games, 'partie')}${game.wins ? `, dont ${game.wins} gagnée${game.wins > 1 ? 's' : ''}` : ''}.${best ? (best.mode === game.mode ? ` C’est aussi ${my('ton', 'son')} meilleur taux de victoire.` : ` ${my('Ton', 'Son')} meilleur taux de victoire : ${modeLabel(best.mode)}, ${pct(best.wins, best.games)} %.`) : ''}`} /></>,
    },
    foe && {
      key: 'foe', style: seat(foe.name),
      body: <><img alt="" src={fighterImage(of(foe.name).fighter)} /><Txt up={my('Ta bête noire', 'Sa bête noire')} big={of(foe.name).label}
        sub={`${my('T’a battu', 'L’a battu')} ${foe.losses} fois. ${foe.revenge ? `Vengeance : ${foe.revenge} fois.` : my('Tu attends toujours ta revanche.', 'La revanche se fait attendre.')}`} /></>,
    },
    victim?.wins > 1 && victim.name !== foe?.name && {
      key: 'foe', id: 'victim', style: seat(victim.name),
      body: <><img alt="" src={fighterImage(of(victim.name).fighter)} /><Txt up={my('Ta victime préférée', 'Sa victime préférée')} big={of(victim.name).label}
        sub={`${victim.wins} victoires en ${victim.games} parties ensemble.`} /></>,
    },
    exploit && {
      key: 'foe', id: 'exploit', game: 'killer',
      body: <><img alt="" src={fighterImage(of(exploit.name).fighter)} /><Txt up={my('Ton exploit', 'Son exploit')} big={`+${fmt(exploit.gain)} Elo`}
        sub={`Le ${dayName(exploit.date)}, au ${modeLabel(exploit.mode)} : ${of(exploit.name).label} tombe, avec ${fmt(exploit.gap)} points d’avance au classement.`} /></>,
    },
    comeback && {
      key: 'comeback', game: 'survie',
      body: <><Climb points={comeback.curve} low /><Txt up={my('Ta remontada', 'Sa remontada')} big={`−${plural(comeback.gap, 'point')}`}
        sub={`Le ${dayName(comeback.date)}, au ${modeLabel(comeback.mode)} : ${of(comeback.rival).label} menait de ${fmt(comeback.gap)}. Et c’est ${my('toi qui gagnes', `${label} qui gagne`)}.`} /></>,
    },
    clutch && {
      key: 'clutch', game: 'bull',
      body: <><Bars lit={0} bars={[{ label: 'Fini', n: clutch.hits }, { label: 'Raté', n: clutch.chances - clutch.hits }]} /><Txt up={my('Ton sang-froid', 'Son sang-froid')} big={`${pct(clutch.hits, clutch.chances)} %`}
        sub={`Au 301 / 501, ${clutch.chances} tours où ça pouvait finir, ${clutch.hits} où c’est fini.`} /></>,
    },
    streak?.wins > 1 && {
      key: 'fire', style: seat(y.player),
      body: <><Flames streak={Math.max(3, streak.wins)} /><img alt="" src={fighterImage(fighterOf({ ...me, pose: 3 }))} /><Txt up={my('Ta plus belle série', 'Sa plus belle série')} big={`${streak.wins} d’affilée`}
        sub={`${span(streak.start, streak.end)}. ${streak.ended_by ? `${of(streak.ended_by).label} y a mis fin.` : 'Personne ne l’a arrêtée avant la fin de l’année.'}`} /></>,
    },
    peak && y.curve.length > 2 && {
      key: 'peak', game: 'x501',
      body: <><Climb points={y.curve} /><Txt up={my('Ton sommet', 'Son sommet')} big={fmt(peak.elo)}
        sub={`Le ${dayName(peak.date)}. ${peak.last === peak.elo ? my('Tu finis l’année tout en haut.', 'L’année se finit tout en haut.') : `${my('Tu finis l’année', 'L’année se finit')} à ${fmt(peak.last)}.`}`}>
        <h3><RankRing rank={peak.rank} size={38} />{rankName(peak.rank)}</h3></Txt></>,
    },
    fan && {
      key: 'foe', id: 'fan', style: seat(fan.name),
      body: <><img alt="" src={fighterImage(of(fan.name).fighter)} /><Txt up={my('Ton plus grand fan', 'Son plus grand fan')} big={of(fan.name).label}
        sub={`${fan.games} parties dans ${my('ton', 'son')} camp${fan.messages ? `, et ${plural(fan.messages, 'message')} depuis les gradins` : ''}.`} /></>,
    },
    bets && {
      key: 'bets', game: 'mexicain',
      body: <><Bars lit={0} bars={[{ label: 'Gagnés', n: bets.won }, { label: 'Perdus', n: bets.lost }]} /><Txt up={bets.rank === 1 && bets.among > 2 ? 'Roi des paris' : my('Tes paris', 'Ses paris')} big={plural(bets.won, 'gagné')}
        sub={`Sur ${bets.won + bets.lost} paris dans les gradins, ${fmt(Math.abs(bets.jetons))} jetons ${bets.jetons < 0 ? 'perdus' : 'empochés'}.${bets.among > 2 ? ` ${place(bets.rank)} sur ${bets.among}.` : ''}`} /></>,
    },
    y.records.length > 1 && {
      key: 'records', game: 'tirage',
      body: <><Rows rows={y.records.map(r => ({ what: RECORDS[r.kind].what, value: RECORDS[r.kind].value(r), more: `${modeLabel(r.mode)}, ${dayName(r.date)}${r.rival ? `, devant ${of(r.rival).label}` : ''}` }))} />
        <Txt up={y.year} big={my('Tes records', 'Ses records')} /></>,
    },
    ranks.length > 2 && {
      key: 'ranks', game: 'doubles',
      body: <><Rows rows={ranks.map(r => ({ what: STANDINGS[r.kind].what, more: STANDINGS[r.kind].more(r.value), value: place(r.rank), first: r.rank === 1 }))} />
        <Txt up="Face aux autres" big={`${place(ranks[0].rank)} sur ${y.rivals}`} sub={`${STANDINGS[ranks[0].kind].what} : ${STANDINGS[ranks[0].kind].more(ranks[0].value)}. Le classement compte ${my('tes', 'ses')} adversaires de l’année.`} /></>,
    },
    style && {
      key: 'style', style: seat(y.player),
      body: <><img alt="" src={fighterImage(fighterOf({ ...me, pose: 2 }))} /><Txt up={my('Ton style', 'Son style')} big={style.title}
        sub={`${STYLES[style.key](style.value)} ${style.rank === 1 ? 'Personne ne fait plus parmi les adversaires de l’année.' : ''}`} /></>,
    },
    { key: 'card' },
  ].filter(Boolean);
}

/** L'année en une image, celle qui part quand on partage. */
function ShareCard({ name, year, label }) {
  const [card, setCard] = useState(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let url, alive = true;
    setFailed(false);
    fetchYearCard(name, year)
      .then(blob => { if (alive) { url = URL.createObjectURL(blob); setCard({ url, file: new File([blob], `${label}-${year}.jpg`, { type: 'image/jpeg' }) }); } })
      .catch(() => alive && setFailed(true));
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [name, year, label, turn]);
  const files = card && { files: [card.file] };
  const shares = card && navigator.canShare?.(files);
  return (
    <div className="story__card">
      {card ? <img alt={`L’année ${year} de ${label}, en une image`} src={card.url} /> : !failed && <span className="spinner" />}
      {failed && <button type="button" className="go" onClick={() => setTurn(t => t + 1)}>Réessayer</button>}
      {card && (shares
        ? <button type="button" className="go" onClick={() => navigator.share(files).catch(() => {})}>Partager</button>
        : <a className="go" href={card.url} download={card.file.name}>Enregistrer l’image</a>)}
    </div>
  );
}

const Close = ({ onClose }) => (
  <button type="button" className="story__close" onClick={onClose} aria-label="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
);

export default function Year() {
  const { name, year } = useParams();
  const { player } = useAuth();
  const players = usePlayers();
  const navigate = useNavigate();
  const wide = useWide();
  const [at, setAt] = useState(0);
  const { data, error, reload } = useApi(`${name}:${year}`, () => fetchYear(name, year));
  const label = players.of(name).label;
  const cards = data?.games && players.ready ? chapters(data, player?.name === name, players) : [];
  const last = cards.length - 1;
  const close = () => navigate(playerPath(name));

  const mine = player?.name === name;
  const ended = last >= 0 && (wide || at >= last); // sur grand écran, tout est là d'un coup
  useEffect(() => { if (mine && ended) markYearSeen(name, year); }, [mine, ended, name, year]);

  useEffect(() => {
    if (wide || last < 1) return undefined;
    document.documentElement.classList.add('is-locked');
    return () => document.documentElement.classList.remove('is-locked');
  }, [wide, last]);

  if (!cards.length) {
    return error
      ? <main className="page"><Note onRetry={error.status === 404 ? undefined : reload}>{error.status === 404 ? `Personne ne s’appelle ${name}.` : 'Impossible de charger cette année.'}</Note></main>
      : data && !data.games
        ? <main className="page"><Note>{label} n’a pas joué en {year}.</Note></main>
        : <main className="page page--wait" aria-busy="true"><span className="spinner" /></main>;
  }
  const show = ({ key, id = key, game, style, body }, i) => (
    <section key={id} className={`story s-${key}`} data-game={game} style={style}>
      {!wide && <nav aria-hidden="true">{cards.map((c, k) => <i key={c.id ?? c.key} className={k <= i ? 'is-on' : ''} />)}</nav>}
      {key === 'card' ? <ShareCard name={name} year={year} label={label} /> : body}
    </section>
  );
  // Sur grand écran, toute l'année se lit d'un coup.
  if (wide) return <main className="page year"><h1><Fit>{player?.name === name ? 'Ton année' : `L’année de ${label}`} {year}</Fit></h1><div>{cards.map(show)}</div></main>;
  return (
    <main className="year-full">
      {show(cards[at], at)}
      {at > 0 && <button type="button" className="year-full__back" aria-label="Carte précédente" onClick={() => setAt(at - 1)} />}
      {at < last && <button type="button" className="year-full__next" aria-label="Carte suivante" onClick={() => setAt(at + 1)} />}
      <Close onClose={close} />
    </main>
  );
}
