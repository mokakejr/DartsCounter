import { useSyncExternalStore } from 'react';

export const useMedia = media => {
  const query = matchMedia(media);
  return useSyncExternalStore(fn => { query.addEventListener('change', fn); return () => query.removeEventListener('change', fn); }, () => query.matches);
};

/** Vrai sur grand écran : même seuil que les feuilles de style. */
export const useWide = () => useMedia('(min-width: 1024px)');
