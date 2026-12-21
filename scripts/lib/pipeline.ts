/**
 * The pipeline without the file I/O: feed it CSV data lines (no header), get
 * the bands back. scripts/build-puzzles.ts does the streaming and writing.
 *
 * It reads the input twice. Pass 1 (DuplicateScan) hashes the position of
 * every puzzle that passes the filters and remembers which hashes repeat.
 *
 * Pass 2 (Collector) rejects malformed and filtered rows and lines of the
 * wrong shape (rowcheck.ts) outright. Then it keeps, for each band and
 * primary motif, a Shortlist of the best shareCap(perBand, MOTIF_CAP_PERCENT)
 * valid puzzles: selectBand never picks more than that from one motif, and
 * the shared mate cap only lowers it. A puzzle is replayed with chess.js only if its
 * shortlist would take it. One it would not take is worse than that many
 * valid puzzles already there, so it could never be picked and needs no
 * replay. A puzzle whose position hash repeated waits in a group with the
 * others of its exact position instead: it is replayed only if it beats the
 * group's best valid puzzle so far, and each group's best joins its
 * shortlist at the end. A hash collision only sends a unique puzzle through
 * a group of one. The result is the same as replaying every puzzle; the
 * replay counts in the stats cover only the puzzles that were replayed.
 *
 * Memory: one hash per filtered puzzle in pass 1, then the shortlists and
 * one entry per repeated position.
 */

import {
  PUZZLE_DATA_VERSION,
  type PuzzleBand,
  type PuzzleBandFile,
  type PuzzleManifest,
  type PuzzleRow,
} from '../../src/puzzles/types.ts';
import { parseRow, type MalformedReason, type SourcePuzzle } from './csv.ts';
import { BAND_MINS, BAND_WIDTH, FILTERS, bandFileName, bandOf, filterReason, type FilterReason } from './filters.ts';
import { MATERIAL_TACTICS, MATE_MOTIFS, OTHER_CORE_MOTIFS, primaryMotif, shareCap } from './motif.ts';
import { replayReason, type ReplayReason } from './replay.ts';
import { isMateTagged, lineReason, positionKey, type LineReason } from './rowcheck.ts';
import { Shortlist, compareQuality, compareStrings, selectBand, type Candidate, type SelectOptions } from './select.ts';

/** No primary motif above 20% of a band. */
export const MOTIF_CAP_PERCENT = 20;
/** All mate motifs together no higher than 30% of a band. */
export const MATE_CAP_PERCENT = 30;
/** Floors: 6% for each material-winning tactic, 4% for the other core motifs. */
export const TACTIC_FLOOR_PERCENT = 6;
export const CORE_FLOOR_PERCENT = 4;

export function selectOptions(perBand: number): SelectOptions {
  return {
    perBand,
    capPercent: MOTIF_CAP_PERCENT,
    group: { motifs: new Set(MATE_MOTIFS), capPercent: MATE_CAP_PERCENT },
    floors: [
      ...MATERIAL_TACTICS.map((m) => [m, TACTIC_FLOOR_PERCENT] as const),
      ...OTHER_CORE_MOTIFS.map((m) => [m, CORE_FLOOR_PERCENT] as const),
    ],
  };
}

export type RejectReason = MalformedReason | FilterReason | LineReason | ReplayReason;

export const REJECT_REASONS: readonly RejectReason[] = [
  'fieldCount',
  'badField',
  'rating',
  'ratingDeviation',
  'popularity',
  'plays',
  'moveCount',
  'mateLength',
  'invalidFen',
  'illegalMove',
  'notCheckmate',
];

