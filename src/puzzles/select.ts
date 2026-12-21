import { displayRating } from './rating';
import type { Puzzle } from './types';

export type Difficulty = 'easier' | 'normal' | 'harder';

export const DIFFICULTIES: readonly { value: Difficulty; label: string; offset: number }[] = [
  { value: 'easier', label: 'Easier', offset: -200 },
  { value: 'normal', label: 'Normal', offset: 0 },
  { value: 'harder', label: 'Harder', offset: 200 },
];

/**
 * How far from the target rating to look, widening while there are too few puzzles.
 * A window w covers ratings in [target - w, target + w), half-open like the band files,
 * so a window never needs a band for just the puzzles rated exactly at its top.
 */
export const WINDOWS: readonly number[] = [100, 200, 300, 400];
/** Fewer candidates than this in a window, and the window widens. */
export const MIN_CANDIDATES = 10;
/** Puzzles among your last this-many attempts aren't picked again (unless nothing else is near). */
export const RECENT_LIMIT = 200;

export function isDifficulty(value: unknown): value is Difficulty {
  return DIFFICULTIES.some((d) => d.value === value);
}

/** The rating to aim for: your rating plus the difficulty offset, kept inside the data's range. */
export function targetRating(rating: number, difficulty: Difficulty, bounds?: { min: number; max: number }): number {
  const offset = DIFFICULTIES.find((d) => d.value === difficulty)?.offset ?? 0;
  const target = displayRating(rating) + offset;
  return bounds ? Math.max(bounds.min, Math.min(bounds.max, target)) : target;
}

export interface SelectOptions {
  target: number;
  /** A Lichess theme tag, e.g. "fork". Null or omitted: any theme. */
  theme?: string | null;
  /** Ids of recently attempted puzzles, most recent first. */
  recent?: readonly string[];
  /** Returns a number in [0, 1). Pass a seeded one for repeatable picks. */
  random?: () => number;
  minCandidates?: number;
  windows?: readonly number[];
}

export interface Selection {
  puzzle: Puzzle;
  /** The window the puzzle was picked from: ratings in [target - window, target + window). */
  window: number;
  /** How many puzzles were in that window. */
  candidates: number;
  /** True when every puzzle near you had been tried recently, so an old one comes back. */
  repeat: boolean;
}

const near = (pool: readonly Puzzle[], target: number, window: number) =>
  pool.filter((p) => p.rating >= target - window && p.rating < target + window);

/**
 * Picks a puzzle near `target`: the window starts narrow and widens while it
 * holds fewer than `minCandidates` puzzles. In the widest window any puzzle
 * will do. If every puzzle there was tried recently, the one tried longest ago
 * comes back. Returns null when no puzzle (with the theme) is in range at all.
 */
export function selectPuzzle(pool: readonly Puzzle[], options: SelectOptions): Selection | null {
  const { target, theme, recent = [], random = Math.random, minCandidates = MIN_CANDIDATES, windows = WINDOWS } = options;
  const themed = theme ? pool.filter((p) => p.themes.includes(theme)) : pool;
  const recentSet = new Set(recent);
  const fresh = themed.filter((p) => !recentSet.has(p.id));

  for (const [i, window] of windows.entries()) {
    const candidates = near(fresh, target, window);
    const widest = i === windows.length - 1;
    if (candidates.length >= minCandidates || (widest && candidates.length > 0)) {
      const index = Math.min(candidates.length - 1, Math.floor(random() * candidates.length));
      return { puzzle: candidates[index]!, window, candidates: candidates.length, repeat: false };
    }
  }

  const widest = windows[windows.length - 1] ?? 0;
  const tried = near(themed, target, widest);
  if (tried.length === 0) return null;
  const age = new Map<string, number>();
  for (const [i, id] of recent.entries()) if (!age.has(id)) age.set(id, i); // newest position wins
  const oldest = tried.reduce((best, p) => ((age.get(p.id) ?? -1) > (age.get(best.id) ?? -1) ? p : best));
  return { puzzle: oldest, window: widest, candidates: 0, repeat: true };
}

/**
 * Like selectPuzzle, but loads puzzles as it widens, so a narrow window only
 * needs the few rating bands around the target. `load(lo, hi)` returns the
 * puzzles rated in [lo, hi) (whole bands are fine).
 */
export async function findPuzzle(
  load: (lo: number, hi: number) => Promise<readonly Puzzle[]>,
  options: SelectOptions,
): Promise<Selection | null> {
  const windows = options.windows ?? WINDOWS;
  const minCandidates = options.minCandidates ?? MIN_CANDIDATES;
  let result: Selection | null = null;
  for (const [i, window] of windows.entries()) {
    const pool = await load(options.target - window, options.target + window);
    result = selectPuzzle(pool, { ...options, windows: windows.slice(0, i + 1) });
    if (result && !result.repeat && result.candidates >= minCandidates) return result;
  }
  return result;
}

/**
 * A small seeded random number generator (mulberry32), for repeatable picks
 * in tests.
 */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
