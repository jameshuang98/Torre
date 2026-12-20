/** Checks a puzzle by replaying its moves with chess.js. */

import { Chess } from 'chess.js';

/** Lichess's longest mate tag, mateIn5, covers every mate in 5 or more. */
export const LONGEST_MATE_TAG = 5;

export type ReplayReason = 'moveCount' | 'invalidFen' | 'illegalMove' | 'notCheckmate' | 'mateLength';

/** N for a "mateInN" theme tag, or null if the puzzle has none. */
export function mateInN(themes: readonly string[]): number | null {
  for (const t of themes) {
    const m = /^mateIn(\d+)$/.exec(t);
    if (m) return Number(m[1]);
  }
  return null;
}

/**
 * Why the puzzle is unusable, or null if it is fine:
 * - moveCount: not an even number of moves, at least 2 (the opponent's move,
 *   then the player's moves with the opponent's replies in between);
 * - invalidFen: chess.js rejects the starting position;
 * - illegalMove: a move is not legal where it is played, or a promotion
 *   letter is missing or does not match;
 * - notCheckmate: tagged "mate" or "mateInN", but the last move does not mate;
 * - mateLength: tagged "mateInN", but the line is not 2N moves long. Lichess
 *   uses mateIn5 for "mate in 5 or more", so that one needs at least 10.
 */
export function replayReason(fen: string, moves: readonly string[], themes: readonly string[]): ReplayReason | null {
  if (moves.length < 2 || moves.length % 2 !== 0) return 'moveCount';
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return 'invalidFen';
  }
  for (const uci of moves) {
    const promotion = uci[4];
    try {
      const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion });
      if (move.promotion !== promotion) return 'illegalMove';
    } catch {
      return 'illegalMove';
    }
  }
  const n = mateInN(themes);
  if ((n !== null || themes.includes('mate')) && !chess.isCheckmate()) return 'notCheckmate';
  if (n !== null && (n >= LONGEST_MATE_TAG ? moves.length < 2 * n : moves.length !== 2 * n)) return 'mateLength';
  return null;
}
