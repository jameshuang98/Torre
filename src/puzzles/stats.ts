import { RECENT_LIMIT } from './select';
import type { Attempt } from './store';

/** Ids of the most recent attempts, newest first, without repeats. */
export function recentIds(history: readonly Attempt[], limit: number = RECENT_LIMIT): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  for (let i = history.length - 1; i >= 0 && ids.length < limit; i--) {
    const id = history[i]!.id;
    if (!seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }
  return ids;
}

/** Puzzles solved in a row, counting back from the latest. */
export function currentStreak(history: readonly Attempt[]): number {
  let streak = 0;
  for (let i = history.length - 1; i >= 0 && history[i]!.solved; i--) streak++;
  return streak;
}

const dayKey = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/** Puzzles solved since local midnight. */
export function solvedToday(history: readonly Attempt[], now: number = Date.now()): number {
  const today = dayKey(now);
  return history.filter((a) => a.solved && dayKey(a.at) === today).length;
}

/** The last `n` attempts, oldest first. */
export function lastResults(history: readonly Attempt[], n = 10): readonly Attempt[] {
  return history.slice(-n);
}
