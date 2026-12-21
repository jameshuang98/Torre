/**
 * Checks built puzzle data in full: the manifest, every band file, and every
 * puzzle. Each row gets the structural checks (rowcheck.ts, the same ones npm
 * test runs on every row) and a chess.js replay (npm test replays only a
 * sample). Used by scripts/verify-puzzles.ts (npm run puzzles:verify) on the
 * files on disk, and by scripts/build-puzzles.ts on its output before writing.
 */

import { PUZZLE_DATA_VERSION, type PuzzleBand, type PuzzleManifest } from '../../src/puzzles/types.ts';
import { capProblems, primaryMotif } from './motif.ts';
import { replayReason } from './replay.ts';
import { UCI_MOVES, checkRows, isMateTagged, isPuzzleRow, type RowBand } from './rowcheck.ts';
import { compareStrings } from './select.ts';

export interface Problem {
  file: string;
  /** The puzzle at fault, if the problem is about one. */
  id?: string;
  message: string;
}

export function formatProblem(p: Problem): string {
  return `${p.file}${p.id ? ` ${p.id}` : ''}: ${p.message}`;
}

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isInt = (x: unknown): x is number => Number.isInteger(x);

function isBand(x: unknown): x is PuzzleBand {
  return isObject(x) && isInt(x.min) && isInt(x.max) && typeof x.file === 'string' && isInt(x.count);
}

/**
 * Every problem found, manifest first, then the rows in file order; empty if
 * the data is good. `bandFiles` maps each band file on disk (e.g.
 * "r0600.json") to its parsed JSON.
 */
export function verifyPuzzleData(manifestJson: unknown, bandFiles: ReadonlyMap<string, unknown>): Problem[] {
  const problems: Problem[] = [];
  const fail = (file: string, message: string, id?: string) => problems.push({ file, id, message });

  const m = manifestJson;
  if (!isObject(m) || !Array.isArray(m.bands) || !m.bands.every(isBand) || !isObject(m.filters) || !isObject(m.themes)) {
    fail('index.json', 'not a puzzle manifest');
    return problems;
  }
  const manifest = m as unknown as PuzzleManifest;
  if (manifest.version !== PUZZLE_DATA_VERSION) fail('index.json', `version ${String(manifest.version)}, expected ${PUZZLE_DATA_VERSION}`);
  const numberFilter = (key: string): number => {
    const v = manifest.filters[key];
    if (typeof v !== 'number') fail('index.json', `filters.${key} is missing`);
    return typeof v === 'number' ? v : NaN;
  };
  const limits = { minPopularity: numberFilter('minPopularity'), minPlays: numberFilter('minPlays') };
  const motifCapPercent = numberFilter('motifCapPercent');
  const mateCapPercent = numberFilter('mateCapPercent');

  // The manifest and the files.
  const bands = manifest.bands;
  if (bands.length === 0) fail('index.json', 'no bands');
  bands.forEach((b, i) => {
    if (b.min >= b.max) fail('index.json', `band ${b.file} has min ${b.min} >= max ${b.max}`);
    const prev = bands[i - 1];
    if (prev && b.min !== prev.max) fail('index.json', `band ${b.file} starts at ${b.min}, after a band ending at ${prev.max}`);
  });
  const listed = new Set(bands.map((b) => b.file));
  if (listed.size !== bands.length) fail('index.json', 'a band file is listed twice');
  for (const name of [...bandFiles.keys()].sort(compareStrings)) {
    if (!listed.has(name)) fail(name, 'not listed in the manifest');
  }
  const total = bands.reduce((sum, b) => sum + b.count, 0);
  if (manifest.total !== total) fail('index.json', `total ${manifest.total}, but the bands hold ${total}`);

  const rowBands: RowBand[] = [];
  for (const band of bands) {
    const data = bandFiles.get(band.file);
    if (data === undefined) fail(band.file, 'missing');
    else if (!isObject(data) || !Array.isArray(data.rows)) fail(band.file, 'not a band file');
    else {
      if (data.version !== PUZZLE_DATA_VERSION) fail(band.file, `version ${String(data.version)}, expected ${PUZZLE_DATA_VERSION}`);
      if (data.min !== band.min || data.max !== band.max) fail(band.file, `range ${String(data.min)}-${String(data.max)} differs from the manifest`);
      if (data.rows.length !== band.count) fail(band.file, `${data.rows.length} rows, the manifest says ${band.count}`);
      rowBands.push({ file: band.file, min: band.min, max: band.max, rows: data.rows as unknown[] });
    }
  }

  // Theme totals and motif caps.
  const themeCounts = new Map<string, number>();
  for (const band of rowBands) {
    const motifs = new Map<string, number>();
    for (const row of band.rows.filter(isPuzzleRow)) {
      const tags = row[6].split(' ');
      for (const t of tags) themeCounts.set(t, (themeCounts.get(t) ?? 0) + 1);
      const motif = primaryMotif(tags);
      motifs.set(motif, (motifs.get(motif) ?? 0) + 1);
    }
    for (const message of capProblems(motifs, motifCapPercent, mateCapPercent)) fail(band.file, message);
  }
  const expected = [...themeCounts].sort(([a], [b]) => compareStrings(a, b));
  const actual = Object.entries(manifest.themes).sort(([a], [b]) => compareStrings(a, b));
  if (JSON.stringify(actual) !== JSON.stringify(expected)) fail('index.json', 'themes do not match the theme counts of the rows');

  // Every row: the structural checks, then the replay.
  problems.push(...checkRows(rowBands, limits));
  for (const band of rowBands) {
    for (const row of band.rows) {
      if (!isPuzzleRow(row) || !UCI_MOVES.test(row[2])) continue; // Already reported.
      const reason = replayReason(row[1], row[2].split(' '), isMateTagged(row[6].split(' ')));
      if (reason) fail(band.file, `replay failed: ${reason}`, row[0]);
    }
  }
  return problems;
}
