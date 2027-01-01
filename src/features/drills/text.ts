import { NEW_PER_DAY, type DrillDay } from '../../drills/today';
import { countOf } from '../../lib/countOf';

/** "tomorrow" or "in 3 days". */
export const inDays = (days: number) => (days === 1 ? 'tomorrow' : `in ${days} days`);

/** What comes after today's reviews. `what` is reviewed: positions, or puzzles from your games. */
export function comingUp({ nextIn, waiting }: Pick<DrillDay, 'nextIn' | 'waiting'>, what: 'position' | 'puzzle' = 'position'): string {
  const review = nextIn === null ? '' : `Your next review is ${inDays(nextIn)}. `;
  if (waiting === 0) return review;
  const tomorrow = Math.min(waiting, NEW_PER_DAY);
  const more = waiting > tomorrow ? `, and ${waiting - tomorrow} more after that` : '';
  return `${review}${countOf(tomorrow, `new ${what}`)} ${tomorrow === 1 ? 'waits' : 'wait'} for tomorrow${more}.`;
}
