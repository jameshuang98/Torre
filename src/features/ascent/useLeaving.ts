import { useEffect } from 'react';
import { settleLeft } from '../../ascent/store';

/**
 * Leaving a gate with a puzzle or a line on the board counts as a miss. If you closed or refreshed the page, that's
 * settled here when you're back. If you go to another page, `leave` settles it.
 *
 * `leave` returns false when there was nothing to settle. Both callbacks must stay the same between renders.
 */
export function useLeaving(leave: () => boolean, onReturn: () => void) {
  useEffect(() => {
    settleLeft();
    // The browser's Back can bring this page back as it was, from another site: that was leaving too.
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted && leave()) onReturn();
    };
    window.addEventListener('pageshow', onShow);
    return () => {
      window.removeEventListener('pageshow', onShow);
      leave();
    };
  }, [leave, onReturn]);
}
