/** Quality filters and rating bands. */

import type { SourcePuzzle } from './csv.ts';

/** Bands are [BAND_MIN, BAND_MIN + BAND_WIDTH), ... up to BAND_MAX (exclusive). */
export const BAND_MIN = 600;
export const BAND_MAX = 1800;
export const BAND_WIDTH = 100;

/** Recorded in manifest.filters. Ratings are inclusive: 600..1799. */
export const FILTERS = {
  minRating: BAND_MIN,
  maxRating: BAND_MAX - 1,
  maxRatingDeviation: 90,
  minPopularity: 85,
  minPlays: 1000,
} as const;

export type FilterReason = 'rating' | 'ratingDeviation' | 'popularity' | 'plays';

/** The first filter the puzzle fails, or null if it passes them all. */
export function filterReason(p: SourcePuzzle): FilterReason | null {
  if (p.rating < FILTERS.minRating || p.rating > FILTERS.maxRating) return 'rating';
  if (p.ratingDeviation > FILTERS.maxRatingDeviation) return 'ratingDeviation';
  if (p.popularity < FILTERS.minPopularity) return 'popularity';
  if (p.plays < FILTERS.minPlays) return 'plays';
  return null;
}

/** Lower bounds of every band, ascending: 600, 700, ..., 1700. */
export const BAND_MINS: readonly number[] = Array.from(
  { length: (BAND_MAX - BAND_MIN) / BAND_WIDTH },
  (_, i) => BAND_MIN + i * BAND_WIDTH,
);

/** The lower bound of the band that holds `rating`. Assumes the rating passed the filters. */
export function bandOf(rating: number): number {
  return BAND_MIN + Math.floor((rating - BAND_MIN) / BAND_WIDTH) * BAND_WIDTH;
}

/** "r0600.json" for the band that starts at 600. */
export function bandFileName(min: number): string {
  return `r${String(min).padStart(4, '0')}.json`;
}
