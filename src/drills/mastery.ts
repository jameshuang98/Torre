import type { Position } from './positions';
import type { DrillProgress } from './store';

/** The levels of an opening, lowest first. */
export const LEVELS = ['seen', 'studied', 'drilled', 'mastered'] as const;
export type Level = (typeof LEVELS)[number];

export const LEVEL_LABEL: Record<Level, string> = {
  seen: 'Seen',
  studied: 'Studied',
  drilled: 'Drilled',
  mastered: 'Mastered',
};

/** A position with this many days between its last review and the next one is mastered. */
export const MASTERED_DAYS = 21;

export interface Mastery {
  /** The highest level whose condition holds, or null for an opening you've never opened. It drops when you forget moves. */
  level: Level | null;
  positions: number;
  /** Positions you've had right first time at least once. */
  right: number;
  /** Positions scheduled 3 or more weeks out. */
  settled: number;
}

export function masteryOf(
  slug: string,
  positions: readonly Position[],
  { cards, openings }: DrillProgress,
  inRepertoire: boolean,
): Mastery {
  const count = positions.length;
  const right = positions.filter(({ key }) => cards[key]?.everRight).length;
  // The gap it was given, not the days left of it, so the level holds while you wait.
  const settled = positions.filter(({ key }) => (cards[key]?.interval ?? 0) >= MASTERED_DAYS).length;
  let level: Level | null = openings[slug] ?? (inRepertoire ? 'seen' : null);
  if (count > 0 && settled === count) level = 'mastered';
  else if (count > 0 && right === count) level = 'drilled';
  return { level, positions: count, right, settled };
}
