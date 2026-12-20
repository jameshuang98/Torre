import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import {
  DEFAULT_POSITION,
  checkedKingSquare,
  gameStatus,
  legalTargets,
  needsPromotion,
  replay,
  tryMove,
} from './game';
import { buildSquareStyles, MARK } from './squareStyles';

describe('tryMove', () => {
  it('plays legal moves and returns null for illegal ones instead of throwing', () => {
    const chess = new Chess();
    expect(tryMove(chess, { from: 'e2', to: 'e4' })?.san).toBe('e4');
    expect(tryMove(chess, { from: 'e4', to: 'e5' })).toBeNull();
    expect(tryMove(chess, 'Nf6')?.san).toBe('Nf6');
  });
});

describe('replay', () => {
  it('rebuilds a position from a move list', () => {
    const chess = replay(DEFAULT_POSITION, [
      { from: 'e2', to: 'e4' },
      { from: 'e7', to: 'e5' },
    ]);
    expect(chess.history()).toEqual(['e4', 'e5']);
  });

  it('throws on an illegal move', () => {
    expect(() => replay(DEFAULT_POSITION, [{ from: 'e2', to: 'e5' }])).toThrow(/Illegal move #1/);
  });
});

describe('legalTargets', () => {
  it('lists knight moves from the start position', () => {
    expect(legalTargets(new Chess(), 'g1').sort()).toEqual(['f3', 'h3']);
  });

  it('returns nothing for empty squares and invalid input', () => {
    expect(legalTargets(new Chess(), 'e4')).toEqual([]);
    expect(legalTargets(new Chess(), 'z9')).toEqual([]);
  });

  it('lists a promoting pawn target once, not once per promotion piece', () => {
    const chess = new Chess('8/4P3/8/8/8/8/k7/4K3 w - - 0 1');
    expect(legalTargets(chess, 'e7')).toEqual(['e8']);
  });
});

describe('needsPromotion', () => {
  const chess = new Chess('8/4P3/8/8/8/8/k7/4K3 w - - 0 1');
  it('is true for a pawn reaching the last rank', () => {
    expect(needsPromotion(chess, 'e7', 'e8')).toBe(true);
  });
  it('is false for ordinary moves', () => {
    expect(needsPromotion(chess, 'e1', 'e2')).toBe(false);
  });
});

describe('gameStatus', () => {
  it('reports the side to move', () => {
    expect(gameStatus(new Chess())).toEqual({ kind: 'playing', text: 'White to move.' });
  });

  it("detects checkmate (Fool's mate)", () => {
    const chess = new Chess();
    for (const san of ['f3', 'e5', 'g4', 'Qh4#']) chess.move(san);
    expect(gameStatus(chess)).toEqual({ kind: 'checkmate', text: 'Checkmate. Black wins.' });
    expect(checkedKingSquare(chess)).toBe('e1');
  });

  it('detects stalemate', () => {
    const chess = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(gameStatus(chess).kind).toBe('stalemate');
  });

  it('detects check and finds the checked king', () => {
    const chess = new Chess('4k3/8/8/8/8/8/8/4R1K1 b - - 0 1');
    expect(gameStatus(chess).kind).toBe('check');
    expect(checkedKingSquare(chess)).toBe('e8');
  });
});

describe('buildSquareStyles', () => {
  it('stacks layers with the newest on top and keeps rings separate', () => {
    const styles = buildSquareStyles([
      { square: 'e4', layer: MARK.lastMove },
      { square: 'e4', layer: MARK.legalDot, ring: 'red' },
    ]);
    expect(styles.e4?.backgroundImage).toBe(`${MARK.legalDot}, ${MARK.lastMove}`);
    expect(styles.e4?.boxShadow).toBe('inset 0 0 0 4px red');
  });
});
