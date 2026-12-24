import { dayKey, triedToday } from '../puzzles/stats';
import type { PuzzleProgress } from '../puzzles/store';
import type { AscentProgress } from './store';

export const QUEST_PUZZLES = 15;

export interface DailyQuest {
  /** The local day it's for. */
  day: string;
  /** Puzzles tried today, solved or missed, anywhere in Torre. */
  puzzles: number;
  /** A gate run ended today, passed or failed. */
  floorTried: boolean;
  complete: boolean;
}

/** Today's quest. It's derived from the two stores, so a new local day starts it over by itself. */
export function dailyQuest(puzzles: PuzzleProgress, ascent: AscentProgress, now: number = Date.now()): DailyQuest {
  const day = dayKey(now);
  const tried = triedToday(puzzles.history, now);
  const floorTried = ascent.lastRunEndedAt !== null && dayKey(ascent.lastRunEndedAt) === day;
  return { day, puzzles: tried, floorTried, complete: tried >= QUEST_PUZZLES && floorTried };
}
