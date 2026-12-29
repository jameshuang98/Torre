import { useEffect, useState } from 'react';

export const READY_MS = 500;

/**
 * False for a moment after a board appears. A button that costs you a miss waits for it, or the second tap of a
 * double tap on "Next" could land on it.
 */
export function useReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), READY_MS);
    return () => clearTimeout(timer);
  }, []);
  return ready;
}
