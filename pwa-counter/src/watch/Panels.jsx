import { useEffect, useState } from 'react';
import { apiGet } from '../api/client.js';
import { censorName } from '../censor.js';
import CricketBoard from '../components/CricketBoard.jsx';
import Mascot, { mascotFor } from './Mascot.jsx';
import Awards from './Awards.jsx';
import { comment } from './commentary.js';
import { crowdTable, formOf, playedTurns, ranking, readTurn, rulesOf } from './story.js';
import { place, plural, scoreLabel } from './labels.js';
import './Panels.css';

const LEVELS = ['raté', 'correct', 'énorme'];

/** Les derniers tours d'un joueur, un trait par tour : bas, moyen, haut. */
function Form({ story, name, count = 10 }) {
  const turns = formOf(story, name).turns.slice(-count);
  return (
    <span className="form" role="img" aria-label={`Derniers tours : ${turns.map(t => LEVELS[t.level]).join(', ') || 'aucun'}`}>
      {turns.map(t => <i key={t.id} className={`form__bar form__bar--${t.level}`} />)}
    </span>
  );
}

export function ScorePanel({ story }) {
  const current = story.finished ? null : story.turn.player;
  if (story.kind === 'cricket' && story.detail?.labels) {
    return (
      <CricketBoard
        className="panel-cricket"
        labels={story.detail.labels}
        players={story.players}
        marks={story.detail.marks ?? []}
        points={story.players.map(p => story.scores[p] ?? 0)}
        current={story.players.indexOf(current)}
      />
    );
  }
  return (
    <ol className="scores">
      {ranking(story).map(({ name, score, place: at }) => (
        <li key={name} className={`scores__row${name === current ? ' scores__row--active' : ''}${scoreLabel(story, score) === 'éliminé' ? ' scores__row--out' : ''}`}>
          <span className="scores__rank">{at + 1}</span>
          <span className="scores__name">{censorName(name)}</span>
          <Form story={story} name={name} count={6} />
          <b className="scores__score">{score ?? ''}</b>
        </li>
      ))}
    </ol>
  );
}

const names = list => list.map(censorName).join(', ');

/** Le fil : chaque tour raconté, le plus récent en haut. */
export function Feed({ story }) {
  const turns = playedTurns(story).slice(-60).reverse();
  if (!turns.length) return <p className="panel-empty">Le premier tour est en cours. Tout s’écrira ici.</p>;
  const { unit } = rulesOf(story);
  return (
    <ol className="feed">
      {turns.map(turn => {
        const read = readTurn(story, turn);
        const player = censorName(turn.player);
        const right = Object.entries(turn.bets).filter(([, c]) => c === read.level).map(([n]) => n);
        const closed = read.facts.find(f => f.type === 'close');
        return (
          <li key={turn.id} className={`feed__turn feed__turn--${read.level}`}>
            <p className="feed__head">
              <b>{player}</b>
              <span>{plural(read.value, unit)}</span>
            </p>
            <p className="feed__line">{comment({ ...turn, player }, read)}</p>
            {closed && <p className="feed__fact">Ferme {closed.labels.join(', ')}</p>}
            {read.facts.some(f => f.type === 'lead') && <p className="feed__fact">Prend la tête</p>}
            {read.facts.filter(f => f.type === 'life').map(f => (
              <p key={f.name} className="feed__fact">{censorName(f.name)} perd une vie, il en reste {f.left}</p>
            ))}
            {right.length > 0 && <p className="feed__fact">Bien vu : {names(right)}</p>}
            {turn.flips.map((f, i) => (
              <p key={i} className="feed__fact">{censorName(f.name)} lâche {censorName(f.from)} pour {censorName(f.to)}</p>
            ))}
          </li>
        );
      })}
    </ol>
  );
}

