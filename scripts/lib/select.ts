/**
 * Picks the puzzles of one rating band. See the header of
 * scripts/build-puzzles.ts for the scheme.
 */

import type { PuzzleRow } from '../../src/puzzles/types.ts';

export interface Candidate {
  id: string;
  rating: number;
  popularity: number;
  plays: number;
  motif: string;
  row: PuzzleRow;
}

export interface SelectOptions {
  /** Most puzzles a band may hold. */
  perBand: number;
  /** No primary motif may exceed this share of the band (percent, rounded down, at least 1 puzzle). */
  capPercent: number;
  /** Each core motif gets its best puzzles up to this share of the band first (percent, rounded down). */
  floorPercent: number;
  coreMotifs: readonly string[];
}

/** Code-unit order, so the result never depends on the locale. */
export function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Best first: higher popularity, then more plays, then the lower id. A total order, since ids are unique. */
export function compareQuality(a: Candidate, b: Candidate): number {
  return b.popularity - a.popularity || b.plays - a.plays || compareStrings(a.id, b.id);
}

/** The order rows are written in: rating, then id. */
export function compareOutput(a: Candidate, b: Candidate): number {
  return a.rating - b.rating || compareStrings(a.id, b.id);
}

export function percentOf(n: number, percent: number): number {
  return Math.floor((n * percent) / 100);
}

export function motifCap(size: number, capPercent: number): number {
  return Math.max(1, percentOf(size, capPercent));
}

/**
 * The best `limit` candidates offered so far, best first. Which candidates it
 * keeps does not depend on the order they were offered in.
 */
export class Shortlist {
  readonly limit: number;
  readonly items: Candidate[] = [];

  constructor(limit: number) {
    this.limit = limit;
  }

  /** Whether offer(c) would keep c, given what the list holds now. */
  wouldKeep(c: Candidate): boolean {
    const last = this.items[this.items.length - 1];
    return this.items.length < this.limit || (last !== undefined && compareQuality(c, last) < 0);
  }

  offer(c: Candidate): void {
    if (!this.wouldKeep(c)) return;
    const items = this.items;
    let lo = 0;
    let hi = items.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (compareQuality(items[mid]!, c) < 0) lo = mid + 1;
      else hi = mid;
    }
    items.splice(lo, 0, c);
    if (items.length > this.limit) items.pop();
  }
}

/**
 * The largest band size S <= perBand that the motif cap allows: the sum over
 * motifs of min(available, cap(S)) must reach S. `available` holds the
 * candidate count of each motif.
 */
export function targetSize(available: readonly number[], perBand: number, capPercent: number): number {
  const candidates = available.reduce((sum, n) => sum + n, 0);
  for (let size = Math.min(perBand, candidates); size > 0; size--) {
    const cap = motifCap(size, capPercent);
    let total = 0;
    for (const n of available) total += Math.min(n, cap);
    if (total >= size) return size;
  }
  return 0;
}

/**
 * Selects one band from its candidates, grouped by primary motif. Only each
 * motif's best motifCap(perBand) candidates can ever be picked, so callers may
 * pass just those (see Shortlist). Returns the picks sorted by rating, then id.
 */
export function selectBand(byMotif: ReadonlyMap<string, readonly Candidate[]>, options: SelectOptions): Candidate[] {
  const lists = new Map<string, Candidate[]>();
  for (const [motif, list] of byMotif) lists.set(motif, [...list].sort(compareQuality));

  const size = targetSize([...lists.values()].map((l) => l.length), options.perBand, options.capPercent);
  const cap = motifCap(size, options.capPercent);
  const floor = Math.min(cap, percentOf(size, options.floorPercent));

  const picked = new Set<Candidate>();
  const perMotif = new Map<string, number>();
  const take = (c: Candidate): void => {
    if (picked.size >= size || picked.has(c)) return;
    const n = perMotif.get(c.motif) ?? 0;
    if (n >= cap) return;
    picked.add(c);
    perMotif.set(c.motif, n + 1);
  };

  // 1. Floors: each core motif's best puzzles.
  for (const motif of options.coreMotifs) {
    for (const c of (lists.get(motif) ?? []).slice(0, floor)) take(c);
  }

  // 2. Fill by quality, skipping motifs that reached the cap. This reaches
  // `size`: targetSize made sure the motifs hold enough puzzles under the cap.
  for (const c of [...lists.values()].flat().sort(compareQuality)) {
    if (picked.size >= size) break;
    take(c);
  }

  return [...picked].sort(compareOutput);
}
