import { describe, expect, it } from 'vitest';
import type { SourcePuzzle } from './csv.ts';
import { BAND_MINS, bandFileName, bandOf, filterReason } from './filters.ts';

const base: SourcePuzzle = {
  id: 'abcde',
  fen: '8/8/8/8/8/8/k7/4K3 w - - 0 1',
  moves: 'e1d1 a2b2',
  rating: 1000,
  ratingDeviation: 80,
  popularity: 90,
  plays: 5000,
  themes: 'endgame short',
  openingTags: '',
};

describe('filterReason', () => {
  it('passes a puzzle inside every limit, including the edges', () => {
    expect(filterReason(base)).toBeNull();
    expect(filterReason({ ...base, rating: 600 })).toBeNull();
    expect(filterReason({ ...base, rating: 1799 })).toBeNull();
    expect(filterReason({ ...base, ratingDeviation: 90 })).toBeNull();
    expect(filterReason({ ...base, popularity: 85 })).toBeNull();
    expect(filterReason({ ...base, plays: 1000 })).toBeNull();
  });

  it('names the first filter that fails', () => {
    expect(filterReason({ ...base, rating: 599 })).toBe('rating');
    expect(filterReason({ ...base, rating: 1800 })).toBe('rating');
    expect(filterReason({ ...base, ratingDeviation: 91 })).toBe('ratingDeviation');
    expect(filterReason({ ...base, popularity: 84 })).toBe('popularity');
    expect(filterReason({ ...base, plays: 999 })).toBe('plays');
    expect(filterReason({ ...base, rating: 2000, plays: 10 })).toBe('rating');
  });
});

describe('bands', () => {
  it('has 12 bands of 100 points from 600 to 1799', () => {
    expect(BAND_MINS).toEqual([600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700]);
    expect(bandOf(600)).toBe(600);
    expect(bandOf(699)).toBe(600);
    expect(bandOf(700)).toBe(700);
    expect(bandOf(1799)).toBe(1700);
  });

  it('names band files with four digits', () => {
    expect(bandFileName(600)).toBe('r0600.json');
    expect(bandFileName(1700)).toBe('r1700.json');
  });
});
