// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { getAscentProgress, resetAscentCache, STORAGE_KEY as ASCENT_KEY } from '../ascent/store';
import { getRepertoire, resetRepertoireCache, STORAGE_KEY as REPERTOIRE_KEY } from '../openings/repertoire';
import { getPuzzleProgress, resetPuzzleProgressCache, STORAGE_KEY as PUZZLES_KEY } from '../puzzles/store';
import { EMPTY_DRILLS, getDrillProgress, markSeen, markStudied, parseDrills, recordReview, resetDrillCache, STORAGE_KEY } from './store';

const at = (date: number, hour = 12) => new Date(2026, 11, date, hour).getTime();
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as unknown;

beforeEach(() => {
  localStorage.clear();
  resetDrillCache();
});

describe('recordReview', () => {
  it('saves the first result and ignores the rest until the position is due again', () => {
    const first = recordReview('k', false, at(1, 9));
    expect(first).toMatchObject({ right: false, interval: 1 });
    expect(recordReview('k', true, at(1, 10))).toBe(first);
    expect(saved()).toEqual({ cards: { k: first }, openings: {} });
    const second = recordReview('k', true, at(2, 0));
    expect(second).toMatchObject({ right: true, everRight: true, firstAt: at(1, 9) });
    expect(recordReview('k', false, at(3))).toBe(second);
  });

  it('counts a position answered in another tab once', () => {
    recordReview('k', false, at(1));
    const other = localStorage.getItem(STORAGE_KEY)!;
    localStorage.clear();
    resetDrillCache();
    expect(getDrillProgress()).toEqual(EMPTY_DRILLS); // this tab, before the other one saved
    localStorage.setItem(STORAGE_KEY, other);
    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY }));
    expect(recordReview('k', true, at(1))).toMatchObject({ right: false });
  });
});

describe('markSeen and markStudied', () => {
  it('go up and never down', () => {
    markSeen('a');
    markStudied('b');
    markSeen('b');
    markStudied('a');
    markSeen('c');
    expect(getDrillProgress().openings).toEqual({ a: 'studied', b: 'studied', c: 'seen' });
    expect(saved()).toEqual(getDrillProgress());
  });
});

describe('parseDrills', () => {
  it('reads back what was saved', () => {
    recordReview('k', true, at(1));
    markSeen('a');
    expect(parseDrills(localStorage.getItem(STORAGE_KEY))).toEqual(getDrillProgress());
  });

  it('starts empty when nothing usable is there', () => {
    for (const raw of [null, '', '{not json', '[]', '7', '{"cards":[],"openings":3}']) expect(parseDrills(raw)).toEqual(EMPTY_DRILLS);
  });

  it('drops only the parts that are damaged', () => {
    const good = recordReview('good', true, at(1));
    const bad = {
      text: 'x',
      nothing: null,
      noStability: { ...good, stability: 0 },
      noDay: { ...good, at: null },
      sameDay: { ...good, interval: 0 },
      half: { ...good, interval: 1.5 },
      easy: { ...good, difficulty: 0 },
      noResult: { ...good, right: 'yes' },
    };
    const raw = JSON.stringify({ cards: { ...bad, good }, openings: { a: 'seen', b: 'mastered', c: 1 }, extra: true });
    expect(parseDrills(raw)).toEqual({ cards: { good }, openings: { a: 'seen' } });
  });
});

describe('progress saved before drills existed', () => {
  it('is read as it was, and not written to', () => {
    const history = [{ id: 'p', solved: true, at: at(1), puzzleRating: 700, ratingBefore: 700, ratingAfter: 710, themes: ['fork'], ms: 5 }];
    const before = {
      [REPERTOIRE_KEY]: ['caro-kann', 'london-system'],
      [PUZZLES_KEY]: {
        rating: { rating: 912, rd: 80, volatility: 0.06 },
        history,
        solvedByTheme: { fork: 1 },
        prefs: { difficulty: 'normal', theme: null },
      },
      [ASCENT_KEY]: {
        cleared: [8, 7],
        run: { floor: 3, results: [true, false], open: null },
        lastRunEndedAt: at(1),
        notices: [{ kind: 'quest', day: '2026-11-1' }],
        announced: { rank: 'E', questDay: '2026-11-1' },
      },
    };
    for (const [key, value] of Object.entries(before)) localStorage.setItem(key, JSON.stringify(value));
    resetRepertoireCache();
    resetPuzzleProgressCache();
    resetAscentCache();
    recordReview('k', true, at(2));
    expect(getRepertoire()).toEqual(before[REPERTOIRE_KEY]);
    expect(getPuzzleProgress()).toEqual(before[PUZZLES_KEY]);
    expect(getAscentProgress()).toEqual(before[ASCENT_KEY]);
    for (const [key, value] of Object.entries(before)) expect(localStorage.getItem(key)).toBe(JSON.stringify(value));
  });
});
