import { rankFor } from '../../puzzles/ranks';
import { currentStreak, lastResults, solvedToday } from '../../puzzles/stats';
import type { PuzzleProgress } from '../../puzzles/store';

/** Rating ± RD, rank, streak, solved today and the last 10 results. */
export function PuzzleStats({ progress }: { progress: PuzzleProgress }) {
  const { rating, history } = progress;
  const rank = rankFor(rating.rating);
  const recent = lastResults(history, 10);
  const solved = recent.filter((a) => a.solved).length;

  return (
    <section className="puzzle-stats" aria-label="Your puzzle stats">
      <div className={`rank-badge rank-badge--${rank}`} title={`Rank ${rank}`}>
        <span className="visually-hidden">Rank </span>
        {rank}
      </div>
      <div className="puzzle-stats__item">
        <span className="puzzle-stats__value">
          {Math.round(rating.rating)}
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
            />
          ))}
        </ol>
        <span className="puzzle-stats__label">Last 10</span>
      </div>
    </section>
  );
}
