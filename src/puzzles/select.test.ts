import { describe, expect, it } from 'vitest';
import sample from './fixtures/sample-puzzles.json';
import { findPuzzle, MIN_CANDIDATES, seededRandom, selectPuzzle, targetRating, WINDOWS } from './select';
import { decodePuzzle, type Puzzle, type PuzzleBandFile } from './types';

const fixture = (sample as PuzzleBandFile).rows.map(decodePuzzle);

const puzzle = (id: string, rating: number, themes: string[] = ['short']): Puzzle => ({
  id,
  fen: '8/8/8/8/8/8/k7/4K3 w - - 0 1',
  moves: ['e1d1', 'a2b2'],
  rating,
  popularity: 90,
  plays: 1000,
  themes,
  openingTags: [],
});

/** `count` puzzles spread evenly over [from, to]. */
const spread = (prefix: string, count: number, from: number, to: number, themes?: string[]) =>
  Array.from({ length: count }, (_, i) =>
    puzzle(`${prefix}${i}`, Math.round(from + ((to - from) * i) / Math.max(1, count - 1)), themes),
  );

describe('targetRating', () => {
  it('adds the difficulty offset and stays inside the data', () => {
    expect(targetRating(1043.6, 'normal')).toBe(1044);
    expect(targetRating(1000, 'easier')).toBe(800);
    expect(targetRating(1000, 'harder')).toBe(1200);
    expect(targetRating(700, 'easier', { min: 600, max: 1799 })).toBe(600);
    expect(targetRating(1700, 'harder', { min: 600, max: 1799 })).toBe(1799);
  });
});

describe('selectPuzzle', () => {
  it('picks within ±100 when there are enough puzzles there', () => {
    const pool = [...spread('near', 20, 950, 1050), ...spread('far', 50, 1300, 1700)];
    for (let seed = 0; seed < 20; seed++) {
      const pick = selectPuzzle(pool, { target: 1000, random: seededRandom(seed) })!;
      expect(pick.window).toBe(100);
      expect(Math.abs(pick.puzzle.rating - 1000)).toBeLessThanOrEqual(100);
      expect(pick.candidates).toBe(20);
    }
  });

  it('widens the window while there are too few candidates, up to ±400', () => {
    const pool = [...spread('a', 3, 980, 1020), ...spread('b', 12, 1150, 1190)];
    expect(selectPuzzle(pool, { target: 1000 })).toMatchObject({ window: 200, candidates: 15 });

    const sparse = [...spread('c', 4, 1350, 1390), ...spread('d', 50, 1600, 1800)];
    const pick = selectPuzzle(sparse, { target: 1000 })!;
    expect(pick.window).toBe(400); // fewer than the minimum, but it's the widest window
    expect(pick.candidates).toBe(4);
    expect(pick.puzzle.id.startsWith('c')).toBe(true);

    expect(selectPuzzle(spread('e', 30, 1500, 1800), { target: 1000 })).toBeNull();
    expect(WINDOWS).toEqual([100, 200, 300, 400]);
    expect(MIN_CANDIDATES).toBeGreaterThan(1);
  });

  it('uses half-open windows: the bottom rating is in, the top one is out', () => {
    const pool = [puzzle('bottom', 900), puzzle('top', 1100)];
    expect(selectPuzzle(pool, { target: 1000, windows: [100] })?.puzzle.id).toBe('bottom');
    expect(selectPuzzle([puzzle('top', 1100)], { target: 1000, windows: [100] })).toBeNull();
    expect(selectPuzzle([puzzle('top', 1100)], { target: 1000, windows: [100, 200] })?.window).toBe(200);
  });

  it('filters by theme', () => {
    const pool = [...spread('fork', 15, 950, 1050, ['fork', 'short']), ...spread('pin', 15, 950, 1050, ['pin'])];
    for (let seed = 0; seed < 10; seed++) {
      const pick = selectPuzzle(pool, { target: 1000, theme: 'pin', random: seededRandom(seed) })!;
      expect(pick.puzzle.themes).toContain('pin');
    }
    expect(selectPuzzle(pool, { target: 1000, theme: 'skewer' })).toBeNull();
  });

  it('skips recently attempted puzzles, and only repeats the oldest one when nothing else is near', () => {
    const pool = spread('p', 12, 950, 1050);
    const recent = ['p0', 'p1', 'p2', 'p3', 'p4']; // newest first
    for (let seed = 0; seed < 20; seed++) {
      const pick = selectPuzzle(pool, { target: 1000, recent, random: seededRandom(seed), minCandidates: 3 })!;
      expect(recent).not.toContain(pick.puzzle.id);
      expect(pick.repeat).toBe(false);
    }

    const allSeen = pool.map((p) => p.id).reverse(); // p11 newest ... p0 oldest
    const again = selectPuzzle(pool, { target: 1000, recent: allSeen })!;
    expect(again.repeat).toBe(true);
    expect(again.puzzle.id).toBe('p0');

    // An id listed twice (shown just now, and also attempted long ago) counts as recent.
    const twice = selectPuzzle(pool, { target: 1000, recent: ['p0', ...allSeen] })!;
    expect(twice.puzzle.id).toBe('p1');
  });

  it('is deterministic with a seeded RNG', () => {
    const picks = (seed: number) => {
      const random = seededRandom(seed);
      return Array.from({ length: 8 }, () => selectPuzzle(fixture, { target: 1100, random })!.puzzle.id);
    };
    expect(picks(42)).toEqual(picks(42));
    expect(picks(42)).not.toEqual(picks(7));
  });

  it('works on the real fixture', () => {
    const pick = selectPuzzle(fixture, { target: 1000, random: seededRandom(1) })!;
    expect(Math.abs(pick.puzzle.rating - 1000)).toBeLessThanOrEqual(pick.window);
  });
});

describe('findPuzzle', () => {
  it('loads more rating bands only as the window widens', async () => {
    const pool = [...spread('a', 2, 990, 1010), ...spread('b', 20, 1250, 1290)];
    const ranges: [number, number][] = [];
    const load = async (lo: number, hi: number) => {
      ranges.push([lo, hi]);
      return pool.filter((p) => p.rating >= lo && p.rating < hi);
    };
    const pick = await findPuzzle(load, { target: 1000, random: seededRandom(3) });
    expect(ranges).toEqual([
      [900, 1100],
      [800, 1200],
      [700, 1300],
    ]);
    expect(pick).toMatchObject({ window: 300, candidates: 22 });
  });

  it('stops at the first window with enough puzzles', async () => {
    const ranges: number[] = [];
    const pool = spread('n', 30, 960, 1040);
    const pick = await findPuzzle(
      async (lo) => {
        ranges.push(lo);
        return pool;
      },
      { target: 1000 },
    );
    expect(ranges).toEqual([900]);
    expect(pick?.window).toBe(100);
  });
});
