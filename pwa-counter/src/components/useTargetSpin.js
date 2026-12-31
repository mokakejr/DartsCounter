import { useEffect, useState } from 'react';
import { SECTORS } from '../../../shared/ui/board.js';
import { spinSequence, spinDelays } from '../modes/mexicain.js';
import { bigHit, loadSample, marimba, playSample, reduced, vibrate } from '../juice.js';

const FANFARE = '/sounds/mexicain-tirage.mp3';

// La roulette repart du secteur où la précédente s'est posée : la
// surbrillance ne « saute » jamais d'un bout à l'autre de la cible.
function startIndexFor(previous) {
  const i = SECTORS.indexOf(previous);
  return i === -1 ? 0 : i;
}

// Une manche déjà tirée sur cet écran ne relance pas la roulette (retour en
// arrière via Annuler, puis rejeu jusqu'à la même manche).
function makeSpin(target, roundKey, previous, seenKey) {
  const fresh = roundKey > seenKey;
  return {
    key: roundKey,
    target,
    i: 0,
    prev: previous,
    seenKey: Math.max(seenKey, roundKey),
    seq: target == null || !fresh || reduced() ? null : spinSequence(target, startIndexFor(previous)),
  };
}

/**
 * Animation du tirage (Mexicain) : à chaque nouvelle manche (`roundKey`), la
 * surbrillance tourne de secteur en secteur sur la cible, ralentit, puis se
 * pose sur `target` avec un gros impact et une fanfare de mariachi. Rejouée sur chaque écran (joueurs à
 * distance, gradins) puisqu'elle ne dépend que de l'index de manche.
 *
 * `roundKey` est un index de manche croissant. `hold` met la roulette en
 * attente (ex. récap de fin de manche affiché) : elle démarre quand il
 * repasse à false.
 *
 * Renvoie { value, spinning, landed } :
 *  - value    : valeur à passer en `highlightTarget` à <SvgBoard />
 *  - spinning : la roulette tourne ou attend de tourner (saisie à verrouiller)
 *  - landed   : elle vient de se poser (déclenche le « pop » du secteur)
 * Mode performance : pas de roulette, la cible s'affiche directement.
 */
export default function useTargetSpin(target, roundKey, hold = false) {
  const [spin, setSpin] = useState(() => makeSpin(target, roundKey, null, -Infinity));

  // Nouvelle manche : nouvelle roulette (ajustement d'état pendant le rendu,
  // le motif React pour réagir à un changement de prop sans effet).
  let current = spin;
  if (spin.key !== roundKey || spin.target !== target) {
    current = makeSpin(target, roundKey, spin.target ?? spin.prev, spin.seenKey);
    setSpin(current);
  }

  const { seq, i } = current;
  // Chargée dès le départ de la roulette : prête à l'arrivée.
  useEffect(() => { if (seq) loadSample(FANFARE); }, [seq]);
  useEffect(() => {
    if (hold || !seq || i >= seq.length - 1) return undefined;
    const delays = spinDelays(seq.length);
    const t = setTimeout(() => {
      const next = i + 1;
      if (next === seq.length - 1) { bigHit(); playSample(FANFARE); }
      else { marimba(next); vibrate(4); }
      setSpin(s => (s.seq === seq ? { ...s, i: next } : s));
    }, delays[i]);
    return () => clearTimeout(t);
  }, [seq, i, hold]);

  const spinning = !!seq && i < seq.length - 1;
  if (hold && spinning) return { value: null, spinning: true, landed: false };
  return {
    value: seq ? seq[i] : target,
    spinning,
    landed: !!seq && !spinning,
  };
}
