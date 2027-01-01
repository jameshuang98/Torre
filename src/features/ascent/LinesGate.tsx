import { useCallback } from 'react';
import type { OpeningFloor } from '../../ascent/floors';
import { openNextLine, settleLine, type RunState } from '../../ascent/store';
import { getOpening } from '../../openings/registry';
import { LineViewer } from '../library/LineViewer';
import { FloorHeader } from './FloorPage';
import { GateCard, GateScore } from './GateCard';
import { useDeckGate } from './useDeckGate';

const leaveLine = (at: number) => settleLine(at, 'left');

/** The gate of an opening floor: the opening's lines from memory, one after another. */
export function LinesGate({ floor }: { floor: OpeningFloor }) {
  const opening = getOpening(floor.slug)!;
  const { dealt, run, status, counts, endedHere, settle, deal, card } = useDeckGate(floor, openNextLine, leaveLine);
  const onMiss = useCallback(() => settle((at) => settleLine(at, 'missed')), [settle]);
  const onFinish = useCallback(() => settle((at) => settleLine(at, 'finished')), [settle]);
  const line = dealt && opening.lines.find((l) => l.id === dealt.line)!;

  return (
    <div className="page gate">
      <FloorHeader floor={floor}>{run ? <GateScore run={run} onBoard={counts} /> : null}</FloorHeader>
      {dealt && line ? (
        <>
          <p className="hint gate__note">{lineNote(counts, endedHere, status)}</p>
          <LineViewer
            key={dealt.at}
            opening={opening}
            line={line}
            test={{
              label: `Line ${floor.gate.deck.indexOf(line.id) + 1} of ${floor.gate.deck.length}`,
              onMiss,
              onFinish,
              onward: counts ? null : (
                <button type="button" className="btn btn--primary" onClick={deal}>
                  {status === 'running' ? 'Next line' : 'See the result'}
                </button>
              ),
            }}
          />
        </>
      ) : (
        <GateCard {...card} />
      )}
    </div>
  );
}

/** The line above the board: what leaving would do now. */
function lineNote(counts: boolean, ended: boolean, status: RunState['status'] | null): string {
  if (counts) return 'Leaving partway through a line counts as a miss, and the line starts over.';
  if (!ended) return 'This floor was opened in another tab, so this line already counts as a miss.';
  if (status === 'failed') return 'That was one miss too many, so this try is over. You can still play the line to its end.';
  return status === 'passed' ? 'That was the last line of this try.' : 'You can stop here and go on later.';
}
