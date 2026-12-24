import { useEffect, type RefObject } from 'react';

/**
 * For a screen that replaces the one you were on, such as the next puzzle. The button you
 * pressed is gone and focus would drop to the page, so the new heading takes it (and is read
 * out by screen readers). If you'd scrolled down past the board (on a phone, to reach the
 * buttons), it scrolls back up so the new board is on screen.
 */
export function useArrivalFocus(
  arrived: boolean,
  headingRef: RefObject<HTMLElement | null>,
  boardRef: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    if (!arrived) return;
    headingRef.current?.focus({ preventScroll: true });
    const board = boardRef.current;
    if (!board) return;
    const clearance = parseFloat(getComputedStyle(board).scrollMarginTop) || 0; // the sticky top bar
    if (board.getBoundingClientRect().top < clearance) board.scrollIntoView({ block: 'start' });
  }, [arrived, headingRef, boardRef]);
}
