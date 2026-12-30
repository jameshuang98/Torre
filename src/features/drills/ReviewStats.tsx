import type { DrillDay } from '../../drills/today';
import { Meter } from '../../components/Meter';
import { Pips } from '../../components/Pips';

/** The most pips the ribbon has room for. */
const PIPS = 12;

/** The ribbon over a day's reviews: how many are done, due and new. */
export function ReviewStats<T extends { key: string }>({ day, label }: { day: DrillDay<T>; label: string }) {
  const results = day.done.map((review) => review.right);
  const left = day.due.length + day.fresh.length;
  const total = results.length + left;
  if (total === 0) return null;
  const right = results.filter(Boolean).length;
  return (
    <section className="puzzle-stats review-stats" aria-label={label}>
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
