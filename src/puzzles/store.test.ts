// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { INITIAL_RATING, ratePuzzle } from './rating';
import { currentStreak, lastResults, recentIds, solvedToday } from './stats';
import {
  EMPTY_PROGRESS,
  getPuzzleProgress,
  HISTORY_CAP,
  recordAttempt,
  resetPuzzleProgressCache,
  setPuzzlePrefs,
  STORAGE_KEY,
  usePuzzleProgress,
  type Attempt,
} from './store';

const attempt = (id: string, solved: boolean, at = 1_000_000): Attempt => ({
  id,
  solved,
  at,
  puzzleRating: 1000,
  ratingBefore: 1000,
  ratingAfter: solved ? 1010 : 990,
  themes: ['fork'],
  ms: 5000,
});

const stored = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!) as { history: Attempt[]; rating: unknown };

describe('puzzle store', () => {
  beforeEach(() => {
    localStorage.clear();
    resetPuzzleProgressCache();
  });

  it('starts at 1000 ± 350 with no history', () => {
    expect(getPuzzleProgress()).toEqual(EMPTY_PROGRESS);
    expect(getPuzzleProgress().rating).toEqual(INITIAL_RATING);
  });

  it('rates and saves an attempt', () => {
    const saved = recordAttempt({ id: 'abc', solved: true, puzzleRating: 1100, themes: ['fork', 'short'], ms: 1234.4, at: 5 });
    const expected = ratePuzzle(INITIAL_RATING, 1100, true);
    expect(saved).toEqual({
      id: 'abc',
      solved: true,
      at: 5,
      puzzleRating: 1100,
      ratingBefore: 1000,
      ratingAfter: expected.rating, // unrounded: the UI rounds it, the same way everywhere
      themes: ['fork', 'short'],
      ms: 1234,
    });
    expect(getPuzzleProgress().rating).toEqual(expected);
    expect(stored().history).toEqual([saved]);

    resetPuzzleProgressCache(); // as if the page reloaded
    expect(getPuzzleProgress().rating).toEqual(expected);
    expect(getPuzzleProgress().history).toHaveLength(1);
  });

  it('survives corrupted storage, keeping whatever is still valid', () => {
    localStorage.setItem(STORAGE_KEY, '{not json');
    expect(getPuzzleProgress()).toEqual(EMPTY_PROGRESS);

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        rating: { rating: 'high', rd: 50, volatility: 0.06 },
        history: [attempt('ok', true), { id: 7 }, null, 'x', { ...attempt('bad', true), at: 'yesterday' }],
        prefs: { difficulty: 'impossible', theme: 42 },
      }),
    );
    resetPuzzleProgressCache();
    const progress = getPuzzleProgress();
    expect(progress.rating).toEqual(INITIAL_RATING);
    expect(progress.history.map((a) => a.id)).toEqual(['ok']);
    expect(progress.prefs).toEqual({ difficulty: 'normal', theme: null });

    for (const junk of ['null', '[]', '42', '"text"']) {
      localStorage.setItem(STORAGE_KEY, junk);
      resetPuzzleProgressCache();
      expect(getPuzzleProgress()).toEqual(EMPTY_PROGRESS);
    }
  });

  it(`keeps only the last ${HISTORY_CAP} attempts`, () => {
    const full = Array.from({ length: HISTORY_CAP }, (_, i) => attempt(`p${i}`, i % 2 === 0, i));
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ rating: INITIAL_RATING, history: full }));
    resetPuzzleProgressCache();
    recordAttempt({ id: 'newest', solved: true, puzzleRating: 1000, themes: [], ms: 1 });
    const { history } = getPuzzleProgress();
    expect(history).toHaveLength(HISTORY_CAP);
    expect(history[0]!.id).toBe('p1');
    expect(history[HISTORY_CAP - 1]!.id).toBe('newest');
    expect(stored().history).toHaveLength(HISTORY_CAP);

    // An over-long history from elsewhere is trimmed on read.
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ history: [...full, attempt('extra', true)] }));
    resetPuzzleProgressCache();
    expect(getPuzzleProgress().history).toHaveLength(HISTORY_CAP);
  });

  it('never forgets a solve, even when the history does', () => {
    const forks = Array.from({ length: HISTORY_CAP }, (_, i) => attempt(`p${i}`, i < 3, i)); // the 3 oldest are solved forks
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ rating: INITIAL_RATING, history: forks })); // saved before the counts existed
    resetPuzzleProgressCache();
    expect(getPuzzleProgress().solvedByTheme).toEqual({ fork: 3 });
    for (let i = 0; i < 5; i++) recordAttempt({ id: `n${i}`, solved: i < 2, puzzleRating: 1000, themes: ['pin'], ms: 1 });
    resetPuzzleProgressCache();
    expect(getPuzzleProgress().history.some((a) => a.solved && a.themes.includes('fork'))).toBe(false);
    expect(getPuzzleProgress().solvedByTheme).toEqual({ fork: 3, pin: 2 });
  });

  it('doesn’t keep an out-of-date copy while no page is open', () => {
    const page = renderHook(() => usePuzzleProgress());
    expect(page.result.current.history).toHaveLength(0);
    page.unmount(); // you go to another page

    const otherTab = { rating: { rating: 1100, rd: 90, volatility: 0.06 }, history: [attempt('a', true), attempt('b', true)] };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(otherTab));
    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY }));

    const back = renderHook(() => usePuzzleProgress());
    expect(back.result.current.rating.rating).toBe(1100);
    recordAttempt({ id: 'c', solved: true, puzzleRating: 1100, themes: [], ms: 1 });
    expect(stored().history.map((a) => a.id)).toEqual(['a', 'b', 'c']); // nothing from the other tab is lost
  });

  it('saves the trainer settings', () => {
    setPuzzlePrefs({ difficulty: 'harder' });
    setPuzzlePrefs({ theme: 'fork' });
    resetPuzzleProgressCache();
    expect(getPuzzleProgress().prefs).toEqual({ difficulty: 'harder', theme: 'fork' });
  });

  it('updates the hook, and picks up changes made in another tab', () => {
    const { result } = renderHook(() => usePuzzleProgress());
    act(() => void recordAttempt({ id: 'here', solved: false, puzzleRating: 900, themes: [], ms: 1 }));
    expect(result.current.history.map((a) => a.id)).toEqual(['here']);

    const otherTab = { rating: { rating: 1234, rd: 80, volatility: 0.06 }, history: [attempt('there', true)] };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(otherTab));
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY })));
    expect(result.current.rating.rating).toBe(1234);
    expect(result.current.history.map((a) => a.id)).toEqual(['there']);

    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: 'torre:something-else' })));
    expect(result.current.rating.rating).toBe(1234);

    localStorage.clear(); // cleared in another tab: key === null
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: null })));
    expect(result.current).toEqual(EMPTY_PROGRESS);
  });
});

describe('puzzle stats', () => {
  const day = new Date(2026, 11, 20, 15, 0).getTime();
  const yesterday = new Date(2026, 11, 19, 23, 59).getTime();
  const history = [
    attempt('a', true, yesterday),
    attempt('b', false, day - 3 * 3600_000),
    attempt('c', true, day - 2 * 3600_000),
    attempt('a', true, day - 3600_000),
    attempt('d', true, day),
  ];

  it('counts the current streak and today’s solves', () => {
    expect(currentStreak(history)).toBe(3);
    expect(currentStreak([])).toBe(0);
    expect(currentStreak([...history, attempt('e', false)])).toBe(0);
    expect(solvedToday(history, day)).toBe(3);
    expect(solvedToday(history, yesterday)).toBe(1);
  });

  it('lists recent ids newest first, without repeats, and the last results', () => {
    expect(recentIds(history)).toEqual(['d', 'a', 'c', 'b']);
    expect(recentIds(history, 2)).toEqual(['d', 'a']);
    expect(lastResults(history, 2).map((a) => a.id)).toEqual(['a', 'd']);
  });
});
