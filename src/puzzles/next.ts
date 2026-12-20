import { preparePuzzle, type PuzzleLine } from './line';
import { PuzzleDataError, type PuzzleLoader } from './loader';
import { findPuzzle, targetRating, type Difficulty } from './select';
import type { PuzzleManifest } from './types';

/** Give up after this many unplayable puzzles in a row (bad data). */
const MAX_SKIPS = 5;

export interface NextPuzzleOptions {
  rating: number;
  difficulty: Difficulty;
  theme: string | null;
  /** Ids to avoid, most recent first. */
  recent: readonly string[];
  random?: () => number;
}

export interface NextPuzzle {
  manifest: PuzzleManifest;
  /** Null when no puzzle (with the theme) is near the target rating. */
  line: PuzzleLine | null;
  /** Every nearby puzzle was tried recently, so this is one of them again. */
  repeat: boolean;
}

/**
 * Loads what's needed and picks the next puzzle for a player, ready to solve.
 * A puzzle whose moves don't replay is skipped (with a console warning).
 * Throws a PuzzleDataError if the data can't be loaded, or if puzzle after puzzle won't replay.
 */
export async function nextPuzzle(loader: PuzzleLoader, options: NextPuzzleOptions): Promise<NextPuzzle> {
  const manifest = await loader.manifest();
  const first = manifest.bands[0]!;
  const last = manifest.bands[manifest.bands.length - 1]!;
  const target = targetRating(options.rating, options.difficulty, { min: first.min, max: last.max - 1 });
  const recent = [...options.recent];
  // A saved theme the data no longer has (say, after a rebuild) would find nothing: ignore it.
  const theme = options.theme && (manifest.themes[options.theme] ?? 0) > 0 ? options.theme : null;
  for (let skips = 0; skips < MAX_SKIPS; skips++) {
    const pick = await findPuzzle((lo, hi) => loader.range(lo, hi), {
      target,
      theme,
      recent,
      random: options.random,
    });
    if (!pick) return { manifest, line: null, repeat: false };
    const line = preparePuzzle(pick.puzzle);
    if (line) return { manifest, line, repeat: pick.repeat };
    console.warn(`Skipping puzzle ${pick.puzzle.id}: its moves don't replay.`);
    recent.unshift(pick.puzzle.id);
  }
  throw new PuzzleDataError('invalid', '', `Several puzzles in a row couldn't be played, so the puzzle data looks broken. Rebuild it.`);
}
