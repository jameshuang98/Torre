import type { Cards } from '../drills/schedule';
import type { DrillDay } from '../drills/today';
import { isHigherRank, rankFor, type Rank } from '../puzzles/ranks';
import { isProvisional } from '../puzzles/rating';
import type { PuzzleProgress } from '../puzzles/store';
import { dailyQuest } from './quest';
import type { AscentProgress } from './store';

/** Something for the System to tell you. `from` is the rank it last told you, or null for your first one. */
export type Notice = { kind: 'rank'; rank: Rank; from: Rank | null } | { kind: 'quest'; day: string };

/** The part of your progress the System keeps: what's waiting for you to dismiss it, and what it has already told you. */
export type SystemLog = Pick<AscentProgress, 'notices' | 'announced'>;

/** What's true now that the System hasn't told you. A new rank waits until the rating settles, and is only told once. */
export function newNotices(
  puzzles: PuzzleProgress,
  ascent: AscentProgress,
  drills: DrillDay,
  blunders: Cards,
  now: number = Date.now(),
): Notice[] {
  const notices: Notice[] = [];
  const rank = rankFor(puzzles.rating.rating);
  const from = ascent.announced.rank;
  if (!isProvisional(puzzles.rating) && isHigherRank(rank, from)) notices.push({ kind: 'rank', rank, from });
  const quest = dailyQuest(puzzles, ascent, drills, blunders, now);
  if (quest.complete && ascent.announced.questDay !== quest.day) notices.push({ kind: 'quest', day: quest.day });
  return notices;
}

/**
 * Adds a notice to the ones waiting. It's saved, so it stays when the rating dips or the day ends.
 * One of each kind waits at a time: climbing from C to B to A before you look is one rank-up, C to A.
 */
export function tell(log: SystemLog, notice: Notice): SystemLog {
  const waiting = log.notices.find((n) => n.kind === notice.kind);
  const added = notice.kind === 'rank' && waiting?.kind === 'rank' ? { ...notice, from: waiting.from } : notice;
  return {
    notices: [...log.notices.filter((n) => n !== waiting), added],
    announced: notice.kind === 'rank' ? { ...log.announced, rank: notice.rank } : { ...log.announced, questDay: notice.day },
  };
}
