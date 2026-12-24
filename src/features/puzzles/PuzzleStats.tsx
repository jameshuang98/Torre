import { rankFor, type Rank } from '../../puzzles/ranks';
import { displayRating, isProvisional, puzzlesUntilSettled } from '../../puzzles/rating';
import { currentStreak, lastResults, solvedToday } from '../../puzzles/stats';
import type { PuzzleProgress } from '../../puzzles/store';

/** Rating ± RD, rank, streak, solved today and the last 10 results. */
export function PuzzleStats({ progress }: { progress: PuzzleProgress }) {
  const { rating, history } = progress;
  const rank = rankFor(rating.rating);
  const provisional = isProvisional(rating);
  const recent = lastResults(history, 10);
  const solved = recent.filter((a) => a.solved).length;
  const left = provisional ? puzzlesUntilSettled(rating) : 0;

  return (
    <section className="puzzle-stats" aria-label="Your puzzle stats">
      <RankBadge rank={rank} provisional={provisional} />
      <div className="puzzle-stats__item">
        <span className="puzzle-stats__value">
          <RatingValue rating={rating.rating} provisional={provisional} />
          <span className="puzzle-stats__rd" title="Rating deviation: how sure the rating is">
            ±{Math.round(rating.rd)}
          </span>
        </span>
        <span className="puzzle-stats__label">Rating</span>
      </div>
      <div className="puzzle-stats__item">
        <span className="puzzle-stats__value">{currentStreak(history)}</span>
        <span className="puzzle-stats__label">Streak</span>
      </div>
      <div className="puzzle-stats__item">
        <span className="puzzle-stats__value">{solvedToday(history)}</span>
        <span className="puzzle-stats__label">Today</span>
      </div>
      <div className="puzzle-stats__item puzzle-stats__item--recent">
        <ol className="recent-results" aria-label={`Last ${recent.length} results: ${solved} solved`}>
          {recent.length === 0 ? <li className="recent-results__none">No puzzles yet</li> : null}
          {recent.map((a, i) => (
            <li
              key={`${a.at}-${a.id}-${i}`}
              className={`recent-results__dot recent-results__dot--${a.solved ? 'good' : 'bad'}`}
              title={`${a.solved ? 'Solved' : 'Failed'}: puzzle rated ${a.puzzleRating}`}
              aria-hidden="true"
            />
          ))}
        </ol>
        <span className="puzzle-stats__label">Last 10</span>
      </div>
      {provisional ? (
        <p className="puzzle-stats__note">
          Provisional (?): it settles after about {left} more {left === 1 ? 'puzzle' : 'puzzles'}.
        </p>
      ) : null}
    </section>
  );
}

/** A rating as shown everywhere: rounded, with a "?" while it's provisional. */
export function RatingValue({ rating, provisional }: { rating: number; provisional: boolean }) {
  return (
    <>
      {displayRating(rating)}
      {provisional ? (
        <>
          <span className="rating-provisional" aria-hidden="true">
            ?
          </span>
          <span className="visually-hidden"> (provisional)</span>
        </>
      ) : null}
    </>
  );
}

/** Your rank as a badge, with a "?" while the rating behind it is provisional. */
export function RankBadge({ rank, provisional = false }: { rank: Rank; provisional?: boolean }) {
  return (
    <div
      className={`rank-badge rank-badge--${rank}${provisional ? ' rank-badge--provisional' : ''}`}
      title={provisional ? `Rank ${rank} (provisional)` : `Rank ${rank}`}
    >
      <span className="visually-hidden">Rank </span>
      {rank}
      {provisional ? (
        <>
          <span className="rank-badge__mark" aria-hidden="true">
            ?
          </span>
          <span className="visually-hidden"> (provisional)</span>
        </>
      ) : null}
    </div>
  );
}
