import { Chess } from 'chess.js';
import { moveNumberOf, toMoveInput, tryMove, type Color, type MoveInput } from '../chess/game';
import type { Puzzle } from './types';

/** One move of a puzzle's line, ready to show on a board. */
export interface PuzzlePly {
  /** Index into puzzle.moves: 0 is the opponent's setup move, then the player's moves are the odd ones. */
  index: number;
  move: MoveInput;
  san: string;
  color: Color;
  moveNumber: number;
  fenBefore: string;
  fenAfter: string;
  byPlayer: boolean;
}

/** What it takes to solve a puzzle on a board, whether it's from the Lichess data or one of your own games. */
export interface SolvableLine {
  /** The side the player plays: the side that moves after moves[0]. */
  you: Color;
  plies: PuzzlePly[];
}

export interface PuzzleLine extends SolvableLine {
  puzzle: Puzzle;
}

/** "e7e8q" to { from: 'e7', to: 'e8', promotion: 'q' }, or null if it isn't UCI. */
export function parseUci(uci: string): MoveInput | null {
  const m = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(uci);
  if (!m) return null;
  const move: MoveInput = { from: m[1]!, to: m[2]! };
  if (m[3]) move.promotion = m[3] as MoveInput['promotion'];
  return move;
}

export function sameMove(a: MoveInput, b: MoveInput): boolean {
  return a.from === b.from && a.to === b.to && (a.promotion ?? null) === (b.promotion ?? null);
}

/** Plays `move` from `fen` and describes it, or returns null if it's illegal. */
export function plyFrom(fen: string, move: MoveInput, index: number): PuzzlePly | null {
  const chess = new Chess(fen);
  const played = tryMove(chess, move);
  if (!played) return null;
  return {
    index,
    move: toMoveInput(played),
    san: played.san,
    color: played.color,
    moveNumber: moveNumberOf(fen),
    fenBefore: fen,
    fenAfter: chess.fen(),
    byPlayer: index % 2 === 1,
  };
}

/**
 * Replays a puzzle's moves into a line. Returns null for a puzzle that can't be
 * played: a bad FEN, an illegal move, or a line that doesn't end on the player's move.
 */
export function preparePuzzle<P extends Pick<Puzzle, 'fen' | 'moves'>>(puzzle: P): (SolvableLine & { puzzle: P }) | null {
  if (puzzle.moves.length < 2 || puzzle.moves.length % 2 !== 0) return null;
  let fen: string;
  try {
    fen = new Chess(puzzle.fen).fen();
  } catch {
    return null;
  }
  const plies: PuzzlePly[] = [];
  for (const [index, uci] of puzzle.moves.entries()) {
    const move = parseUci(uci);
    const ply = move && plyFrom(fen, move, index);
    if (!ply) return null;
    plies.push(ply);
    fen = ply.fenAfter;
  }
  return { puzzle, you: plies[1]!.color, plies };
}
