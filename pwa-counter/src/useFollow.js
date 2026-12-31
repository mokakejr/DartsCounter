import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { connectLive } from './live.js';

/** Entre deux parties à distance, le temps de choisir la suite : si un autre
 *  téléphone la lance avant nous, on y va avec lui. `again` : voir useTable. */
export default function useFollow(again) {
  const navigate = useNavigate();
  useEffect(() => {
    if (!again) return undefined;
    const conn = connectLive(again.follows, {
      role: 'player',
      names: () => [], // on ne garde pas de place : rien ne démarre sans nous
      keep: true,
      onEvent: e => { if (e.event === 'NEXT') navigate(`/lobby/${e.match_id}`, { state: { mine: again.mine } }); },
    });
    return () => conn.close();
  }, [again?.follows]); // eslint-disable-line react-hooks/exhaustive-deps
}
