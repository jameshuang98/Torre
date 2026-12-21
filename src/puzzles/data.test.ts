import { describe, expect, it } from 'vitest';
// Only scripts/lib modules without relative imports can be used here. This
// file is type-checked under tsconfig.app.json, which refuses the ".ts"
// extension that Node needs on the scripts' relative imports, so a module
// that imports a sibling cannot be loaded from src/.
import { capProblems, primaryMotif } from '../../scripts/lib/motif';
import { replayReason } from '../../scripts/lib/replay';
import { checkRows, isMateTagged, type RowBand } from '../../scripts/lib/rowcheck';
import { decodePuzzle, PUZZLE_DATA_VERSION, type PuzzleBandFile, type PuzzleManifest } from './types';

/*
 * Checks the committed output of scripts/build-puzzles.ts. Every row gets the
 * structural checks (the same code as npm run puzzles:verify, in
 * scripts/lib/rowcheck.ts) and the motif caps; chess.js replays only a fixed
 * sample, to keep npm test fast. `npm run puzzles:verify` replays every puzzle.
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

/** Replayed with chess.js: every REPLAY_EVERY-th row of a band, plus its last. */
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
    for (const { band, file } of bands) {
      expect(file, band.file).toMatchObject({ version: PUZZLE_DATA_VERSION, min: band.min, max: band.max });
      expect(file?.rows.length, band.file).toBe(band.count);
    }
    expect(manifest.total).toBe(manifest.bands.reduce((sum, b) => sum + b.count, 0));
    const themes: Record<string, number> = {};
    for (const row of allRows) for (const t of decodePuzzle(row).themes) themes[t] = (themes[t] ?? 0) + 1;
    expect(manifest.themes).toEqual(themes);
  });

  it('passes the structural checks on every row of every band', () => {
    // One call for all bands: ids and positions must be unique across them.
    const rowBands: RowBand[] = bands.map(({ band, file }) => ({ ...band, rows: file?.rows ?? [] }));
    const problems = checkRows(rowBands, { minPopularity: filter('minPopularity'), minPlays: filter('minPlays') });
    expect(problems.slice(0, 20)).toEqual([]);
  });
});

describe.each(bands)('band $band.file', ({ file }) => {
  const rows = file?.rows ?? [];

  it('keeps every primary motif, and the mates together, under their caps', () => {
    const counts = new Map<string, number>();
    for (const row of rows) {
      const motif = primaryMotif(decodePuzzle(row).themes);
      counts.set(motif, (counts.get(motif) ?? 0) + 1);
    }
    expect(capProblems(counts, filter('motifCapPercent'), filter('mateCapPercent'))).toEqual([]);
  });

  it('replays a sample: legal moves, and mate puzzles end in mate', () => {
    const sample = rows.filter((_, i) => i % REPLAY_EVERY === 0 || i === rows.length - 1).map(decodePuzzle);
    const problems: string[] = [];
    for (const p of sample) {
      const reason = replayReason(p.fen, p.moves, isMateTagged(p.themes));
      if (reason) problems.push(`${p.id}: ${reason}`);
    }
    expect(sample.length).toBeGreaterThan(0);
    expect(problems).toEqual([]);
  });
});
