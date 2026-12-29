// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { parseLine } from '../chess/pgn';
import { OPPONENT_DELAY_MS, useLineSession } from './useLineSession';

// You play White: 1. e4 e5 2. Nf3 Nc6 3. Bc4 (3 of your moves).
const WHITE_LINE = parseLine({
  headers: {},
  movetext: '{ Intro naming 3. Bc4. } 1. e4 { Center. } e5 { Black too. } 2. Nf3 Nc6 3. Bc4 { The bishop. } *',
});

// You play Black, and the line ends on White's move: 1. d4 d5 2. c4.
const BLACK_LINE = parseLine({ headers: {}, movetext: '1. d4 d5 { Hold the center. } 2. c4 *' });

describe('useLineSession: practice', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const start = (line = WHITE_LINE, you: 'w' | 'b' = 'w') => {
    const hook = renderHook(() => useLineSession(line, you));
    act(() => hook.result.current.startPractice());
    return hook;
  };

  it('waits for your move, then plays the opponent’s reply after a delay', () => {
    const { result } = start();
    expect(result.current.yourTurn).toBe(true);
    act(() => void result.current.playMove({ from: 'e2', to: 'e4' }));
    expect(result.current.cursor).toBe(1);
    expect(result.current.feedback?.kind).toBe('correct');
    act(() => vi.advanceTimersByTime(OPPONENT_DELAY_MS - 1));
    expect(result.current.cursor).toBe(1);
    act(() => vi.advanceTimersByTime(1));
    expect(result.current.cursor).toBe(2);
    expect(result.current.yourTurn).toBe(true);
  });

  it('a wrong move does not advance and costs the first-try point; an illegal move is ignored', () => {
    const { result } = start();
    let accepted = true;
    act(() => {
      accepted = result.current.playMove({ from: 'd2', to: 'd4' });
    });
    expect(accepted).toBe(false);
    expect(result.current.cursor).toBe(0);
    expect(result.current.feedback).toEqual({ kind: 'wrong', ply: 1, square: 'd4' });

    act(() => void result.current.playMove({ from: 'e2', to: 'e5' })); // illegal
    expect(result.current.feedback?.kind).toBe('wrong'); // unchanged, no extra penalty

    act(() => void result.current.playMove({ from: 'e2', to: 'e4' }));
    act(() => vi.advanceTimersByTime(OPPONENT_DELAY_MS));
    act(() => void result.current.playMove({ from: 'g1', to: 'f3' }));
    act(() => vi.advanceTimersByTime(OPPONENT_DELAY_MS));
    act(() => void result.current.playMove({ from: 'f1', to: 'c4' }));
    expect(result.current.finished).toBe(true);
    expect(result.current.score).toEqual({ firstTry: 2, total: 3 });
  });

  it('keeps the hint after a wrong attempt, and counts a hint as a miss', () => {
    const { result } = start();
    act(() => result.current.showHint());
    expect(result.current.hint).toBe(true);
    act(() => void result.current.playMove({ from: 'd2', to: 'd4' }));
    expect(result.current.hint).toBe(true);
    act(() => void result.current.playMove({ from: 'e2', to: 'e4' }));
    expect(result.current.hint).toBe(false);
    expect(result.current.score.firstTry).toBe(2);
  });

  it('show move plays it for you and counts as a miss', () => {
    const { result } = start();
    act(() => result.current.showMove());
    expect(result.current.cursor).toBe(1);
    expect(result.current.feedback?.kind).toBe('shown');
    expect(result.current.score.firstTry).toBe(2);
  });

  it('hides notes until you play their move, including the intro', () => {
    const { result } = start();
    expect(result.current.note).toBeUndefined(); // the intro would give away 3. Bc4
    act(() => void result.current.playMove({ from: 'e2', to: 'e4' }));
    expect(result.current.note?.text).toBe('Center.');
    act(() => vi.advanceTimersByTime(OPPONENT_DELAY_MS));
    expect(result.current.note).toBeUndefined(); // the opponent's note waits too
  });

  it('as Black, the opponent moves first, and a line ending on their move finishes', () => {
    const { result } = start(BLACK_LINE, 'b');
    expect(result.current.yourTurn).toBe(false);
    act(() => vi.advanceTimersByTime(OPPONENT_DELAY_MS));
    expect(result.current.yourTurn).toBe(true);
    act(() => void result.current.playMove({ from: 'd7', to: 'd5' }));
    act(() => vi.advanceTimersByTime(OPPONENT_DELAY_MS));
    expect(result.current.finished).toBe(true);
    expect(result.current.score).toEqual({ firstTry: 1, total: 1 });
    expect(result.current.note?.text).toBeUndefined(); // 2. c4 has no note; fine
  });

  it('stopping practice cancels the pending opponent move', () => {
    const { result } = start(BLACK_LINE, 'b');
    act(() => result.current.stopPractice());
    act(() => vi.advanceTimersByTime(OPPONENT_DELAY_MS * 3));
    expect(result.current.cursor).toBe(0);
    expect(result.current.mode).toBe('study');
  });

  it('ignores navigation while practicing', () => {
    const { result } = start();
    act(() => result.current.goTo(3));
    expect(result.current.cursor).toBe(0);
  });
});