/** Tout sur chaque joueur : sa saison, sa soirée, ses duels, ses supporters. */
export function PlayerCards({ story, fans, side, colorOf, onSide }) {
  const [season, setSeason] = useState({});
  const [duels, setDuels] = useState([]);
  const key = story.players.join(',');
  useEffect(() => {
    let alive = true;
    apiGet('/stats/leaderboard')
      .then(list => alive && setSeason(Object.fromEntries(list.map((p, i) => [p.name, { ...p, place: i }]))))
      .catch(() => {}); // hors-ligne : la soirée suffit
    apiGet('/stats/head-to-head', { players: key }).then(list => alive && setDuels(list)).catch(() => {});
    return () => { alive = false; };
  }, [key]);

  const { unit } = rulesOf(story);
  const oneDigit = n => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
  return (
    <ul className="cards">
      {ranking(story).map(({ name, score }) => {
        const s = season[name];
        const form = formOf(story, name);
        const crew = Object.entries(fans).filter(([, f]) => f.side === name);
        const versus = duels
          .filter(d => (d.a === name || d.b === name) && d.a_wins + d.b_wins > 0)
          .map(d => (d.a === name ? { name: d.b, won: d.a_wins, lost: d.b_wins } : { name: d.a, won: d.b_wins, lost: d.a_wins }));
        const facts = [
          form.average !== null && ['Par tour', `${oneDigit(form.average)} ${unit}s`],
          form.best !== null && ['Meilleur tour', plural(form.best, unit)],
          s && ['Classement', `${place(s.place)}, ${s.elo} Elo`],
          s?.games > 0 && ['Victoires', `${Math.round(s.win_rate * 100)} % sur ${s.games}`],
          s?.current_streak > 1 && ['En cours', `${s.current_streak} victoires de suite`],
        ].filter(Boolean);
        return (
          <li key={name} className="card" style={{ '--side': colorOf(name) }}>
            <div className="card__head">
              <h3 className="card__name">{censorName(name)}</h3>
              <span className="card__score">{scoreLabel(story, score)}</span>
            </div>
            {s?.title && <p className="card__title">{s.title}</p>}
            {form.turns.length > 0 && <Form story={story} name={name} count={16} />}
            <dl className="card__facts">
              {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
            {versus.length > 0 && (
              <p className="card__duels">{versus.map(v => `${v.won}-${v.lost} contre ${censorName(v.name)}`).join(' · ')}</p>
            )}
            <div className="card__foot">
              <span className="card__crew">
                {crew.slice(0, 6).map(([n, f]) => <Mascot key={n} id={mascotFor(n, f.avatar)} scarf={colorOf(name)} />)}
                {crew.length === 0 && 'Personne pour l’instant'}
              </span>
              {!story.finished && (
                <button className="card__side" disabled={side === name} onClick={() => onSide(name)}>
                  {side === name ? 'TON CAMP' : 'SOUTENIR'}
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Le classement des gradins, et le palmarès une fois le match fini. */
export function CrowdPanel({ story, fans, me, colorOf, onInvite, onChangeFace }) {
  const table = crowdTable(story, Object.keys(fans));
  const face = name => <Mascot id={mascotFor(name, fans[name]?.avatar)} scarf={colorOf(fans[name]?.side)} />;
  return (
    <div className="crowd">
      {story.finished && !story.aborted && <Awards story={story} fans={fans} colorOf={colorOf} />}
      <ol className="crowd__table">
        {table.map((f, i) => (
          <li key={f.name} className={`crowd__row${f.name === me ? ' crowd__row--me' : ''}${fans[f.name]?.online ? '' : ' crowd__row--gone'}`}>
            <span className="crowd__rank">{i + 1}</span>
            <span className="crowd__face">{face(f.name)}</span>
            <span className="crowd__name">
              {f.name === me ? 'Toi' : censorName(f.name)}
              <small>{f.won + f.lost ? `${plural(f.won, 'pari')} gagné${f.won > 1 ? 's' : ''} sur ${f.won + f.lost}` : 'pas encore de pari'}{f.streak > 1 ? `, ${f.streak} de suite` : ''}</small>
            </span>
            <b className="crowd__jetons">{f.jetons}</b>
          </li>
        ))}
      </ol>
      <div className="crowd__actions">
        <button onClick={onInvite}>INVITER DU MONDE</button>
        <button onClick={onChangeFace}>CHANGER DE MASCOTTE</button>
      </div>
    </div>
  );
}
