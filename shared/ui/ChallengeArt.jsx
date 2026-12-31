import atelier from './challenges/atelier.webp';
import doubles from './challenges/doubles.webp';
import survie from './challenges/survie.webp';
import tirage from './challenges/tirage.webp';
import total from './challenges/total.webp';
import tour from './challenges/tour.webp';
import { BULL } from './board.js';
import { challengeOf } from './challenges.js';
import ModeArt from './ModeArt.jsx';
import SvgBoard from './SvgBoard.jsx';

const THINGS = { atelier, doubles, survie, tirage, total, tour };

/** L'image d'un challenge, dans son univers (le dé, sans modèle précis). Se place comme ModeArt. */
export default function ChallengeArt({ mode }) {
  const { game } = challengeOf(mode);
  if (THINGS[game]) return <div className="art art--thing" aria-hidden="true"><img src={THINGS[game]} alt="" /></div>;
  if (game === 'bull') return <div className="art" aria-hidden="true"><div className="art__board"><SvgBoard interactive={false} theme={null} highlightTarget={BULL} /></div></div>;
  return <ModeArt game={game === 'moitie' ? 'halveIt' : game} />;
}
