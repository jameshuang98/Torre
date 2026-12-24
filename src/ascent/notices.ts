import { isHigherRank, rankFor, type Rank } from '../puzzles/ranks';
import { isProvisional } from '../puzzles/rating';
import type { PuzzleProgress } from '../puzzles/store';
import { dailyQuest } from './quest';
import type { AscentProgress } from './store';

/** Something for the System to tell you. */
export type Notice = { kind: 'rank'; rank: Rank } | { kind: 'quest'; day: string };

type Announced = AscentProgress['announced'];

/** What you haven't been told yet. A new rank waits until the rating settles, and never repeats when it dips and recovers. */
export function pendingNotices(puzzles: PuzzleProgress, ascent: AscentProgress, now: number = Date.now()): Notice[] {
  const notices: Notice[] = [];
  const rank = rankFor(puzzles.rating.rating);
  if (!isProvisional(puzzles.rating) && isHigherRank(rank, ascent.announced.rank)) notices.push({ kind: 'rank', rank });
  const quest = dailyQuest(puzzles, ascent, now);
  if (quest.complete && ascent.announced.questDay !== quest.day) notices.push({ kind: 'quest', day: quest.day });
  return notices;
}

/** `announced` once `notice` has been seen. */
export function announce(announced: Announced, notice: Notice): Announced {
  if (notice.kind === 'quest') return { ...announced, questDay: notice.day };
  return isHigherRank(notice.rank, announced.rank) ? { ...announced, rank: notice.rank } : announced;
}
