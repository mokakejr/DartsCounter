import { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { fireWin } from '../../../shared/ui/winEffects.js';
import { reduced } from '../juice.js';
import { winEffectOf } from '../names.js';

/** L'effet que le gagnant a débloqué avec ses niveaux, s'il en a choisi un. */
export default function WinEffect({ winner }) {
  useEffect(() => {
    const own = !reduced() && winEffectOf(winner);
    return own ? fireWin(confetti, own.effect, own.color) : undefined;
  }, [winner]);
  return null;
}
