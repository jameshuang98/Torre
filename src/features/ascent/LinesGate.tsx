import { useCallback, useRef, useState } from 'react';
import type { OpeningFloor } from '../../ascent/floors';
import {
  asIfLeft,
  getAscentProgress,
  openNextLine,
  runState,
  settleLeft,
  settleLine,
  startRun,
  useAscentProgress,
  type GateRun,
  type OpenLine,
} from '../../ascent/store';
import { getOpening } from '../../openings/registry';
import { LineViewer } from '../library/LineViewer';
import { FloorHeader } from './FloorPage';
import { GateCard, GateScore } from './GateCard';
import { useLeaving } from './useLeaving';
import { WORDS } from './words';

/** The gate of an opening floor: the opening's lines from memory, one after another. */
export function LinesGate({ floor }: { floor: OpeningFloor }) {
  const saved = useAscentProgress();
  const opening = getOpening(floor.slug)!;
  /** The line on the board, or null between lines. `next` is one that came after another. */
  const [view, setView] = useState<{ dealt: OpenLine; next: boolean } | null>(null);
  const [focusCard, setFocusCard] = useState(false);
  // Read before useLeaving settles it, to explain the extra miss.
  const [cameBack, setCameBack] = useState(() => getAscentProgress().run?.open != null);
  const onBoard = useRef<number | null>(null);
  /** The last line that ended on this page, and not by another tab. */
  const [ended, setEnded] = useState<number | null>(null);

  const leave = useCallback(() => onBoard.current !== null && settleLine(onBoard.current, 'left'), []);
  const onReturn = useCallback(() => {
    setCameBack(true);
    setView(null);
  }, []);
  useLeaving(leave, onReturn);

  /** Puts the run's next line on the board, or shows how the run stands. */
  const deal = () => {
    const dealt = openNextLine(floor.number);
    onBoard.current = dealt?.at ?? null;
    setCameBack(false);
    setFocusCard(true);
    setView(dealt && { dealt, next: view !== null });
  };

  const at = view?.dealt.at ?? null;
  const settle = useCallback(
    (event: 'missed' | 'finished') => {
      if (at !== null && settleLine(at, event) && !getAscentProgress().run?.open) setEnded(at);
    },
    [at],
  );
  const onMiss = useCallback(() => settle('missed'), [settle]);
  const onFinish = useCallback(() => settle('finished'), [settle]);

  const open = saved.run?.open ?? null;
  // An open line that isn't on this board was left (or is being played in another tab).
  const left = open !== null && open.at !== at;
  const progress = left ? asIfLeft(saved) : saved;
  const run = progress.run?.floor === floor.number ? progress.run : null;
  const counts = !left && open !== null;
  const running = run !== null && runState(run).status === 'running';
  const line = view && opening.lines.find((l) => l.id === view.dealt.line)!;

  return (
    <div className="page gate">
      <FloorHeader floor={floor}>{run ? <GateScore run={run} onBoard={counts} /> : null}</FloorHeader>
      {view && line ? (
        <>
          <p className="hint gate__note">{lineNote(counts, ended === at, run)}</p>
          <LineViewer
            key={view.dealt.at}
            opening={opening}
            line={line}
            test={{
              label: `Line ${floor.gate.deck.indexOf(line.id) + 1} of ${floor.gate.deck.length}`,
              onMiss,
              onFinish,
              onward: counts ? null : (
                <button type="button" className="btn btn--primary" onClick={deal}>
                  {running ? 'Next line' : 'See the result'}
                </button>
              ),
              autoFocus: view.next,
            }}
          />
        </>
      ) : (
        <GateCard
          floor={floor}
          progress={progress}
          run={run}
          note={left || (cameBack && run) ? WORDS.opening.left : null}
          autoFocus={focusCard}
          onStart={() => {
            if (startRun(floor.number)) deal();
          }}
          onResume={() => {
            settleLeft();
            deal();
          }}
        />
      )}
    </div>
  );
}

/** The line above the board: what leaving would do now. */
function lineNote(counts: boolean, ended: boolean, run: GateRun | null): string {
  if (counts) return 'Leaving partway through a line counts as a miss, and the line starts over.';
  if (!ended) return 'This floor was opened in another tab, so this line already counts as a miss.';
  const status = run && runState(run).status;
  if (status === 'failed') return 'That was one miss too many, so this try is over. You can still play the line to its end.';
  return status === 'passed' ? 'That was the last line of this try.' : 'You can stop here and go on later.';
}
