/**
 * The puzzle data contract, shared by the data pipeline (scripts/build-puzzles.ts,
 * which writes public/puzzles/) and the trainer (which reads it).
 *
 * Source: the Lichess puzzle database (CC0), https://database.lichess.org/#puzzles
 * Lichess convention, kept as is: `fen` is the position BEFORE the opponent's
 * move, and moves[0] is that opponent move. The player's solution is moves[1],
 * moves[3], ... with the opponent's replies in between. Moves are UCI
 * ("e2e4", "e7e8q"). In mate puzzles, any move that delivers mate on the last
 * step is correct.
 */

export const PUZZLE_DATA_VERSION = 1;

/** One puzzle as stored on disk: a compact tuple, to keep the files small. */
export type PuzzleRow = [
  id: string,
  fen: string,
  /** Space-separated UCI moves. */
  moves: string,
  rating: number,
  /** Lichess popularity, -100..100. */
  popularity: number,
  plays: number,
  /** Space-separated Lichess theme tags, e.g. "fork middlegame short". */
  themes: string,
  /** Space-separated Lichess opening tags, or "" when the puzzle has none. */
  openingTags: string,
];

/** public/puzzles/<file>: every puzzle whose rating is in [min, max). */
export interface PuzzleBandFile {
  version: typeof PUZZLE_DATA_VERSION;
  min: number;
  max: number;
  rows: PuzzleRow[];
}

export interface PuzzleBand {
  /** Inclusive lower bound of the rating band. */
  min: number;
  /** Exclusive upper bound. */
  max: number;
  /** File name inside public/puzzles/, e.g. "r1000.json". */
  file: string;
  count: number;
}

/** public/puzzles/index.json */
export interface PuzzleManifest {
  version: typeof PUZZLE_DATA_VERSION;
  /** Where the data came from, e.g. "lichess_db_puzzle.csv.zst". */
  source: string;
  /** The source file's Last-Modified date, ISO format. */
  sourceDate: string;
  generatedAt: string;
  /** The filters used, recorded so a rebuild can be reproduced. */
  filters: Record<string, number | string>;
  total: number;
  /** Sorted by min rating, contiguous and non-overlapping. */
  bands: PuzzleBand[];
  /** How many puzzles carry each theme tag. */
  themes: Record<string, number>;
}

/** A puzzle ready to use in the app. */
export interface Puzzle {
  id: string;
  fen: string;
  moves: string[];
  rating: number;
  popularity: number;
  plays: number;
  themes: string[];
  openingTags: string[];
}

const words = (s: string): string[] => (s ? s.split(' ').filter(Boolean) : []);

export function decodePuzzle(row: PuzzleRow): Puzzle {
  const [id, fen, moves, rating, popularity, plays, themes, openingTags] = row;
  return { id, fen, moves: words(moves), rating, popularity, plays, themes: words(themes), openingTags: words(openingTags) };
}

export function encodePuzzle(p: Puzzle): PuzzleRow {
  return [p.id, p.fen, p.moves.join(' '), p.rating, p.popularity, p.plays, p.themes.join(' '), p.openingTags.join(' ')];
}

/** The puzzle's page on Lichess, as a link. */
export function lichessPage(id: string): { href: string; text: string } {
  return { href: `https://lichess.org/training/${id}`, text: 'View on Lichess' };
}