/** 32-bit FNV-1a. */
export function hashKey(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Pass 1: which position hashes occur more than once among the filtered
 * puzzles. It also counts malformed rows, so the build can stop before pass 2.
 */
export class DuplicateScan {
  private readonly seen = new Set<number>();
  private rows = 0;
  readonly repeated = new Set<number>();
  malformed = 0;
  /** 1-based data row (the header not counted) of the first malformed row. */
  firstMalformedRow: number | null = null;

  add(line: string): void {
    this.rows++;
    const parsed = parseRow(line);
    if (!parsed.ok) {
      this.malformed++;
      this.firstMalformedRow ??= this.rows;
      return;
    }
    const p = parsed.puzzle;
    if (filterReason(p) !== null) return;
    const h = hashKey(positionKey(p.fen, p.moves));
    if (this.seen.has(h)) this.repeated.add(h);
    else this.seen.add(h);
  }
}

export interface BandResult {
  min: number;
  max: number;
  /**
   * Puzzles in the band that passed the filters, less duplicates and the ones
   * replay rejected. It includes puzzles that were never replayed, so it can
   * depend on the input order; the picks never do.
   */
  pool: number;
  /** The selected puzzles, sorted by rating, then id. */
  picked: Candidate[];
}

export interface CollectStats {
  scanned: number;
  rejected: Record<RejectReason, number>;
  /** Puzzles replayed with chess.js (the others could not be picked). */
  replayed: number;
  /** Puzzles dropped because a better valid one has the same position. */
  duplicates: number;
}

export interface CollectResult {
  stats: CollectStats;
  bands: BandResult[];
}

function toCandidate(p: SourcePuzzle, motif: string): Candidate {
  const row: PuzzleRow = [p.id, p.fen, p.moves, p.rating, p.popularity, p.plays, p.themes, p.openingTags];
  return { id: p.id, rating: p.rating, popularity: p.popularity, plays: p.plays, motif, row };
}

/** Pass 2: keeps the valid puzzles that selection might pick. */
export class Collector {
  readonly perBand: number;
  readonly stats: CollectStats;
  private readonly repeated: ReadonlySet<number>;
  private readonly shortlists = new Map<number, Map<string, Shortlist>>();
  private readonly pool = new Map<number, number>();
  /** Puzzles whose position hash repeats, by exact position: the best valid one so far. */
  private readonly groups = new Map<string, { best: Candidate; size: number }>();

  constructor(repeated: ReadonlySet<number>, perBand: number) {
    this.repeated = repeated;
    this.perBand = perBand;
    const rejected = Object.fromEntries(REJECT_REASONS.map((r) => [r, 0])) as Record<RejectReason, number>;
    this.stats = { scanned: 0, rejected, replayed: 0, duplicates: 0 };
  }

  add(line: string): void {
    this.stats.scanned++;
    const parsed = parseRow(line);
    if (!parsed.ok) {
      this.stats.rejected[parsed.reason]++;
      return;
    }
    const p = parsed.puzzle;
    const filtered = filterReason(p);
    if (filtered) {
      this.stats.rejected[filtered]++;
      return;
    }
    const themes = p.themes.split(' ');
    const moves = p.moves.split(' ');
    const shape = lineReason(moves, themes);
    if (shape) {
      this.stats.rejected[shape]++;
      return;
    }
    const c = toCandidate(p, primaryMotif(themes));
    const key = positionKey(p.fen, p.moves);

    if (!this.repeated.has(hashKey(key))) {
      const list = this.shortlist(c);
      if (list.wouldKeep(c)) {
        if (!this.replays(p.fen, moves, themes)) return;
        list.offer(c);
      }
      this.countInPool(c);
      return;
    }

    const group = this.groups.get(key);
    if (group && compareQuality(c, group.best) > 0) {
      group.size++; // Worse than a valid puzzle of the same position.
      return;
    }
    if (!this.replays(p.fen, moves, themes)) return;
    if (group) {
      group.size++;
      group.best = c;
    } else {
      this.groups.set(key, { best: c, size: 1 });
    }
  }

  finish(): CollectResult {
    for (const { best, size } of this.groups.values()) {
      this.shortlist(best).offer(best);
      this.countInPool(best);
      this.stats.duplicates += size - 1;
    }
    this.groups.clear();
    const options = selectOptions(this.perBand);
    const bands = BAND_MINS.map((min): BandResult => {
      const byMotif = new Map<string, readonly Candidate[]>();
      for (const [motif, list] of this.shortlists.get(min) ?? []) byMotif.set(motif, list.items);
      return { min, max: min + BAND_WIDTH, pool: this.pool.get(min) ?? 0, picked: selectBand(byMotif, options) };
    });
    return { stats: this.stats, bands };
  }

  /** Replays the puzzle; counts and returns false if it is unusable. */
  private replays(fen: string, moves: readonly string[], themes: readonly string[]): boolean {
    this.stats.replayed++;
    const reason = replayReason(fen, moves, isMateTagged(themes));
    if (reason) this.stats.rejected[reason]++;
    return reason === null;
  }

  private shortlist(c: Candidate): Shortlist {
    const band = bandOf(c.rating);
    let byMotif = this.shortlists.get(band);
    if (!byMotif) this.shortlists.set(band, (byMotif = new Map()));
    let list = byMotif.get(c.motif);
    if (!list) byMotif.set(c.motif, (list = new Shortlist(shareCap(this.perBand, MOTIF_CAP_PERCENT))));
    return list;
  }

  private countInPool(c: Candidate): void {
    const band = bandOf(c.rating);
    this.pool.set(band, (this.pool.get(band) ?? 0) + 1);
  }
}

export interface OutputMeta {
  source: string;
  sourceDate: string;
  generatedAt: string;
  perBand: number;
}

export interface OutputFile {
  name: string;
  content: string;
}

/** The band files and the manifest (last), as minified JSON. */
export function buildOutputs(bands: readonly BandResult[], meta: OutputMeta): { manifest: PuzzleManifest; files: OutputFile[] } {
  const files: OutputFile[] = [];
  const entries: PuzzleBand[] = [];
  const themeCounts = new Map<string, number>();
  for (const band of bands) {
    const file: PuzzleBandFile = {
      version: PUZZLE_DATA_VERSION,
      min: band.min,
      max: band.max,
      rows: band.picked.map((c) => c.row),
    };
    const name = bandFileName(band.min);
    files.push({ name, content: `${JSON.stringify(file)}\n` });
    entries.push({ min: band.min, max: band.max, file: name, count: file.rows.length });
    for (const row of file.rows) {
      for (const t of row[6].split(' ')) themeCounts.set(t, (themeCounts.get(t) ?? 0) + 1);
    }
  }
  const themes = Object.fromEntries([...themeCounts].sort(([a], [b]) => compareStrings(a, b)));
  const manifest: PuzzleManifest = {
    version: PUZZLE_DATA_VERSION,
    source: meta.source,
    sourceDate: meta.sourceDate,
    generatedAt: meta.generatedAt,
    filters: {
      ...FILTERS,
      perBand: meta.perBand,
      motifCapPercent: MOTIF_CAP_PERCENT,
      mateCapPercent: MATE_CAP_PERCENT,
      tacticFloorPercent: TACTIC_FLOOR_PERCENT,
      coreFloorPercent: CORE_FLOOR_PERCENT,
      dedupe: 'position + first move',
      validation: 'chess.js replay; mate tags end in checkmate',
    },
    total: entries.reduce((sum, b) => sum + b.count, 0),
    bands: entries,
    themes,
  };
  files.push({ name: 'index.json', content: `${JSON.stringify(manifest)}\n` });
  return { manifest, files };
}
