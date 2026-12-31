import { useEffect, useState } from 'react';

/** Un appel, son résultat, son erreur. `key` change : on rappelle, en gardant
 *  l'ancien résultat à l'écran ; key null : on attend. */
export function useApi(key, load) {
  const [state, setState] = useState({ key: null, data: null, error: null });
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (key === null) return undefined;
    let alive = true;
    load()
      .then(data => alive && setState({ key, data, error: null }))
      .catch(error => alive && setState(s => ({ key, data: s.key === key ? s.data : null, error })));
    return () => { alive = false; };
  }, [key, turn]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data: state.data, error: state.error, fresh: state.key === key, reload: () => setTurn(t => t + 1) };
}
