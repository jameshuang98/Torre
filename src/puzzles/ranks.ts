import { displayRating } from './rating';

/**
 * Hunter ranks from E to S, by puzzle rating. Ascent uses the same ranks.
 * Ratings are rounded first, so the rank always matches the rating on screen.
 */

export type Rank = 'E' | 'D' | 'C' | 'B' | 'A' | 'S';

/** Each rank and the lowest (rounded) rating that earns it, from lowest to highest. */
export const RANKS: readonly { rank: Rank; min: number }[] = [
  { rank: 'E', min: -Infinity },
  { rank: 'D', min: 800 },
  { rank: 'C', min: 1000 },
  { rank: 'B', min: 1200 },
  { rank: 'A', min: 1400 },
  { rank: 'S', min: 1600 },
];

/** E < 800, D 800–999, C 1000–1199, B 1200–1399, A 1400–1599, S ≥ 1600. */
export function rankFor(rating: number): Rank {
  const r = displayRating(rating);
  let rank: Rank = 'E';
  for (const step of RANKS) if (r >= step.min) rank = step.rank;
  return rank;
}

/** The next rank up and the rating that reaches it, or null at S. */
export function nextRank(rating: number): { rank: Rank; at: number } | null {
  const r = displayRating(rating);
  const next = RANKS.find((step) => step.min > r);
  return next ? { rank: next.rank, at: next.min } : null;
}

export function isRank(value: unknown): value is Rank {
  return RANKS.some((step) => step.rank === value);
}

/** Any rank is higher than none (null). */
export function isHigherRank(rank: Rank, than: Rank | null): boolean {
  const order = (r: Rank | null) => RANKS.findIndex((step) => step.rank === r);
  return order(rank) > order(than);
}
