/**
 * The pipeline without the file I/O: feed it CSV data lines (no header), get
 * the bands back. scripts/build-puzzles.ts does the streaming and writing.
 *
 * It reads the input twice. Pass 1 (DuplicateScan) hashes the position of
 * every puzzle that passes the filters and remembers which hashes repeat.
 * Pass 2 (Collector) replays every such puzzle with chess.js. A puzzle whose
 * hash never repeated goes straight into its band's shortlist for its motif;
 * one whose hash repeated waits in a group with the others of its exact
 * position, and only the best valid one of each group goes on. A hash
 * collision only sends a unique puzzle through a group of one, so the result
 * is exact while memory stays bounded by the shortlists.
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
import { CORE_MOTIFS, primaryMotif } from './motif.ts';
import { replayReason, type ReplayReason } from './replay.ts';
import { Shortlist, compareQuality, compareStrings, motifCap, selectBand, type Candidate } from './select.ts';

export const MOTIF_CAP_PERCENT = 20;
export const CORE_FLOOR_PERCENT = 4;

export type RejectReason = MalformedReason | FilterReason | ReplayReason;

export const REJECT_REASONS: readonly RejectReason[] = [
  'fieldCount',
  'badField',
  'rating',
  'ratingDeviation',
  'popularity',
  'plays',
  'moveCount',
  'invalidFen',
  'illegalMove',
  'notCheckmate',
  'mateLength',
];

/**
 * Two puzzles are the same if the player faces the same position: the same
 * placement, side to move, castling rights and en passant square (the clocks
 * are ignored) and the same opponent move.
 */
export function positionKey(fen: string, moves: string): string {
  const fields = fen.split(' ');
  const firstMove = moves.split(' ', 1)[0] ?? '';
  return `${fields.slice(0, 4).join(' ')} ${firstMove}`;
}

/** 32-bit FNV-1a. */
export function hashKey(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function passesFilters(line: string): SourcePuzzle | null {
  const parsed = parseRow(line);
  return parsed.ok && filterReason(parsed.puzzle) === null ? parsed.puzzle : null;
}

/** Pass 1: which position hashes occur more than once among the filtered puzzles. */
export class DuplicateScan {
  private readonly seen = new Set<number>();
  readonly repeated = new Set<number>();

  add(line: string): void {
    const p = passesFilters(line);
    if (!p) return;
    const h = hashKey(positionKey(p.fen, p.moves));
    if (this.seen.has(h)) this.repeated.add(h);
    else this.seen.add(h);
  }
}

export interface BandResult {
  min: number;
  max: number;
  /** Valid puzzles in the band after removing duplicates: what selection chose from. */
  pool: number;
  /** The selected puzzles, sorted by rating, then id. */
  picked: Candidate[];
}

export interface CollectStats {
  scanned: number;
  rejected: Record<RejectReason, number>;
  /** Valid puzzles dropped because a better one has the same position. */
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

/** Pass 2: validates every puzzle and keeps the ones selection might pick. */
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
    this.stats = { scanned: 0, rejected, duplicates: 0 };
  }

  add(line: string): void {
    this.stats.scanned++;
    const parsed = parseRow(line);
    if (!parsed.ok) return this.reject(parsed.reason);
    const p = parsed.puzzle;
    const filtered = filterReason(p);
    if (filtered) return this.reject(filtered);
    const themes = p.themes.split(' ');
    const invalid = replayReason(p.fen, p.moves.split(' '), themes);
    if (invalid) return this.reject(invalid);

    const c = toCandidate(p, primaryMotif(themes));
    const key = positionKey(p.fen, p.moves);
    if (!this.repeated.has(hashKey(key))) return this.keep(c);
    const group = this.groups.get(key);
    if (!group) this.groups.set(key, { best: c, size: 1 });
    else {
      group.size++;
      if (compareQuality(c, group.best) < 0) group.best = c;
    }
  }

  finish(): CollectResult {
    for (const group of this.groups.values()) {
      this.keep(group.best);
      this.stats.duplicates += group.size - 1;
    }
    this.groups.clear();
    const options = {
      perBand: this.perBand,
      capPercent: MOTIF_CAP_PERCENT,
      floorPercent: CORE_FLOOR_PERCENT,
      coreMotifs: CORE_MOTIFS,
    };
    const bands = BAND_MINS.map((min): BandResult => {
      const byMotif = new Map<string, readonly Candidate[]>();
      for (const [motif, list] of this.shortlists.get(min) ?? []) byMotif.set(motif, list.items);
      return { min, max: min + BAND_WIDTH, pool: this.pool.get(min) ?? 0, picked: selectBand(byMotif, options) };
    });
    return { stats: this.stats, bands };
  }

  private reject(reason: RejectReason): void {
    this.stats.rejected[reason]++;
  }

  private keep(c: Candidate): void {
    const band = bandOf(c.rating);
    this.pool.set(band, (this.pool.get(band) ?? 0) + 1);
    let byMotif = this.shortlists.get(band);
    if (!byMotif) this.shortlists.set(band, (byMotif = new Map()));
    let list = byMotif.get(c.motif);
    if (!list) byMotif.set(c.motif, (list = new Shortlist(motifCap(this.perBand, MOTIF_CAP_PERCENT))));
    list.offer(c);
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
