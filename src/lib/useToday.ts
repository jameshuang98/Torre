import { useSyncExternalStore } from 'react';
import { localDay } from './day';

const MINUTE_MS = 60_000;

/** Background tabs and sleeping laptops hold timers back, so it also looks when you come back to the page. */
function subscribe(check: () => void) {
  const timer = setInterval(check, MINUTE_MS);
  document.addEventListener('visibilitychange', check);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', check);
  };
}

/** Today, as localDay() counts it. The component renders again when a new day starts, so a page left open keeps up. */
export function useToday(): number {
  return useSyncExternalStore(subscribe, () => localDay(Date.now()));
}
