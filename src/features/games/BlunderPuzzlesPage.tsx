import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { Review } from '../../drills/schedule';
import type { DrillDay } from '../../drills/today';
import { explain } from '../../games/explain';
import { SITES } from '../../games/model';
import { isSettled, useBlunderDay, type BlunderPuzzle } from '../../games/puzzles';
import { recordBlunder } from '../../games/store';
import { countOf } from '../../lib/countOf';
import { preparePuzzle } from '../../puzzles/line';
import { ReviewStats } from '../drills/ReviewStats';
import { comingUp, inDays } from '../drills/text';
import { PuzzleTrainer } from '../puzzles/PuzzleTrainer';
import { Reasons } from './Reasons';

/** The blunders from your games to put right today, one at a time. */
export default function BlunderPuzzlesPage() {
  const { puzzles, day } = useBlunderDay();
  const first = day.due[0] ?? day.fresh[0];
  /** On the board until you go on, even once its result is saved and it's no longer due. */
  const [puzzle, setPuzzle] = useState<BlunderPuzzle | undefined>(first);
  const [review, setReview] = useState<Review | null>(null);
  const [turn, setTurn] = useState(0);
  if (!puzzle && first) setPuzzle(first); // you'd finished, and another tab or a new day brought more

  const next = () => {
    setPuzzle(first);
    setReview(null);
    setTurn(turn + 1);
  };

  return (
    <div className="page puzzles">
      <h1 className="visually-hidden">Puzzles from your games</h1>
      <ReviewStats day={day} label="Today’s puzzles from your games" />
      {puzzle ? (
        <OnePuzzle
          key={turn}
          puzzle={puzzle}
          review={review}
          onResult={(solved) => setReview(recordBlunder(puzzle.key, solved))}
          onNext={next}
          last={!first}
          autoFocus={turn > 0}
        />
      ) : (
        <Finished day={day} empty={puzzles.length === 0} autoFocus={turn > 0} />
      )}
    </div>
  );
}

interface OnePuzzleProps {
  puzzle: BlunderPuzzle;
  /** The saved result, once you've had one. */
  review: Review | null;
  onResult: (solved: boolean) => void;
  onNext: () => void;
  last: boolean;
  autoFocus: boolean;
}

function OnePuzzle({ puzzle, review, onResult, onNext, last, autoFocus }: OnePuzzleProps) {
  const { game, blunder } = puzzle;
  const line = useMemo(() => preparePuzzle(puzzle), [puzzle]);
  const reasons = useMemo(() => explain(blunder), [blunder]);
  if (!line) throw new Error(`The saved puzzle from the game against ${game.opponent} can’t be played.`);
  return (
    <PuzzleTrainer
      line={line}
      rated={false}
      source={{ href: game.url, text: `View on ${SITES[game.site].name}` }}
      outcome={
        <div className="puzzle-outcome">
          <Reasons {...reasons} why={`Against ${game.opponent} you played ${reasons.yours}. ${reasons.why}`} />
          {review ? <p className="hint">{isSettled(review) ? 'Solved first time, so it won’t come back.' : `It comes back ${inDays(review.interval)}.`}</p> : null}
        </div>
      }
      onResult={({ solved }) => onResult(solved)}
      onNext={onNext}
      nextLabel={last ? 'Finish' : undefined}
      loadingNext={false}
      autoFocus={autoFocus}
    />
  );
}

/** No puzzle on the board: today's are done, or there are none yet. */
function Finished({ day, empty, autoFocus }: { day: DrillDay<BlunderPuzzle>; empty: boolean; autoFocus: boolean }) {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => {
    if (autoFocus) headingRef.current?.focus();
  }, [autoFocus]);
  const done = day.done.length;
  const solved = day.done.filter((review) => review.right).length;
  return (
    <section className="card gate-card" aria-label="Puzzles from your games">
      <h2 className="gate-card__title" ref={headingRef} tabIndex={-1}>
        {empty ? 'No puzzles yet' : done > 0 ? 'Done for today' : 'Nothing due today'}
      </h2>
      {done > 0 ? (
        <p>
          You tried {countOf(done, 'puzzle')} from your games: {solved} solved, {done - solved} missed.
        </p>
      ) : null}
      <p className="muted">{empty ? 'Review a game, and each blunder with one clearly best move becomes a puzzle.' : comingUp(day, 'puzzle')}</p>
      <div className="panel__actions">
        <Link to="/games" className="btn btn--primary">
          Your games
        </Link>
      </div>
    </section>
  );
}
