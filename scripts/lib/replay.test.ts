import { describe, expect, it } from 'vitest';
import { mateInN, replayReason } from './replay.ts';

const check = (fen: string, moves: string, themes: string) => replayReason(fen, moves.split(' '), themes.split(' '));

// Real Lichess puzzles.
const MATE_IN_1 = '6k1/pQp4p/6p1/2p1br1q/2P5/2Nr3P/PP4P1/3R1R1K w - - 0 24'; // KPAlR: d1d3 f5f1#
const SKEWER = 'r7/5ppp/8/1pk5/2b5/5P2/P2R2PP/K1R5 w - - 2 32'; // 078kF, no mate
const MATE_IN_6 = 'r4rk1/p3p2p/1p2R1p1/2pP2N1/2n3BP/8/P1Q2PPK/q7 b - - 3 24'; // 8vgEi, tagged mateIn5
const MATE_IN_6_MOVES = 'a1d4 e6g6 h7g6 c2g6 d4g7 g4e6 f8f7 e6f7 g8h8 g6h5 g7h6 h5h6';

describe('mateInN', () => {
  it('reads N from a mateInN tag', () => {
    expect(mateInN(['mate', 'mateIn2', 'short'])).toBe(2);
    expect(mateInN(['mate', 'long'])).toBeNull();
    expect(mateInN([])).toBeNull();
  });
});

describe('replayReason', () => {
  it('accepts valid puzzles', () => {
    expect(check(MATE_IN_1, 'd1d3 f5f1', 'mate mateIn1 middlegame oneMove')).toBeNull();
    expect(check(SKEWER, 'a1b2 a8a2 b2b1 a2d2', 'crushing endgame short skewer')).toBeNull();
  });

  it('needs an even number of moves, at least two', () => {
    expect(check(SKEWER, 'a1b2', 'skewer')).toBe('moveCount');
    expect(check(SKEWER, 'a1b2 a8a2 b2b1', 'skewer')).toBe('moveCount');
  });

  it('rejects a position chess.js refuses', () => {
    expect(check('8/8/8/8/8/8/8/8 w - - 0 1', 'a1a2 a3a4', 'endgame')).toBe('invalidFen');
  });

  it('rejects an illegal move, including one by the wrong side', () => {
    expect(check(SKEWER, 'a1b2 a8b7', 'skewer')).toBe('illegalMove');
    expect(check(SKEWER, 'a8a2 a1b2', 'skewer')).toBe('illegalMove');
  });

  it('checks promotion letters', () => {
    const fen = '7k/P7/8/8/8/8/4P3/K7 b - - 0 1';
    expect(check(fen, 'h8g8 a7a8q', 'promotion')).toBeNull();
    expect(check(fen, 'h8g8 a7a8', 'promotion')).toBe('illegalMove');
    expect(check(fen, 'h8g8 e2e4q', 'promotion')).toBe('illegalMove');
  });

  it('needs mate puzzles to end in checkmate', () => {
    expect(check(SKEWER, 'a1b2 a8a2 b2b1 a2d2', 'mate mateIn2')).toBe('notCheckmate');
    expect(check(SKEWER, 'a1b2 a8a2 b2b1 a2d2', 'mate')).toBe('notCheckmate');
  });

  it('needs mateInN lines to be 2N moves, or at least 10 for mateIn5', () => {
    expect(check(MATE_IN_1, 'd1d3 f5f1', 'mate mateIn2')).toBe('mateLength');
    expect(check(MATE_IN_1, 'd1d3 f5f1', 'mate mateIn5')).toBe('mateLength');
    expect(check(MATE_IN_6, MATE_IN_6_MOVES, 'mate mateIn5 veryLong')).toBeNull();
  });
});
