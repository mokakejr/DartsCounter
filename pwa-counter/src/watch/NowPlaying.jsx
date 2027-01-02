import { forwardRef } from 'react';
import { pseudo, teamName } from '../names.js';
import SvgBoard from '../components/SvgBoard.jsx';
import useTargetSpin from '../components/useTargetSpin.js';
import { comment } from './commentary.js';
import { formOf, nextPlayer, ranking, readTurn, roundOf, rulesOf } from './story.js';
import { campColor, plural, scoreLabel, standing } from './labels.js';
import './NowPlaying.css';

// Les touches d'un même numéro se regroupent : 20 ×3.
function groupHits(hits) {
  const groups = [];
  for (const { label, n } of hits) {
    const text = label ?? 'raté';
    const last = groups.at(-1);
    if (last?.text === text) last.n += n || 1;
    else groups.push({ text, n: n || 1, miss: !label });
  }
  return groups;
}

/** La scène : la cible en direct, qui joue, ce qu'il vient de faire. */
const NowPlaying = forwardRef(function NowPlaying({ story, flash, darts, matchPoint, reply }, boardRef) {
  const { turn } = story;
  const mexicain = story.detail?.kind === 'mexicain' ? story.detail : null;
  const spin = useTargetSpin(mexicain?.target ?? null, mexicain?.round ?? -1);

  const order = ranking(story);
  const won = teamName(story.winners);
  const player = story.finished && story.winner ? story.winner : turn.player;
  const form = formOf(story, player);
  const { unit } = rulesOf(story);
  const live = readTurn(story, turn);
  // Tant que le joueur n'a rien fait de notable, on reste sur le tour d'avant.
  const told = live.level > 0 || live.facts.length || !story.turns.length ? turn : story.turns.at(-1);
  const line = comment({ ...told, player: pseudo(told.player) }, readTurn(story, told));
  const grouped = story.kind === 'cricket';
  const hits = grouped ? groupHits(turn.hits) : turn.hits.map(h => ({ text: h.label ?? 'raté', n: 1, miss: !h.label }));

  return (
    <section className="now">
      <div ref={boardRef} className={`now__board${flash ? ' now__board--hit' : ''}`}>
        <SvgBoard
          theme={mexicain ? 'muertos' : undefined}
          interactive={false}
          darts={darts}
          highlightTarget={mexicain ? spin.value : flash?.target ?? null}
          highlightRing={mexicain ? null : flash?.ring ?? null}
          spinning={!!mexicain && spin.spinning}
          landed={!!mexicain && spin.landed}
        />
      </div>
      <div className="now__text">
        <p className="now__who">
          {story.finished && !story.winner ? (story.aborted ? 'Pause' : 'Égalité') : story.finished ? won : pseudo(player)}
          {!story.finished && form.onFire && <span className="now__fire">EN FEU</span>}
        </p>
        <p className="now__rank">{story.finished ? (story.winner ? (story.winners.length > 1 ? 'remportent le match' : 'remporte le match') : story.aborted ? 'personne ne joue depuis un moment' : 'personne ne l’emporte') : `${standing(order, player)}, ${scoreLabel(story, story.scores[player])}`}</p>
        {!story.finished && (
          <p className="now__hits">
            {hits.map((h, i) => (
              <span key={i} className={`now__hit${h.miss ? ' now__hit--miss' : ''}`}>{h.text}{h.n > 1 && <small> x{h.n}</small>}</span>
            ))}
            {!hits.length && <span className="now__wait">prépare son tour</span>}
          </p>
        )}
        {reply && <p key={reply.key} className="now__reply" style={{ '--side': campColor(story.players, reply.sender_id) }}><b>{pseudo(reply.sender_id)}</b> {reply.message}</p>}
        {!reply && story.finished && story.winner && <p className="now__line">{plural(roundOf(story), 'tour')}, {plural(form.best ?? 0, unit)} au meilleur</p>}
        {reply || story.finished ? null : matchPoint
          ? <p className="now__point">{matchPoint.label}</p>
          : (told.hits.length > 0 || told.blank) && <p className="now__line">{line}</p>}
        {!story.finished && <p className="now__next">Ensuite : {pseudo(nextPlayer(story))}</p>}
      </div>
    </section>
  );
});
export default NowPlaying;
