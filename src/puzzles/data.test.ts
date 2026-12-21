import { describe, expect, it } from 'vitest';
import { primaryMotif } from '../../scripts/lib/motif';
import { replayReason } from '../../scripts/lib/replay';
import { decodePuzzle, PUZZLE_DATA_VERSION, type PuzzleBandFile, type PuzzleManifest } from './types';

/*
 * Checks the committed output of scripts/build-puzzles.ts. Every row gets the
 * cheap structural checks; only a fixed sample is replayed with chess.js
 * (with the build's own check, scripts/lib/replay.ts), to keep npm test fast.
 * `npm run puzzles:verify` replays every puzzle.
 */

const DIR = '../../public/puzzles/';
const files = import.meta.glob<PuzzleBandFile | PuzzleManifest>('../../public/puzzles/*.json', {
  eager: true,
  import: 'default',
});
const manifest = files[`${DIR}index.json`] as PuzzleManifest;
const bands = manifest.bands.map((band) => ({ band, file: files[`${DIR}${band.file}`] as PuzzleBandFile | undefined }));
const allRows = bands.flatMap(({ file }) => file?.rows ?? []);

const filter = (key: string): number => {
  const v = manifest.filters[key];
  if (typeof v !== 'number') throw new Error(`manifest.filters.${key} is missing`);
  return v;
};

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
/** Replayed with chess.js: every REPLAY_EVERY-th row of a band, plus its first and last. */
const REPLAY_EVERY = 10;

describe('puzzle manifest', () => {
  it('is the current version, with contiguous bands sorted by rating', () => {
    expect(manifest.version).toBe(PUZZLE_DATA_VERSION);
    expect(manifest.bands.length).toBeGreaterThan(0);
    manifest.bands.forEach((band, i) => {
      expect(band.min, band.file).toBeLessThan(band.max);
      if (i > 0) expect(band.min, band.file).toBe(manifest.bands[i - 1]!.max);
    });
  });

  it('lists exactly the band files that exist', () => {
    const onDisk = Object.keys(files)
      .map((path) => path.slice(DIR.length))
      .filter((name) => name !== 'index.json')
      .sort();
    expect([...manifest.bands.map((b) => b.file)].sort()).toEqual(onDisk);
  });

  it('has counts, a total and theme counts that add up', () => {
    for (const { band, file } of bands) expect(file?.rows.length, band.file).toBe(band.count);
    expect(manifest.total).toBe(manifest.bands.reduce((sum, b) => sum + b.count, 0));
    const themes: Record<string, number> = {};
    for (const row of allRows) for (const t of decodePuzzle(row).themes) themes[t] = (themes[t] ?? 0) + 1;
    expect(manifest.themes).toEqual(themes);
  });

  it('never repeats a puzzle id', () => {
    const ids = allRows.map((row) => row[0]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe.each(bands)('band $band.file', ({ band, file }) => {
  const rows = file?.rows ?? [];

  it('matches its manifest entry, and every row is well formed', () => {
    expect(file).toMatchObject({ version: PUZZLE_DATA_VERSION, min: band.min, max: band.max });
    const minPopularity = filter('minPopularity');
    const minPlays = filter('minPlays');
    const problems: string[] = [];
    rows.forEach((row, i) => {
      const fail = (what: string) => problems.push(`${String(row[0])}: ${what}`);
      const fields: unknown[] = row;
      if (fields.length !== 8) return fail('not an 8-field row');
      if (![0, 1, 2, 6, 7].every((f) => typeof fields[f] === 'string')) return fail('a text field is not a string');
      if (![3, 4, 5].every((f) => Number.isInteger(fields[f]))) return fail('rating, popularity or plays is not an integer');
      const p = decodePuzzle(row);
      if (p.fen.split(' ').length !== 6) fail('FEN without 6 fields');
      if (p.moves.length < 2 || p.moves.length % 2 !== 0) fail(`${p.moves.length} moves`);
      if (!p.moves.every((m) => UCI.test(m))) fail('moves are not UCI');
      if (!(p.rating >= band.min && p.rating < band.max)) fail(`rating ${p.rating} outside the band`);
      if (!(p.popularity >= minPopularity && p.popularity <= 100)) fail(`popularity ${p.popularity}`);
      if (!(p.plays >= minPlays)) fail(`${p.plays} plays`);
      if (p.themes.length === 0) fail('no themes');
      const prev = rows[i - 1];
      if (prev && !(prev[3] < p.rating || (prev[3] === p.rating && prev[0] < p.id))) fail('not sorted by rating, then id');
    });
    expect(problems).toEqual([]);
  });

  it('keeps every primary motif under the cap', () => {
    const cap = Math.max(1, Math.floor((rows.length * filter('motifCapPercent')) / 100));
    const counts = new Map<string, number>();
    for (const row of rows) {
      const motif = primaryMotif(decodePuzzle(row).themes);
      counts.set(motif, (counts.get(motif) ?? 0) + 1);
    }
    const over = [...counts].filter(([, n]) => n > cap);
    expect(over, `cap ${cap}`).toEqual([]);
  });

  it('replays a sample: legal moves, and mate puzzles end in mate', () => {
    const sample = rows.filter((_, i) => i % REPLAY_EVERY === 0 || i === rows.length - 1).map(decodePuzzle);
    const problems: string[] = [];
    for (const p of sample) {
      const reason = replayReason(p.fen, p.moves, p.themes);
      if (reason) problems.push(`${p.id}: ${reason}`);
    }
    expect(sample.length).toBeGreaterThan(0);
    expect(problems).toEqual([]);
  });
});
