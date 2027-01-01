import type { Cards } from '../drills/schedule';
import { reviewedOn, type DrillDay } from '../drills/today';
import { dayKey, triedToday } from '../puzzles/stats';
import type { PuzzleProgress } from '../puzzles/store';
import type { AscentProgress } from './store';

export const QUEST_PUZZLES = 15;
export const QUEST_REVIEWS = 10;

export interface DailyQuest {
  /** The local day it's for. */
  day: string;
  /** Puzzles tried today, solved or missed, anywhere in Torre. The ones from your own games count too. */
  puzzles: number;
  /** A gate run ended today, passed or failed. */
  floorTried: boolean;
  /** Opening reviews done today, and how many the quest wants: 10, or all of today's if there are fewer. */
  reviews: { done: number; goal: number };
  complete: boolean;
}

/**
 * Today's quest. It's derived from your progress, so a new local day starts it over by itself.
 * Once announced it stays complete, even if you add an opening that brings more reviews.
 */
export function dailyQuest(
  puzzles: PuzzleProgress,
  ascent: AscentProgress,
  drills: DrillDay,
  blunders: Cards,
  now: number = Date.now(),
): DailyQuest {
  const day = dayKey(now);
  const tried = triedToday(puzzles.history, now) + reviewedOn(blunders, now).length;
  const floorTried = ascent.lastRunEndedAt !== null && dayKey(ascent.lastRunEndedAt) === day;
  const reviewed = drills.done.length;
  const goal = Math.min(QUEST_REVIEWS, reviewed + drills.due.length + drills.fresh.length);
  const reviews = { done: Math.min(reviewed, goal), goal };
  const complete = ascent.announced.questDay === day || (tried >= QUEST_PUZZLES && floorTried && reviewed >= goal);
  return { day, puzzles: tried, floorTried, reviews, complete };
}
