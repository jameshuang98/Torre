import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { endingOf, movesLeft } from './endgame';

/** The game after these moves from a position with White to move. */
function after(pieces: string, moves: string, clock = 0): Chess {
  const chess = new Chess(`${pieces} w - - ${clock} 1`);
  for (const san of moves.split(' ').filter(Boolean)) chess.move(san);
  return chess;
}
const ending = (pieces: string, moves: string, clock?: number) => endingOf(after(pieces, moves, clock));

describe('endingOf', () => {
  it('goes on while White can still force mate, even after losing one of two rooks', () => {
    expect(ending('8/8/8/4k3/8/8/8/R3K2R', '')).toBeNull();
    expect(ending('8/8/8/4k3/8/8/8/R3K2R', 'Ra5+ Kd4')).toBeNull();
    expect(ending('8/8/2k5/1R6/8/8/6R1/6K1', 'Kf2')).toBeNull();
    expect(ending('8/8/2k5/1R6/8/8/6R1/6K1', 'Kf2 Kxb5')).toBeNull();
  });

  it('is won only by checkmate', () => {
    expect(ending('1k6/3Q4/2K5/8/8/8/8/8', 'Qb7#')).toEqual({ won: true, title: 'Checkmate', text: 'You won in 1 move.' });
    expect(ending('8/8/8/4k3/8/8/8/R3K2R', 'Ra2 Kf4 Ra4+ Ke3 Rh3#')).toMatchObject({ won: true, text: 'You won in 3 moves.' });
  });

  it('counts stalemate as a miss', () => {
    expect(ending('k7/3Q4/8/8/8/3K4/8/8', 'Qc7')).toEqual({
      won: false,
      title: 'Stalemate',
      text: 'Black isn’t in check and has no legal move, so it’s a draw.',
    });
  });

  it('ends at once when Black can take the last piece, and says so', () => {
    expect(ending('8/8/8/4k3/8/8/8/3QK3', 'Qd5+')).toEqual({
      won: false,
      title: 'No longer a win',
      text: 'Black can take your queen, and a king can’t checkmate alone.',
    });
    expect(ending('8/8/2k5/1R6/4K3/8/8/8', 'Rb7')).toMatchObject({ won: false, text: expect.stringContaining('take your rook') as string });
  });

  it('ends when a pawn can’t win any more, and names the moves that did if there were few', () => {
    expect(ending('8/3k4/8/8/4K3/2P5/8/8', 'Kd4')).toEqual({
      won: false,
      title: 'No longer a win',
      text: 'Black can now stop your pawn, so with the best defense it’s a draw. Only Kd5 still won.',
    });
    expect(ending('4k3/8/8/8/8/8/4P3/4K3', 'e4')?.text).toMatch(/ Kd2 and Kf2 still won\.$/);
    expect(ending('8/k1P5/2K5/8/8/8/8/8', 'c8=Q')).toMatchObject({ title: 'Stalemate', text: expect.stringContaining('c8=R, Kd7 and Kd6 still won.') as string });
    expect(ending('8/k1P5/2K5/8/8/8/8/8', 'c8=R')).toBeNull();
    expect(ending('8/k1P5/2K5/8/8/8/8/8', 'c8=B')?.text).toMatch(/^A king and a bishop can’t checkmate a king\./);
  });

  it('doesn’t name a move that would have been a draw by the 50-move rule', () => {
    expect(ending('8/3k4/8/8/4K3/2P5/8/8', 'c4', 97)?.text).toMatch(/ Only Kd5 still won\.$/);
    expect(ending('8/3k4/8/8/4K3/2P5/8/8', 'c4', 99)?.text).toMatch(/so with the best defense it’s a draw\.$/);
  });

  it('counts a third repetition and 50 quiet moves as draws, but not a mate on the 50th', () => {
    const back = 'Ra2 Kd5 Ra1 Ke5';
    expect(ending('8/8/8/4k3/8/8/8/R3K2R', back)).toBeNull();
    expect(ending('8/8/8/4k3/8/8/8/R3K2R', `${back} ${back}`)).toMatchObject({ won: false, title: 'Draw', text: expect.stringContaining('three times') as string });
    expect(ending('8/8/8/4k3/8/8/8/R3K2R', 'Ra2', 99)).toMatchObject({ won: false, title: 'Draw', text: expect.stringContaining('Fifty') as string });
    expect(ending('1k6/3Q4/2K5/8/8/8/8/8', 'Qb7#', 99)).toMatchObject({ won: true });
  });

  it('leaves the game as it was', () => {
    const chess = after('8/3k4/8/8/4K3/2P5/8/8', 'Kd4');
    const before = [chess.fen(), ...chess.history()];
    endingOf(chess);
    expect([chess.fen(), ...chess.history()]).toEqual(before);
  });
});

it('movesLeft counts down to the 50-move rule', () => {
  expect(movesLeft('8/8/8/4k3/8/8/8/R3K2R w - - 0 1')).toBe(50);
  expect(movesLeft('8/8/8/4k3/8/8/8/R3K2R w - - 1 2')).toBe(50);
  expect(movesLeft('8/8/8/4k3/8/8/8/R3K2R w - - 98 50')).toBe(1);
});
