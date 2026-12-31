import Board from '../../../shared/ui/SvgBoard.jsx';
import { bigHit, smallHit, vibrate } from '../juice.js';

const FEEDBACK = { pick: () => vibrate(5), small: smallHit, big: bigHit };

/** La cible partagée, avec le son et les vibrations du compteur. */
export default function SvgBoard(props) {
  return <Board feedback={FEEDBACK} {...props} />;
}
