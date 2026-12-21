/**
 * The structural checks on puzzle rows: the cheap ones, with no chess.js, that
 * run on every row. Shared by scripts/lib/verify.ts (npm run puzzles:verify,
 * and the build's check of its output) and src/puzzles/data.test.ts (npm
 * test), so the two cannot drift apart. The build's CSV parser uses the same
 * patterns.
 *
 * This module must not import anything. data.test.ts type-checks it under the
 * app's tsconfig, which refuses the ".ts" extension that Node needs on a
 * relative import.
 */

export const ID = /^[0-9A-Za-z]+$/;
// Piece placement, side to move, castling, en passant, halfmove clock,
// fullmove number. boardIsWellFormed checks the placement further.
export const FEN = /^[1-8pnbrqkPNBRQK/]+ [wb] (?:-|[KQkq]{1,4}) (?:-|[a-h][36]) \d+ \d+$/;
export const UCI_MOVES = /^[a-h][1-8][a-h][1-8][qrbn]?(?: [a-h][1-8][a-h][1-8][qrbn]?)*$/;
export const THEMES = /^[0-9A-Za-z]+(?: [0-9A-Za-z]+)*$/;
export const OPENING_TAGS = /^(?:[0-9A-Za-z_-]+(?: [0-9A-Za-z_-]+)*)?$/;

/** Lichess's longest mate tag, mateIn5, covers every mate in 5 or more. */
export const LONGEST_MATE_TAG = 5;

/** N for a "mateInN" theme tag, or null if the puzzle has none. */
export function mateInN(themes: readonly string[]): number | null {
  for (const t of themes) {
    const m = /^mateIn(\d+)$/.exec(t);
    if (m) return Number(m[1]);
  }
  return null;
}

/** Tagged "mate" or "mateInN": the line must end in checkmate. */
export function isMateTagged(themes: readonly string[]): boolean {
  return themes.includes('mate') || mateInN(themes) !== null;
}

export type LineReason = 'moveCount' | 'mateLength';

/**
 * What is wrong with the shape of the line, or null:
 * - moveCount: not an even number of moves, at least 2 (the opponent's move,
 *   then the player's moves with the opponent's replies in between);
 * - mateLength: tagged mateInN, but the line is not 2N moves long. Lichess
 *   uses mateIn5 for "mate in 5 or more", so that one needs at least 10.
 */
export function lineReason(moves: readonly string[], themes: readonly string[]): LineReason | null {
  if (moves.length < 2 || moves.length % 2 !== 0) return 'moveCount';
  const n = mateInN(themes);
  if (n !== null && (n >= LONGEST_MATE_TAG ? moves.length < 2 * n : moves.length !== 2 * n)) return 'mateLength';
  return null;
}

/** Whether the FEN's board has 8 ranks of 8 squares and exactly one king per side. */
export function boardIsWellFormed(fen: string): boolean {
  const ranks = (fen.split(' ', 1)[0] ?? '').split('/');
  if (ranks.length !== 8) return false;
  let whiteKings = 0;
  let blackKings = 0;
  for (const rank of ranks) {
    let squares = 0;
    for (const ch of rank) {
      if (ch >= '1' && ch <= '8') squares += Number(ch);
      else {
        squares++;
        if (ch === 'K') whiteKings++;
        if (ch === 'k') blackKings++;
      }
    }
    if (squares !== 8) return false;
  }
  return whiteKings === 1 && blackKings === 1;
}

/**
 * Two puzzles are the same if the player faces the same position: the same
 * placement, side to move, castling rights and en passant square (the clocks
 * are ignored) and the same opponent move.
 */
export function positionKey(fen: string, moves: string): string {
  const fields = fen.split(' ');
  const firstMove = moves.split(' ', 1)[0] ?? '';
  return `${fields.slice(0, 4).join(' ')} ${firstMove}`;
}

/** A row's shape: [id, fen, moves, rating, popularity, plays, themes, openingTags]. */
export type RowShape = [string, string, string, number, number, number, string, string];

export function isPuzzleRow(x: unknown): x is RowShape {
  return (
    Array.isArray(x) &&
    x.length === 8 &&
    [0, 1, 2, 6, 7].every((i) => typeof x[i] === 'string') &&
    [3, 4, 5].every((i) => Number.isInteger(x[i]))
  );
}

export interface RowBand {
  file: string;
  min: number;
  max: number;
  rows: readonly unknown[];
}

export interface RowLimits {
  minPopularity: number;
  minPlays: number;
}

export interface RowProblem {
  file: string;
  /** The puzzle at fault, when the row has an id. */
  id?: string;
  message: string;
}

/**
 * Every structural problem in the bands' rows, in file order. Ids and
 * positions (see positionKey) must be unique across all the bands, so pass
 * every band in one call.
 */
export function checkRows(bands: readonly RowBand[], limits: RowLimits): RowProblem[] {
  const problems: RowProblem[] = [];
  const ids = new Set<string>();
  const positions = new Map<string, string>();
  for (const band of bands) {
    let prev: RowShape | undefined;
    band.rows.forEach((row, i) => {
      if (!isPuzzleRow(row)) {
        problems.push({ file: band.file, message: `row ${i} is not a puzzle row` });
        return;
      }
      const [id, fen, moves, rating, popularity, plays, themes, openingTags] = row;
      const bad = (message: string) => problems.push({ file: band.file, id, message });
      if (!ID.test(id)) bad('bad id');
      if (ids.has(id)) bad('id appears more than once');
      ids.add(id);
      if (!FEN.test(fen) || !boardIsWellFormed(fen)) bad('bad FEN');
      if (!UCI_MOVES.test(moves)) bad('moves are not space-separated UCI');
      else {
        const reason = lineReason(moves.split(' '), themes.split(' '));
        if (reason) bad(`bad line: ${reason}`);
      }
      if (!THEMES.test(themes)) bad('bad or empty themes');
      if (!OPENING_TAGS.test(openingTags)) bad('bad opening tags');
      if (rating < band.min || rating >= band.max) bad(`rating ${rating} is outside ${band.min}-${band.max - 1}`);
      if (popularity < limits.minPopularity || popularity > 100) bad(`popularity ${popularity} is outside ${limits.minPopularity}..100`);
      if (plays < limits.minPlays) bad(`${plays} plays, below ${limits.minPlays}`);
      if (prev && (prev[3] > rating || (prev[3] === rating && !(prev[0] < id)))) bad(`not sorted by rating, then id (after ${prev[0]})`);
      prev = row;
      const key = positionKey(fen, moves);
      const twin = positions.get(key);
      if (twin !== undefined) bad(`same position and first move as ${twin}`);
      else positions.set(key, id);
    });
  }
  return problems;
}
