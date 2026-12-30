import { useEffect, useState } from 'react';

/** Vrai pendant `ms` après un changement de `key`, jamais au premier affichage. */
export default function useFresh(key, ms) {
  const [first] = useState(key);
  const [seen, setSeen] = useState(first); // dernière clé dont le temps est écoulé
  useEffect(() => {
    if (key === seen) return undefined;
    const id = setTimeout(() => setSeen(key), ms);
    return () => clearTimeout(id);
  }, [key, seen, ms]);
  return key !== null && key !== seen;
}
