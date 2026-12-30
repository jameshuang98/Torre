import { Chess, DEFAULT_POSITION, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';

export { DEFAULT_POSITION };
export type { Color, Move, Square };

export type PromotionPiece = Extract<PieceSymbol, 'q' | 'r' | 'b' | 'n'>;

/** The minimal description of a move: enough to replay it. */
export interface MoveInput {
  from: string;
  to: string;
  promotion?: PromotionPiece;
}

export type GameStatusKind = 'playing' | 'check' | 'checkmate' | 'stalemate' | 'draw';

export interface GameStatus {
  kind: GameStatusKind;
  text: string;
}

const COLOR_NAME: Record<Color, string> = { w: 'White', b: 'Black' };

export function colorName(color: Color): string {
  return COLOR_NAME[color];
}

/** Plays `move` on `chess` in place. Returns the move, or null if it is illegal (never throws). */
export function tryMove(chess: Chess, move: MoveInput | string): Move | null {
  try {
    return chess.move(move);
  } catch {
    return null;
  }
}

/** Builds a game from a start position and a list of moves. Throws if any move is illegal. */
export function replay(startFen: string, moves: readonly MoveInput[]): Chess {
  const chess = new Chess(startFen);
  for (const [i, move] of moves.entries()) {
    if (!tryMove(chess, move)) {
      throw new Error(`Illegal move #${i + 1} (${move.from}${move.to}) from ${startFen}`);
    }
  }
  return chess;
}

/** Squares the piece on `square` can legally move to. Empty if there is no movable piece. */
export function legalTargets(chess: Chess, square: string): Square[] {
  if (!isSquare(square)) return [];
  const targets = chess.moves({ square, verbose: true }).map((m) => m.to);
  return [...new Set(targets)];
}

/** True when moving from `from` to `to` is a legal pawn promotion (so the player must pick a piece). */
export function needsPromotion(chess: Chess, from: string, to: string): boolean {
  if (!isSquare(from)) return false;
  return chess.moves({ square: from, verbose: true }).some((m) => m.to === to && m.promotion !== undefined);
}

export function isSquare(value: string): value is Square {
  return /^[a-h][1-8]$/.test(value);
}

/** The full-move number from a FEN (its sixth field). */
export function moveNumberOf(fen: string): number {
  const n = Number(fen.split(' ')[5]);
  return Number.isInteger(n) && n > 0 ? n : 1;
}

/** The position without its move counters, which would tell two ways into it apart. */
export const positionKey = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');

export interface TargetSquare {
  square: Square;
  /** True for captures, including en passant (where the target square itself is empty). */
  capture: boolean;
}

/** Like legalTargets, but says which targets are captures. */
export function legalTargetSquares(chess: Chess, square: string): TargetSquare[] {
  if (!isSquare(square)) return [];
  const byTarget = new Map<Square, boolean>();
  for (const m of chess.moves({ square, verbose: true })) {
    byTarget.set(m.to, byTarget.get(m.to) === true || m.captured !== undefined);
  }
  return [...byTarget].map(([target, capture]) => ({ square: target, capture }));
}

/** Converts a played chess.js move back to the minimal input needed to replay it. */
export function toMoveInput(move: Move): MoveInput {
  const input: MoveInput = { from: move.from, to: move.to };
  if (move.promotion) input.promotion = move.promotion as PromotionPiece;
  return input;
}

/** The square of the king of the side to move, if that king is in check. */
export function checkedKingSquare(chess: Chess): Square | null {
  if (!chess.inCheck()) return null;
  const turn = chess.turn();
  for (const row of chess.board()) {
    for (const piece of row) {
      if (piece && piece.type === 'k' && piece.color === turn) return piece.square;
    }
  }
  return null;
}

export function gameStatus(chess: Chess): GameStatus {
  const turn = chess.turn();
  if (chess.isCheckmate()) {
    const winner = turn === 'w' ? 'b' : 'w';
    return { kind: 'checkmate', text: `Checkmate. ${colorName(winner)} wins.` };
  }
  if (chess.isStalemate()) return { kind: 'stalemate', text: 'Stalemate. The game is a draw.' };
  if (chess.isInsufficientMaterial()) return { kind: 'draw', text: 'Draw by insufficient material.' };
  if (chess.isThreefoldRepetition()) return { kind: 'draw', text: 'Draw by threefold repetition.' };
  if (chess.isDrawByFiftyMoves()) return { kind: 'draw', text: 'Draw by the fifty-move rule.' };
  if (chess.inCheck()) return { kind: 'check', text: `${colorName(turn)} to move, in check.` };
  return { kind: 'playing', text: `${colorName(turn)} to move.` };
}
