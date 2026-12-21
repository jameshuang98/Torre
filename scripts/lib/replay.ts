/**
 * Checks a puzzle by replaying its moves with chess.js. The cheap checks on
 * the line's shape are in rowcheck.ts (lineReason).
 *
 * This module imports only chess.js: data.test.ts uses it under the app's
 * tsconfig, which refuses the ".ts" extension Node needs on relative imports.
 */

import { Chess } from 'chess.js';

export type ReplayReason = 'invalidFen' | 'illegalMove' | 'notCheckmate';

/**
 * Why the puzzle does not replay, or null if it does:
 * - invalidFen: chess.js rejects the starting position;
 * - illegalMove: a move is not legal where it is played, or a promotion
 *   letter is missing or does not match;
 * - notCheckmate: `mustMate` (the puzzle is tagged as a mate, see
 *   isMateTagged), but the last move does not mate.
 */
export function replayReason(fen: string, moves: readonly string[], mustMate: boolean): ReplayReason | null {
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
  if (mustMate && !chess.isCheckmate()) return 'notCheckmate';
  return null;
}
