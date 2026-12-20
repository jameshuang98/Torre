// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { Chess } from 'chess.js';
import sample from './fixtures/sample-puzzles.json';
import { preparePuzzle, type PuzzleLine } from './line';
import { decodePuzzle, type Puzzle, type PuzzleBandFile } from './types';
import { FIRST_MOVE_DELAY_MS, REPLY_DELAY_MS, usePuzzleSession, type PuzzleResult } from './usePuzzleSession';

const fixture = (sample as PuzzleBandFile).rows.map(decodePuzzle);
const byId = (id: string): Puzzle => fixture.find((p) => p.id === id)!;
const lineOf = (puzzle: Puzzle): PuzzleLine => preparePuzzle(puzzle)!;

// 078kF: after 1. Kb2, Black (you) skewers with 1...Rxa2+ 2. Kb1 Rxd2.
const SKEWER = lineOf(byId('078kF'));
// 004LZ: you are Black, and the second solution move is a promotion, 2...c1=Q.
const PROMOTION = lineOf(byId('004LZ'));
// A mate in 1 with two mating moves: after 1...a5, both Rb8# and Re8# mate. The stored answer is Re8#.
const TWO_MATES = lineOf({
  id: 'twoMates',
  fen: '6k1/5ppp/p7/8/8/8/8/1R2R1K1 b - - 0 1',
  moves: ['a6a5', 'e1e8'],
  rating: 900,
  popularity: 90,
  plays: 100,
  themes: ['backRankMate', 'mate', 'mateIn1', 'oneMove'],
  openingTags: [],
});

function start(line: PuzzleLine) {
  const onResult = vi.fn<(r: PuzzleResult) => void>();
  const hook = renderHook(() => usePuzzleSession(line, { onResult }));
  return { ...hook, onResult };
}

/** Lets the opponent's pending move play. */
const opponentMoves = (ms = REPLY_DELAY_MS) => act(() => vi.advanceTimersByTime(ms));

