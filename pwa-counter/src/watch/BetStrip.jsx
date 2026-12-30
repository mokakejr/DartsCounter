import { censorName } from '../censor.js';
import { betTarget, crowdTable, PAYOUT, BET_LOSS, rulesOf } from './story.js';
import { plural } from './labels.js';
import useFresh from './useFresh.js';
import './BetStrip.css';

/** Le bandeau de jeu : choisir son camp, parier, encaisser. Une seule chose à
 *  la fois, au même endroit pendant tout le match. */
export default function BetStrip({ story, me, side, colorOf, onSide, onBet, onAwards }) {
  const mine = crowdTable(story, [me]).find(f => f.name === me);
  const result = useFresh(mine.last?.turn ?? null, 3500) ? mine.last : null;
  const purse = <span className="bet__purse">{plural(mine.jetons, 'jeton')}</span>;

  if (story.finished) {
    return (
      <section className="bet">
        <p className="bet__title">{story.aborted ? 'Match interrompu' : 'Match terminé'}{purse}</p>
        {onAwards && <button className="bet__option bet__option--main" onClick={onAwards}>VOIR LE PALMARÈS DES GRADINS</button>}
      </section>
    );
  }

  if (!side) {
    return (
      <section className="bet">
        <p className="bet__title">Tu es pour qui ?</p>
        <div className="bet__sides">
          {story.players.map(p => (
            <button key={p} className="bet__side" style={{ '--side': colorOf(p) }} onClick={() => onSide(p)}>{censorName(p)}</button>
          ))}
        </div>
      </section>
    );
  }

  if (result) {
    return (
      <section className={`bet bet--${result.won ? 'won' : 'lost'}`} aria-live="polite">
        <p className="bet__big">{result.won ? `+${result.gain} JETONS` : `RATÉ, −${BET_LOSS}`}</p>
        <p className="bet__title">{result.won && mine.streak > 1 ? `${mine.streak} paris gagnés de suite` : result.won ? 'Bien vu !' : 'La cible en a décidé autrement'}{purse}</p>
      </section>
    );
  }

  const target = betTarget(story);
  const { options } = rulesOf(story);
  const running = story.turn.bets[me];
  const placed = target.bets[me];
  const who = censorName(target.player);
  return (
    <section className="bet">
      <p className="bet__title">
        {placed === undefined ? `Combien pour ${who} ?` : `Pari posé sur ${who}`}
        {purse}
      </p>
      <div className="bet__options">
        {options.map((label, i) => (
          <button
            key={label}
            className={`bet__option${placed === i ? ' bet__option--placed' : ''}`}
            disabled={placed !== undefined}
            onClick={() => onBet(i)}
          >
            {label}
            <small>+{PAYOUT[i]}</small>
          </button>
        ))}
      </div>
      {!target.now && running !== undefined && (
        <p className="bet__running">En jeu sur {censorName(story.turn.player)} : {options[running]}</p>
      )}
    </section>
  );
}
