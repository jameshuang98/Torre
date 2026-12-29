import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { Position } from '../../drills/positions';
import type { Review } from '../../drills/schedule';
import { recordReview } from '../../drills/store';
import type { DrillDay } from '../../drills/today';
import { useDrillDay } from '../../drills/useDrillDay';
import { Meter } from '../../components/Meter';
import { Pips } from '../../components/Pips';
import { ReviewBoard } from './ReviewBoard';
import { countOf } from '../../lib/countOf';
import { comingUp } from './text';

/** The most pips the ribbon has room for. */
const PIPS = 12;

/** Opening reviews: today's positions, one at a time. */
export default function ReviewPage() {
  const { positions, day } = useDrillDay();
  const first = day.due[0] ?? day.fresh[0];
  /** On the board until you go on, even once its result is saved and it's no longer due. */
  const [position, setPosition] = useState<Position | undefined>(first);
  const [review, setReview] = useState<Review | null>(null);
  const [turn, setTurn] = useState(0);
  if (!position && first) setPosition(first); // you'd finished, and another tab or a new day brought more

  const next = () => {
    setPosition(first);
    setReview(null);
    setTurn(turn + 1);
  };

  return (
    <div className="page review">
      <h1 className="visually-hidden">Opening review</h1>
      <ReviewStats day={day} />
      {position ? (
        <ReviewBoard
          key={turn}
          position={position}
          review={review}
          onResult={(right) => {
            if (!review) setReview(recordReview(position.key, right));
          }}
          onNext={next}
          autoFocus={turn > 0}
        />
      ) : (
        <Finished day={day} empty={positions.length === 0} autoFocus={turn > 0} />
      )}
    </div>
  );
}

function ReviewStats({ day }: { day: DrillDay }) {
  const results = day.done.map((review) => review.right);
  const left = day.due.length + day.fresh.length;
  const total = results.length + left;
  if (total === 0) return null;
  const right = results.filter(Boolean).length;
  return (
    <section className="puzzle-stats review-stats" aria-label="Today’s reviews">
      <Stat value={`${results.length} / ${total}`} label="Today" />
      <Stat value={day.due.length} label="Due" />
      <Stat value={day.fresh.length} label="New" />
      <div className="puzzle-stats__item puzzle-stats__item--recent">
        <Pips
          results={results}
          total={total}
          current={left > 0}
          limit={PIPS}
          label={`${results.length} of ${total} done today: ${right} right first time, ${results.length - right} missed`}
        />
      </div>
      <Meter value={results.length / total} />
    </section>
  );
}

function Stat({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="puzzle-stats__item">
      <span className="puzzle-stats__value">{value}</span>
      <span className="puzzle-stats__label">{label}</span>
    </div>
  );
}

/** No position on the board: today's are done, or there's nothing to review yet. */
function Finished({ day, empty, autoFocus }: { day: DrillDay; empty: boolean; autoFocus: boolean }) {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => {
    if (autoFocus) headingRef.current?.focus();
  }, [autoFocus]);

  const done = day.done.length;
  const right = day.done.filter((review) => review.right).length;
  return (
    <section className="card gate-card" aria-label="Opening reviews">
      <h2 className="gate-card__title" ref={headingRef} tabIndex={-1}>
        {empty ? 'Your repertoire is empty' : done > 0 ? 'Done for today' : 'Nothing due today'}
      </h2>
      {empty ? (
        <p className="muted">
          Find an opening in the Library and add it to your repertoire. Torre then quizzes you on its moves, just before you’d
          forget them.
        </p>
      ) : (
        <>
          {done > 0 ? (
            <p>
              You reviewed {countOf(done, 'position')}: {right} right first time, {done - right} missed.
            </p>
          ) : null}
          <p className="muted">{comingUp(day)}</p>
        </>
      )}
      <div className="panel__actions">
        <Link to="/library" className="btn btn--primary">
          {empty ? 'Go to the Library' : 'Back to the Library'}
        </Link>
      </div>
    </section>
  );
}
