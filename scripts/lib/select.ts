/**
 * Picks the puzzles of one rating band. See the header of
 * scripts/build-puzzles.ts for the scheme.
 */

import type { PuzzleRow } from '../../src/puzzles/types.ts';
import { shareCap } from './motif.ts';

export interface Candidate {
  id: string;
  rating: number;
  popularity: number;
  plays: number;
  motif: string;
  row: PuzzleRow;
}

/** Motifs that share one cap, such as every mate motif. */
export interface MotifGroup {
  motifs: ReadonlySet<string>;
  /** Together they may not exceed this share of the band (percent, see shareCap). */
  capPercent: number;
}

export interface SelectOptions {
  /** Most puzzles a band may hold. */
  perBand: number;
  /** No primary motif may exceed this share of the band (percent, see shareCap). */
  capPercent: number;
  /** A shared cap on top of the per-motif one. */
  group?: MotifGroup;
  /**
   * Floors, applied first, in this order: each motif gets its best puzzles up
   * to this share of the band (percent, rounded down), within the caps.
   */
  floors: readonly (readonly [motif: string, percent: number])[];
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
 * The largest band size S <= perBand that the caps allow. Each motif can give
 * min(available, cap(S)) puzzles, and the group's motifs together at most
 * groupCap(S); those must add up to S. `available` maps each motif to its
 * candidate count.
 */
export function targetSize(
  available: ReadonlyMap<string, number>,
  perBand: number,
  capPercent: number,
  group?: MotifGroup,
): number {
  const candidates = [...available.values()].reduce((sum, n) => sum + n, 0);
  for (let size = Math.min(perBand, candidates); size > 0; size--) {
    const cap = shareCap(size, capPercent);
    let total = 0;
    let grouped = 0;
    for (const [motif, n] of available) {
      if (group?.motifs.has(motif)) grouped += Math.min(n, cap);
      else total += Math.min(n, cap);
    }
    if (group) total += Math.min(grouped, shareCap(size, group.capPercent));
    else total += grouped;
    if (total >= size) return size;
  }
  return 0;
}

/**
 * Selects one band from its candidates, grouped by primary motif. Only each
 * motif's best shareCap(perBand, capPercent) candidates can ever be picked, so
 * callers may pass just those (see Shortlist). Returns the picks sorted by
 * rating, then id.
 */
export function selectBand(byMotif: ReadonlyMap<string, readonly Candidate[]>, options: SelectOptions): Candidate[] {
  const lists = new Map<string, Candidate[]>();
  for (const [motif, list] of byMotif) lists.set(motif, [...list].sort(compareQuality));

  const available = new Map([...lists].map(([motif, list]) => [motif, list.length]));
  const { group } = options;
  const size = targetSize(available, options.perBand, options.capPercent, group);
  const cap = shareCap(size, options.capPercent);
  const groupCap = group ? shareCap(size, group.capPercent) : Infinity;

  const picked = new Set<Candidate>();
  const perMotif = new Map<string, number>();
  let grouped = 0;
  const take = (c: Candidate): void => {
    if (picked.size >= size || picked.has(c)) return;
    const n = perMotif.get(c.motif) ?? 0;
    if (n >= cap) return;
    const inGroup = group?.motifs.has(c.motif) ?? false;
    if (inGroup && grouped >= groupCap) return;
    picked.add(c);
    perMotif.set(c.motif, n + 1);
    if (inGroup) grouped++;
  };

  // 1. Floors: each listed motif's best puzzles.
  for (const [motif, percent] of options.floors) {
    for (const c of (lists.get(motif) ?? []).slice(0, Math.min(cap, percentOf(size, percent)))) take(c);
  }

  // 2. Fill by quality, skipping motifs at their cap and the group at its cap.
  // This reaches `size`: targetSize made sure the caps leave enough puzzles.
  for (const c of [...lists.values()].flat().sort(compareQuality)) {
    if (picked.size >= size) break;
    take(c);
  }

  return [...picked].sort(compareOutput);
}
