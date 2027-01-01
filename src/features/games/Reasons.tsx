import type { Explanation } from '../../games/explain';

/** What was wrong with your move, and what the better one does. */
export function Reasons({ why, better, betterWhy }: Pick<Explanation, 'why' | 'better' | 'betterWhy'>) {
  return (
    <div className="note reasons">
      <p className="note__text">{why}</p>
      <p className="note__text">
        <strong className="reasons__better">Better: {better}.</strong> {betterWhy}
      </p>
    </div>
  );
}
