import { describe, expect, it } from 'vitest';
import { formatRatingChange, glicko2, INITIAL_RATING, PUZZLE_RD, ratePuzzle } from './rating';
import { nextRank, rankFor } from './ranks';

describe('glicko2', () => {
  it('matches the worked example in Glickman’s Glicko-2 paper', () => {
    const after = glicko2({ rating: 1500, rd: 200, volatility: 0.06 }, [
      { opponentRating: 1400, opponentRd: 30, score: 1 },
      { opponentRating: 1550, opponentRd: 100, score: 0 },
      { opponentRating: 1700, opponentRd: 300, score: 0 },
    ]);
    expect(after.rating).toBeCloseTo(1464.06, 1);
    expect(after.rd).toBeCloseTo(151.52, 1);
    expect(after.volatility).toBeCloseTo(0.05999, 4); // 0.0599960; the paper truncates it
  });

  it('with no games, only the deviation grows', () => {
    const after = glicko2({ rating: 1500, rd: 200, volatility: 0.06 }, []);
    expect(after.rating).toBe(1500);
    expect(after.rd).toBeCloseTo(Math.sqrt(200 ** 2 + (0.06 * 173.7178) ** 2), 6);
    expect(glicko2(INITIAL_RATING, []).rd).toBe(350); // capped
  });
});

describe('ratePuzzle', () => {
  it('starts at 1000 ± 350, and a solve raises the rating while a fail lowers it', () => {
    expect(INITIAL_RATING).toEqual({ rating: 1000, rd: 350, volatility: 0.06 });
    expect(PUZZLE_RD).toBe(75);
    const win = ratePuzzle(INITIAL_RATING, 1000, true);
    const loss = ratePuzzle(INITIAL_RATING, 1000, false);
    expect(win.rating).toBeGreaterThan(1000);
    expect(loss.rating).toBeLessThan(1000);
    expect(win.rating - 1000).toBeCloseTo(1000 - loss.rating, 6); // symmetric at an even match
    expect(win.rd).toBeLessThan(350);
  });

  it('a harder puzzle is worth more, and the changes shrink as the rating settles', () => {
    const easy = ratePuzzle(INITIAL_RATING, 800, true).rating;
    const hard = ratePuzzle(INITIAL_RATING, 1200, true).rating;
    expect(hard).toBeGreaterThan(easy);

    let state = INITIAL_RATING;
    for (let i = 0; i < 30; i++) state = ratePuzzle(state, state.rating, i % 2 === 0);
    const change = Math.abs(ratePuzzle(state, state.rating, true).rating - state.rating);
    expect(state.rd).toBeLessThan(100);
    expect(change).toBeLessThan(25);
  });
});

describe('formatRatingChange', () => {
  it('signs the rounded change', () => {
    expect(formatRatingChange(1000, 1012.4)).toBe('+12');
    expect(formatRatingChange(1000.4, 992)).toBe('−8');
    expect(formatRatingChange(1000.2, 1000.4)).toBe('±0');
  });
});

describe('rankFor', () => {
  it('uses the E–S boundaries', () => {
    const cases: [number, string][] = [
      [-50, 'E'],
      [0, 'E'],
      [799, 'E'],
      [800, 'D'],
      [999, 'D'],
      [1000, 'C'],
      [1199, 'C'],
      [1200, 'B'],
      [1399, 'B'],
      [1400, 'A'],
      [1599, 'A'],
      [1600, 'S'],
      [2900, 'S'],
    ];
    for (const [rating, rank] of cases) expect(rankFor(rating), String(rating)).toBe(rank);
  });

  it('rounds first, so the rank matches the rating on screen', () => {
    expect(rankFor(799.49)).toBe('E');
    expect(rankFor(799.5)).toBe('D');
    expect(rankFor(1599.6)).toBe('S');
    expect(rankFor(Number.NaN)).toBe('E');
  });

  it('says how far the next rank is', () => {
    expect(nextRank(950)).toEqual({ rank: 'C', at: 1000 });
    expect(nextRank(1000)).toEqual({ rank: 'B', at: 1200 });
    expect(nextRank(100)).toEqual({ rank: 'D', at: 800 });
    expect(nextRank(1600)).toBeNull();
  });
});