describe('useLineSession: more than one right move', () => {
  // Your move after 1. e4 c6, as an opening review asks it.
  const moveAfter = (san: string) => {
    const { moves } = parseLine({ headers: {}, movetext: `1. e4 c6 2. ${san} { About ${san}. } *` });
    return { ...moves[2]!, ply: 2 };
  };
  const { moves } = parseLine({ headers: {}, movetext: '1. e4 c6 *' });
  const [d4, c4, nc3] = [moveAfter('d4'), moveAfter('c4'), moveAfter('Nc3')];
  const line = { headers: {}, startFen: moves[1]!.fenBefore, moves: [{ ...moves[1]!, ply: 1 }, d4], skippedVariations: 0 };

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const start = () => {
    const hook = renderHook(() => useLineSession(line, 'w', { mode: 'practice', alternatives: [c4, nc3] }));
    act(() => vi.advanceTimersByTime(OPPONENT_DELAY_MS));
    return hook.result;
  };

  it('starts in practice, and takes any of them', () => {
    const result = start();
    let accepted = false;
    act(() => void (accepted = result.current.playMove({ from: 'c2', to: 'c4' })));
    expect(accepted).toBe(true);
    expect(result.current).toMatchObject({ finished: true, fen: c4.fenAfter, last: { san: 'c4' }, note: { text: 'About c4.' } });
    expect(result.current.score).toEqual({ firstTry: 1, total: 1 });
  });

  it('still turns down a move that’s none of them', () => {
    const result = start();
    let accepted = true;
    act(() => void (accepted = result.current.playMove({ from: 'g1', to: 'f3' })));
    expect(accepted).toBe(false);
    expect(result.current).toMatchObject({ finished: false, feedback: { kind: 'wrong', square: 'f3' } });
  });

  it('shows the others once it’s over, and yours again', () => {
    const result = start();
    act(() => result.current.showInstead(nc3)); // not while it's still a question
    expect(result.current).toMatchObject({ finished: false, next: { san: 'd4' } });
    act(() => void result.current.playMove({ from: 'c2', to: 'c4' }));
    act(() => result.current.showInstead(nc3));
    expect(result.current).toMatchObject({ finished: true, fen: nc3.fenAfter, note: { text: 'About Nc3.' } });
    act(() => result.current.showInstead(c4));
    expect(result.current.fen).toBe(c4.fenAfter);
  });
});

describe('useLineSession: study', () => {
  it('steps freely and shows every note', () => {
    const { result } = renderHook(() => useLineSession(WHITE_LINE, 'w'));
    expect(result.current.note?.text).toBe('Intro naming 3. Bc4.');
    act(() => result.current.goTo(2));
    expect(result.current.note?.text).toBe('Black too.');
    act(() => result.current.goTo(99));
    expect(result.current.cursor).toBe(5);
  });
});
