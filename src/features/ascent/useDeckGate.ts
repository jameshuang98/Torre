import { useCallback, useRef, useState } from 'react';
import type { Floor } from '../../ascent/floors';
import { asIfLeft, getAscentProgress, runState, settleLeft, startRun, useAscentProgress } from '../../ascent/store';
import { useLeaving } from './useLeaving';
import { leftText } from './words';

/**
 * A gate that deals its floor's deck one card at a time: an opening's lines, or endgames. What's on the board is
 * saved as open until it's settled, so leaving it counts as a miss.
 *
 * `openNext` puts the next card on the board, and `leave` settles it when you go to another page. Both must stay the
 * same between renders.
 */
export function useDeckGate<T extends { at: number }>(floor: Floor, openNext: (floor: number) => T | null, leave: (at: number) => boolean) {
  const saved = useAscentProgress();
  /** What's on the board, or null between cards. */
  const [dealt, setDealt] = useState<T | null>(null);
  const [focusCard, setFocusCard] = useState(false);
  // Read before useLeaving settles it, to explain the extra miss.
  const [cameBack, setCameBack] = useState(() => getAscentProgress().run?.open != null);
  const onBoard = useRef<number | null>(null);
  /** The last card that ended on this page, and not by another tab. */
  const [ended, setEnded] = useState<number | null>(null);

  const leaveBoard = useCallback(() => onBoard.current !== null && leave(onBoard.current), [leave]);
  const onReturn = useCallback(() => {
    setCameBack(true);
    setDealt(null);
  }, []);
  useLeaving(leaveBoard, onReturn);

  /** Puts the run's next card on the board, or shows how the run stands. */
  const deal = () => {
    const next = openNext(floor.number);
    onBoard.current = next?.at ?? null;
    setCameBack(false);
    setFocusCard(true);
    setDealt(next);
  };

  const at = dealt?.at ?? null;
  /** Saves what happened on the board. `save` says whether it was still open. */
  const settle = useCallback(
    (save: (at: number) => boolean) => {
      if (at !== null && save(at) && !getAscentProgress().run?.open) setEnded(at);
    },
    [at],
  );

  const open = saved.run?.open ?? null;
  // An open card that isn't on this board was left (or is being played in another tab).
  const left = open !== null && open.at !== at;
  const progress = left ? asIfLeft(saved) : saved;
  const run = progress.run?.floor === floor.number ? progress.run : null;

  return {
    dealt,
    run,
    status: run && runState(run).status,
    /** What's on the board still counts. */
    counts: !left && open !== null,
    endedHere: at !== null && ended === at,
    settle,
    deal,
    /** For the GateCard, shown when nothing is on the board. */
    card: {
      floor,
      progress,
      run,
      note: progress.run && (left || (cameBack && run)) ? leftText(progress.run) : null,
      autoFocus: focusCard,
      onStart: () => {
        if (startRun(floor.number)) deal();
      },
      onResume: () => {
        settleLeft();
        deal();
      },
    },
  };
}