describe('usePuzzleSession', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('plays the opponent’s first move by itself after about 500 ms', () => {
    const { result } = start(SKEWER);
    expect(result.current.you).toBe('b');
    expect(result.current.cursor).toBe(0);
    expect(result.current.fen).toBe(SKEWER.puzzle.fen);
    expect(result.current.yourTurn).toBe(false);
    opponentMoves(FIRST_MOVE_DELAY_MS - 1);
    expect(result.current.cursor).toBe(0);
    opponentMoves(1);
    expect(result.current.cursor).toBe(1);
    expect(result.current.yourTurn).toBe(true);
    expect(result.current.lastPly?.san).toBe('Kb2');
  });

  it('a correct sequence: each correct move gets a reply, and the last one solves it, rated once', () => {
    const { result, onResult } = start(SKEWER);
    opponentMoves(FIRST_MOVE_DELAY_MS);
    act(() => vi.advanceTimersByTime(3000)); // you think for 3 s

    let kept = false;
    act(() => {
      kept = result.current.playMove({ from: 'a8', to: 'a2' });
    });
    expect(kept).toBe(true);
    expect(result.current.feedback).toEqual({ kind: 'correct' });
    expect(result.current.cursor).toBe(2);
    expect(result.current.yourTurn).toBe(false);
    opponentMoves();
    expect(result.current.cursor).toBe(3);
    expect(result.current.yourTurn).toBe(true);
    expect(result.current.feedback).toBeNull();

    act(() => void result.current.playMove({ from: 'a2', to: 'd2' }));
    expect(result.current.ended).toBe(true);
    expect(result.current.outcome).toEqual({ solved: true });
    expect(result.current.feedback).toEqual({ kind: 'solved', alternative: false });
    expect(result.current.progress).toEqual({ found: 2, total: 2 });
    expect(onResult).toHaveBeenCalledTimes(1);
    // The time runs from your first turn: 3 s of thought plus the opponent's reply.
    expect(onResult).toHaveBeenCalledWith({ solved: true, reason: 'solved', ms: 3000 + REPLY_DELAY_MS });

    opponentMoves(5000); // nothing more happens
    expect(result.current.cursor).toBe(4);
  });

  it('one wrong move fails the puzzle and stays on the board; illegal moves and moves out of turn are ignored', () => {
    const { result, onResult } = start(SKEWER);
    expect(result.current.playMove({ from: 'a8', to: 'a2' })).toBe(false); // not your turn yet
    opponentMoves(FIRST_MOVE_DELAY_MS);
    act(() => void result.current.playMove({ from: 'a8', to: 'h1' })); // illegal
    expect(result.current.ended).toBe(false);

    let kept = false;
    act(() => {
      kept = result.current.playMove({ from: 'a8', to: 'e8' });
    });
    expect(kept).toBe(true);
    expect(result.current.ended).toBe(true);
    expect(result.current.outcome).toEqual({ solved: false, reason: 'wrong' });
    expect(result.current.feedback).toEqual({ kind: 'wrong', square: 'e8', san: 'Re8' });
    expect(result.current.fen).toBe(result.current.wrong!.fenAfter);
    expect(result.current.yourTurn).toBe(false);
    expect(onResult).toHaveBeenCalledTimes(1);
    expect(onResult.mock.calls[0]![0]).toMatchObject({ solved: false, reason: 'wrong' });
  });

  it('accepts a checkmate that isn’t the stored solution move', () => {
    const { result, onResult } = start(TWO_MATES);
    opponentMoves(FIRST_MOVE_DELAY_MS);
    act(() => void result.current.playMove({ from: 'b1', to: 'b8' }));
    expect(result.current.ended).toBe(true);
    expect(result.current.outcome).toEqual({ solved: true });
    expect(result.current.feedback).toEqual({ kind: 'solved', alternative: true });
    expect(result.current.lastPly?.san).toBe('Rb8#');
    expect(new Chess(result.current.fen).isCheckmate()).toBe(true);
    expect(onResult).toHaveBeenCalledWith(expect.objectContaining({ solved: true }));
  });

  it('the stored mate works too, and a non-mating rook move fails', () => {
    const solved = start(TWO_MATES);
    opponentMoves(FIRST_MOVE_DELAY_MS);
    act(() => void solved.result.current.playMove({ from: 'e1', to: 'e8' }));
    expect(solved.result.current.feedback).toEqual({ kind: 'solved', alternative: false });
    solved.unmount();

    const failed = start(TWO_MATES);
    opponentMoves(FIRST_MOVE_DELAY_MS);
    act(() => void failed.result.current.playMove({ from: 'e1', to: 'e7' }));
    expect(failed.result.current.outcome).toEqual({ solved: false, reason: 'wrong' });
  });

  it('a hint highlights the piece to move and counts as a fail, once', () => {
    const { result, onResult } = start(SKEWER);
    opponentMoves(FIRST_MOVE_DELAY_MS);
    act(() => result.current.showHint());
    expect(result.current.hintSquare).toBe('a8');
    expect(result.current.outcome).toEqual({ solved: false, reason: 'hint' });
    expect(onResult).toHaveBeenCalledTimes(1);
    expect(onResult.mock.calls[0]![0]).toMatchObject({ solved: false, reason: 'hint' });

    // You can still finish it; it stays rated as a miss.
    act(() => void result.current.playMove({ from: 'a8', to: 'a2' }));
    expect(result.current.hintSquare).toBeNull();
    opponentMoves();
    act(() => result.current.showHint());
    act(() => void result.current.playMove({ from: 'a2', to: 'd2' }));
    expect(result.current.ended).toBe(true);
    expect(result.current.outcome).toEqual({ solved: false, reason: 'hint' });
    expect(onResult).toHaveBeenCalledTimes(1);
  });

  it('retry replays the puzzle for practice: wrong moves snap back, and nothing is rated again', () => {
    const { result, onResult } = start(SKEWER);
    act(() => result.current.retry()); // not before the puzzle is settled
    expect(result.current.mode).toBe('rated');
    opponentMoves(FIRST_MOVE_DELAY_MS);
    act(() => void result.current.playMove({ from: 'a8', to: 'e8' }));
    expect(onResult).toHaveBeenCalledTimes(1);

    act(() => result.current.retry());
    expect(result.current.mode).toBe('practice');
    expect(result.current.cursor).toBe(0);
    expect(result.current.ended).toBe(false);
    expect(result.current.wrong).toBeNull();
    opponentMoves(FIRST_MOVE_DELAY_MS);
    expect(result.current.yourTurn).toBe(true);

    let kept = true;
    act(() => {
      kept = result.current.playMove({ from: 'a8', to: 'e8' });
    });
    expect(kept).toBe(false);
    expect(result.current.ended).toBe(false);
    expect(result.current.feedback).toEqual({ kind: 'wrong', square: 'e8', san: 'Re8' });
    act(() => result.current.showHint()); // free in practice

    act(() => void result.current.playMove({ from: 'a8', to: 'a2' }));
    opponentMoves();
    act(() => void result.current.playMove({ from: 'a2', to: 'd2' }));
    expect(result.current.ended).toBe(true);
    expect(result.current.feedback?.kind).toBe('solved');
    expect(result.current.outcome).toEqual({ solved: false, reason: 'wrong' }); // the rated result stands
    expect(onResult).toHaveBeenCalledTimes(1);
  });

  it('a reply still pending when you retry never moves the new run', () => {
    const { result } = start(SKEWER);
    opponentMoves(FIRST_MOVE_DELAY_MS);
    act(() => result.current.showHint()); // settles the rating, so retry is allowed
    act(() => void result.current.playMove({ from: 'a8', to: 'a2' })); // the reply is now pending
    act(() => result.current.showHint()); // not your turn: ignored
    act(() => result.current.retry());
    expect(result.current.cursor).toBe(0);
    opponentMoves(REPLY_DELAY_MS); // when the old reply was due
    expect(result.current.cursor).toBe(0);
    opponentMoves(FIRST_MOVE_DELAY_MS - REPLY_DELAY_MS);
    expect(result.current.cursor).toBe(1);
  });

  it('view solution steps through the line from where you went wrong', () => {
    const { result } = start(SKEWER);
    opponentMoves(FIRST_MOVE_DELAY_MS);
    act(() => void result.current.playMove({ from: 'a8', to: 'a2' }));
    opponentMoves();
    act(() => void result.current.playMove({ from: 'a2', to: 'a1' })); // wrong on the second move
    act(() => result.current.viewSolution());
    expect(result.current.mode).toBe('solution');
    expect(result.current.cursor).toBe(3);
    expect(result.current.solutionNext?.san).toBe('Rxd2');
    expect(result.current.yourTurn).toBe(false);
    act(() => result.current.goTo(4));
    expect(result.current.solutionNext).toBeUndefined();
    act(() => result.current.goTo(99));
    expect(result.current.cursor).toBe(4);
    act(() => result.current.goTo(0));
    expect(result.current.fen).toBe(SKEWER.puzzle.fen);
    opponentMoves(5000); // no auto-play in solution mode
    expect(result.current.cursor).toBe(0);
  });

  it('a promotion move must pick the right piece', () => {
    const solve = start(PROMOTION);
    opponentMoves(FIRST_MOVE_DELAY_MS);
    act(() => void solve.result.current.playMove({ from: 'c3', to: 'c2' }));
    opponentMoves();
    act(() => void solve.result.current.playMove({ from: 'c2', to: 'c1', promotion: 'q' }));
    expect(solve.result.current.feedback).toEqual({ kind: 'correct' });
    expect(solve.result.current.lastPly?.san).toBe('c1=Q');
    opponentMoves();
    act(() => void solve.result.current.playMove({ from: 'd2', to: 'e2' }));
    expect(solve.result.current.outcome).toEqual({ solved: true });
    solve.unmount();

    const under = start(PROMOTION);
    opponentMoves(FIRST_MOVE_DELAY_MS);
    act(() => void under.result.current.playMove({ from: 'c3', to: 'c2' }));
    opponentMoves();
    act(() => void under.result.current.playMove({ from: 'c2', to: 'c1', promotion: 'n' }));
    expect(under.result.current.outcome).toEqual({ solved: false, reason: 'wrong' });
    expect(under.result.current.feedback).toMatchObject({ kind: 'wrong', san: 'c1=N+' });
  });

  it('says when the puzzle is under way', () => {
    const { result } = start(SKEWER);
    opponentMoves(FIRST_MOVE_DELAY_MS);
    expect(result.current.touched).toBe(false);
    act(() => void result.current.playMove({ from: 'a8', to: 'a2' }));
    expect(result.current.touched).toBe(true);
  });
});

describe('preparePuzzle', () => {
  it('replays every fixture puzzle, with the player moving second', () => {
    for (const puzzle of fixture) {
      const line = preparePuzzle(puzzle);
      expect(line, puzzle.id).not.toBeNull();
      expect(line!.plies.length).toBe(puzzle.moves.length);
      expect(line!.plies.filter((p) => p.byPlayer).every((p) => p.color === line!.you)).toBe(true);
    }
  });

  it('rejects puzzles that can’t be played', () => {
    const base = byId('078kF');
    expect(preparePuzzle({ ...base, moves: ['a1b2', 'a8a2', 'b2b1'] })).toBeNull(); // ends on the opponent
    expect(preparePuzzle({ ...base, moves: ['a1b2', 'a8b7'] })).toBeNull(); // illegal
    expect(preparePuzzle({ ...base, moves: ['a1b2', 'xx'] })).toBeNull(); // not UCI
    expect(preparePuzzle({ ...base, fen: 'not a fen' })).toBeNull();
  });
});
