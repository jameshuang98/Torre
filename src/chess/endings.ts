import type { Chess, Square } from 'chess.js';
import { tryMove } from './game';

/*
 * Exact answers about endings where Black has only a king, and White a queen, one or two rooks, or one pawn.
 * endings.test.ts proves them against every position there is.
 */

/**
 * Can White still force checkmate, whatever Black does? Leaves `chess` as it was.
 * The moves played so far don't count: a repetition or the 50-move rule can still make it a draw.
 */
export function canForceMate(chess: Chess): boolean {
  const pieces = chess.board().flat().filter((p) => p !== null && p.color === 'w' && p.type !== 'k');
  if (chess.turn() === 'w') {
    // With White to move, a queen or a rook always wins.
    if (pieces.some((p) => p!.type === 'q' || p!.type === 'r')) return true;
    const pawn = pieces.find((p) => p!.type === 'p');
    if (!pawn) return false;
    const king = (color: 'w' | 'b') => index(chess.findPiece({ type: 'k', color })[0]!);
    return pawnWins(king('w'), king('b'), index(pawn.square));
  }
  const replies = chess.moves();
  if (replies.length === 0) return chess.isCheckmate();
  return replies.every((reply) => {
    tryMove(chess, reply);
    const won = canForceMate(chess);
    chess.undo();
    return won;
  });
}

/** 0 for a1, 7 for h1, 63 for h8. */
const index = (square: Square) => square.charCodeAt(0) - 97 + 8 * (Number(square[1]) - 1);

const touching = (a: number, b: number) => Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3))) <= 1;
const around = Array.from({ length: 64 }, (_, from) => Array.from({ length: 64 }, (_, to) => to).filter((to) => to !== from && touching(from, to)));

let table: Uint8Array | null = null;
const key = (king: number, lone: number, pawn: number) => (king << 12) | (lone << 6) | pawn;

/** King and pawn against king, with White to move. Squares are 0 for a1 up to 63 for h8. Exported for the proof. */
export function pawnWins(king: number, lone: number, pawn: number): boolean {
  table ??= solvePawnEnding();
  return table[key(king, lone, pawn)] === 1;
}

/**
 * Every win with White to move. It starts from safe promotions and adds positions that lead to a known win, until
 * there are no more. A pawn only moves up, so each square can be finished before the one below it.
 */
function solvePawnEnding(): Uint8Array {
  const white = new Uint8Array(1 << 18);
  const black = new Uint8Array(1 << 18);
  const guards = (pawn: number, square: number) => square >> 3 === (pawn >> 3) + 1 && Math.abs((square & 7) - (pawn & 7)) === 1;

  const whiteWins = (king: number, lone: number, pawn: number) => {
    const ahead = pawn + 8;
    if (ahead !== king && ahead !== lone) {
      if (ahead >= 56) {
        if (!touching(lone, ahead) || touching(king, ahead)) return true;
      } else {
        if (black[key(king, lone, ahead)]) return true;
        const two = ahead + 8;
        if (pawn < 16 && two !== king && two !== lone && black[key(king, lone, two)]) return true;
      }
    }
    return around[king]!.some((to) => to !== pawn && !touching(to, lone) && black[key(to, lone, pawn)]);
  };
  const blackLoses = (king: number, lone: number, pawn: number) => {
    let replies = 0;
    for (const to of around[lone]!) {
      if (touching(to, king) || guards(pawn, to)) continue;
      if (to === pawn || !white[key(king, to, pawn)]) return false;
      replies++;
    }
    return replies > 0;
  };

  for (let pawn = 55; pawn >= 8; pawn--) {
    for (let found = true; found; ) {
      found = false;
      for (let king = 0; king < 64; king++) {
        if (king === pawn) continue;
        for (let lone = 0; lone < 64; lone++) {
          if (lone === pawn || touching(king, lone)) continue;
          const k = key(king, lone, pawn);
          if (!black[k] && blackLoses(king, lone, pawn)) found = Boolean((black[k] = 1));
          if (!white[k] && !guards(pawn, lone) && whiteWins(king, lone, pawn)) found = Boolean((white[k] = 1));
        }
      }
    }
  }
  return white;
}
