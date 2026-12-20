// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { parseLine } from '../../chess/pgn';
import { normalizeSearch } from './LibraryPage';
import { resetRepertoireCache, useRepertoire } from './repertoire';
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

describe('useRepertoire', () => {
  const KEY = 'torre:repertoire:v1';
  beforeEach(() => {
    localStorage.clear();
    resetRepertoireCache();
  });

  it('toggles openings and saves them', () => {
    const { result } = renderHook(() => useRepertoire());
    act(() => result.current.toggle('italian-game'));
    expect(result.current.has('italian-game')).toBe(true);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(['italian-game']);
    act(() => result.current.toggle('italian-game'));
    expect(result.current.slugs).toEqual([]);
  });

  it('survives corrupted storage', () => {
    localStorage.setItem(KEY, '{not json');
    const { result } = renderHook(() => useRepertoire());
    expect(result.current.slugs).toEqual([]);
    localStorage.setItem(KEY, JSON.stringify(['a', 3, null, 'b']));
    resetRepertoireCache();
    const second = renderHook(() => useRepertoire());
    expect(second.result.current.slugs).toEqual(['a', 'b']);
  });

  it('picks up changes made in another tab', () => {
    const { result } = renderHook(() => useRepertoire());
    localStorage.setItem(KEY, JSON.stringify(['london-system']));
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: KEY })));
    expect(result.current.slugs).toEqual(['london-system']);
  });
});

describe('normalizeSearch', () => {
  it('matches common ways of typing opening names and moves', () => {
    const target = normalizeSearch('Queen’s Gambit Declined');
    for (const q of ["queen's gambit", 'queens gambit', 'Queen’s']) expect(target).toContain(normalizeSearch(q));
    expect(normalizeSearch('Caro-Kann')).toContain(normalizeSearch('caro kann'));
    expect(normalizeSearch('1. e4 e5')).toContain(normalizeSearch('1.e4'));
  });
});
