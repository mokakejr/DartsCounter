import { useEffect, useState } from 'react';

/** « 1 j 14 h », « 3 h 05 », « 12 min » : le temps d'ici une date, mis à jour chaque minute. */
export function useCountdown(date) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick(n => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);
  const min = Math.max(0, Math.ceil((new Date(date) - Date.now()) / 60000));
  const hours = Math.floor((min % 1440) / 60);
  if (min >= 1440) return `${Math.floor(min / 1440)} j${hours ? ` ${hours} h` : ''}`;
  if (min >= 60) return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
  return `${min} min`;
}
