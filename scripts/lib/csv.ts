/**
 * Row parsing for the Lichess puzzle CSV (https://database.lichess.org/#puzzles).
 *
 * The file has no quoting: no field contains a comma or a quote. A row is
 * split on commas and must have exactly FIELD_COUNT fields, and every field
 * this pipeline uses must match its expected shape. Anything else is reported
 * as malformed and skipped, never repaired.
 */

export const CSV_HEADER =
  'PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags,DailyDate';

export const FIELD_COUNT = 11;

/** One parsed row, with the fields the pipeline uses. */
export interface SourcePuzzle {
  id: string;
  fen: string;
  /** Space-separated UCI moves; moves[0] is the opponent's move. */
  moves: string;
  rating: number;
  ratingDeviation: number;
  popularity: number;
  plays: number;
  /** Space-separated theme tags. */
  themes: string;
  /** Space-separated opening tags, or "". */
  openingTags: string;
}

export type MalformedReason = 'fieldCount' | 'badField';

export type ParseResult = { ok: true; puzzle: SourcePuzzle } | { ok: false; reason: MalformedReason };

export const ID = /^[0-9A-Za-z]+$/;
const INT = /^-?\d{1,9}$/;
// Piece placement, side to move, castling, en passant, halfmove clock, fullmove number.
// chess.js checks the position itself when the moves are replayed.
export const FEN = /^[1-8pnbrqkPNBRQK/]+ [wb] (?:-|[KQkq]{1,4}) (?:-|[a-h][36]) \d+ \d+$/;
export const UCI_MOVES = /^[a-h][1-8][a-h][1-8][qrbn]?(?: [a-h][1-8][a-h][1-8][qrbn]?)*$/;
export const THEMES = /^[0-9A-Za-z]+(?: [0-9A-Za-z]+)*$/;
export const OPENING_TAGS = /^(?:[0-9A-Za-z_-]+(?: [0-9A-Za-z_-]+)*)?$/;

/** Throws unless `line` is the header this parser expects. */
export function checkHeader(line: string): void {
  if (line !== CSV_HEADER) {
    throw new Error(`Unexpected CSV header.\n  expected: ${CSV_HEADER}\n  found:    ${line.slice(0, 200)}`);
  }
}

function int(s: string, min: number, max: number): number | null {
  if (!INT.test(s)) return null;
  const n = Number(s);
  return n >= min && n <= max ? n : null;
}

export function parseRow(line: string): ParseResult {
  const f = line.split(',');
  if (f.length !== FIELD_COUNT) return { ok: false, reason: 'fieldCount' };
  const [id, fen, moves, ratingS, rdS, popS, playsS, themes, , openingTags] = f as [
    string, string, string, string, string, string, string, string, string, string, string,
  ];
  const rating = int(ratingS, 0, 5000);
  const ratingDeviation = int(rdS, 0, 1000);
  const popularity = int(popS, -100, 100);
  const plays = int(playsS, 0, 1e9);
  if (
    !ID.test(id) ||
    !FEN.test(fen) ||
    !UCI_MOVES.test(moves) ||
    !THEMES.test(themes) ||
    !OPENING_TAGS.test(openingTags) ||
    rating === null ||
    ratingDeviation === null ||
    popularity === null ||
    plays === null
  ) {
    return { ok: false, reason: 'badField' };
  }
  return { ok: true, puzzle: { id, fen, moves, rating, ratingDeviation, popularity, plays, themes, openingTags } };
}
