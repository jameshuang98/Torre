/**
 * Checks built puzzle data: the manifest, every band file and every puzzle,
 * replaying each puzzle with the same checks as the build. Used by
 * scripts/verify-puzzles.ts (npm run puzzles:verify) on files on disk, and
 * by scripts/build-puzzles.ts on its output before writing it.
 */

import { PUZZLE_DATA_VERSION, type PuzzleBand, type PuzzleManifest } from '../../src/puzzles/types.ts';
import { FEN, ID, OPENING_TAGS, THEMES, UCI_MOVES } from './csv.ts';
import { primaryMotif } from './motif.ts';
import { positionKey } from './pipeline.ts';
import { replayReason } from './replay.ts';
import { compareStrings, motifCap } from './select.ts';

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

type Row = [string, string, string, number, number, number, string, string];

function isRow(x: unknown): x is Row {
  return (
    Array.isArray(x) &&
    x.length === 8 &&
    [0, 1, 2, 6, 7].every((i) => typeof x[i] === 'string') &&
    [3, 4, 5].every((i) => isInt(x[i]))
  );
}

/**
 * Every problem found, in file order; empty if the data is good.
 * `bandFiles` maps each band file on disk (e.g. "r0600.json") to its parsed JSON.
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
  const minPopularity = numberFilter('minPopularity');
  const minPlays = numberFilter('minPlays');
  const capPercent = numberFilter('motifCapPercent');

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

  const ids = new Set<string>();
  const positions = new Map<string, string>();
  const themeCounts = new Map<string, number>();

  for (const band of bands) {
    const file = band.file;
    const data = bandFiles.get(file);
    if (data === undefined) {
      fail(file, 'missing');
      continue;
    }
    if (!isObject(data) || !Array.isArray(data.rows)) {
      fail(file, 'not a band file');
      continue;
    }
    if (data.version !== PUZZLE_DATA_VERSION) fail(file, `version ${String(data.version)}, expected ${PUZZLE_DATA_VERSION}`);
    if (data.min !== band.min || data.max !== band.max) fail(file, `range ${String(data.min)}-${String(data.max)} differs from the manifest`);
    if (data.rows.length !== band.count) fail(file, `${data.rows.length} rows, the manifest says ${band.count}`);

    const motifs = new Map<string, number>();
    let prev: Row | undefined;
    data.rows.forEach((row: unknown, i: number) => {
      if (!isRow(row)) {
        fail(file, `row ${i} is not a puzzle row`);
        return;
      }
      const [id, fen, moves, rating, popularity, plays, themes, openingTags] = row;
      const bad = (message: string) => fail(file, message, id);
      if (!ID.test(id)) bad('bad id');
      if (ids.has(id)) bad('id appears more than once');
      ids.add(id);
      if (!FEN.test(fen)) bad('bad FEN');
      if (!UCI_MOVES.test(moves)) bad('moves are not space-separated UCI');
      if (!THEMES.test(themes)) bad('bad or empty themes');
      if (!OPENING_TAGS.test(openingTags)) bad('bad opening tags');
      if (rating < band.min || rating >= band.max) bad(`rating ${rating} is outside ${band.min}-${band.max - 1}`);
      if (!(popularity >= minPopularity && popularity <= 100)) bad(`popularity ${popularity} is outside ${minPopularity}..100`);
      if (!(plays >= minPlays)) bad(`${plays} plays, below ${minPlays}`);
      if (prev && (prev[3] > rating || (prev[3] === rating && compareStrings(prev[0], id) >= 0))) {
        bad(`not sorted by rating, then id (after ${prev[0]})`);
      }
      prev = row;

      const key = positionKey(fen, moves);
      const twin = positions.get(key);
      if (twin) bad(`same position and first move as ${twin}`);
      positions.set(key, id);

      const tags = themes.split(' ');
      for (const t of tags) themeCounts.set(t, (themeCounts.get(t) ?? 0) + 1);
      const motif = primaryMotif(tags);
      motifs.set(motif, (motifs.get(motif) ?? 0) + 1);

      if (UCI_MOVES.test(moves)) {
        const reason = replayReason(fen, moves.split(' '), tags);
        if (reason) bad(`replay failed: ${reason}`);
      }
    });

    const cap = motifCap(data.rows.length, capPercent);
    for (const [motif, n] of [...motifs].sort(([a], [b]) => compareStrings(a, b))) {
      if (n > cap) fail(file, `${n} puzzles have primary motif ${motif}, over the cap of ${cap}`);
    }
  }

  const expected = [...themeCounts].sort(([a], [b]) => compareStrings(a, b));
  const actual = Object.entries(manifest.themes).sort(([a], [b]) => compareStrings(a, b));
  if (JSON.stringify(actual) !== JSON.stringify(expected)) fail('index.json', 'themes do not match the theme counts of the rows');

  return problems;
}
