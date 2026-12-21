import { describe, expect, it } from 'vitest';
import { replayReason } from './replay.ts';

const check = (fen: string, moves: string, mustMate = false) => replayReason(fen, moves.split(' '), mustMate);

// Real Lichess puzzles.
const MATE_IN_1 = '6k1/pQp4p/6p1/2p1br1q/2P5/2Nr3P/PP4P1/3R1R1K w - - 0 24'; // KPAlR: d1d3 f5f1#
const SKEWER = 'r7/5ppp/8/1pk5/2b5/5P2/P2R2PP/K1R5 w - - 2 32'; // 078kF, no mate
const MATE_IN_6 = 'r4rk1/p3p2p/1p2R1p1/2pP2N1/2n3BP/8/P1Q2PPK/q7 b - - 3 24'; // 8vgEi, tagged mateIn5
const MATE_IN_6_MOVES = 'a1d4 e6g6 h7g6 c2g6 d4g7 g4e6 f8f7 e6f7 g8h8 g6h5 g7h6 h5h6';

describe('replayReason', () => {
  it('accepts valid puzzles', () => {
    expect(check(MATE_IN_1, 'd1d3 f5f1', true)).toBeNull();
    expect(check(SKEWER, 'a1b2 a8a2 b2b1 a2d2')).toBeNull();
    expect(check(MATE_IN_6, MATE_IN_6_MOVES, true)).toBeNull();
  });

  it('rejects a position chess.js refuses', () => {
    expect(check('8/8/8/8/8/8/8/8 w - - 0 1', 'a1a2 a3a4')).toBe('invalidFen');
  });

  it('rejects an illegal move, including one by the wrong side', () => {
    expect(check(SKEWER, 'a1b2 a8b7')).toBe('illegalMove');
    expect(check(SKEWER, 'a8a2 a1b2')).toBe('illegalMove');
  });

  it('checks promotion letters', () => {
    const fen = '7k/P7/8/8/8/8/4P3/K7 b - - 0 1';
    expect(check(fen, 'h8g8 a7a8q')).toBeNull();
    expect(check(fen, 'h8g8 a7a8')).toBe('illegalMove');
    expect(check(fen, 'h8g8 e2e4q')).toBe('illegalMove');
  });

  it('needs a mate puzzle to end in checkmate', () => {
    expect(check(SKEWER, 'a1b2 a8a2 b2b1 a2d2', true)).toBe('notCheckmate');
    expect(check(MATE_IN_1, 'd1d3 f5f2', true)).toBe('notCheckmate');
  });
});
