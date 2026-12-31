import { useSyncExternalStore } from 'react';

const query = matchMedia('(min-width: 1024px)');
const subscribe = fn => { query.addEventListener('change', fn); return () => query.removeEventListener('change', fn); };

/** Vrai sur grand écran : même seuil que les feuilles de style. */
export const useWide = () => useSyncExternalStore(subscribe, () => query.matches);
