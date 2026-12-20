import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { decodePuzzle, PUZZLE_DATA_VERSION, type PuzzleBandFile, type PuzzleManifest, type PuzzleRow } from './types';

// The committed output of scripts/build-puzzles.ts (npm run puzzles:build).
const DIR = '../../public/puzzles/';
const files = import.meta.glob<PuzzleBandFile | PuzzleManifest>('../../public/puzzles/*.json', {
  eager: true,
  import: 'default',
});
const manifest = files[`${DIR}index.json`] as PuzzleManifest;
const bandFiles = manifest.bands.map((b) => files[`${DIR}${b.file}`] as PuzzleBandFile | undefined);
const allRows = bandFiles.flatMap((f) => f?.rows ?? []);

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

function isRow(row: unknown): row is PuzzleRow {
  return (
    Array.isArray(row) &&
    row.length === 8 &&
    [0, 1, 2, 6, 7].every((i) => typeof row[i] === 'string') &&
    [3, 4, 5].every((i) => Number.isInteger(row[i]))
  );
}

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
    manifest.bands.forEach((band, i) => {
      const file = bandFiles[i];
      expect(file, band.file).toBeDefined();
      expect(file?.rows.length, band.file).toBe(band.count);
    });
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

// One test per band keeps each replay well under the test timeout.
describe.each(manifest.bands.map((band, i) => ({ band, file: bandFiles[i] })))('band $band.file', ({ band, file }) => {
  const rows = file?.rows ?? [];

  it('matches its manifest entry, with rows in range and sorted by rating, then id', () => {
    expect(file).toMatchObject({ version: PUZZLE_DATA_VERSION, min: band.min, max: band.max });
    for (const row of rows) {
      expect(isRow(row), JSON.stringify(row)).toBe(true);
      const p = decodePuzzle(row);
      expect(p.rating, p.id).toBeGreaterThanOrEqual(band.min);
      expect(p.rating, p.id).toBeLessThan(band.max);
    }
    for (let i = 1; i < rows.length; i++) {
      const [a, b] = [rows[i - 1]!, rows[i]!];
      expect(a[3] < b[3] || (a[3] === b[3] && a[0] < b[0]), `${a[0]} before ${b[0]}`).toBe(true);
    }
  });

  it('has legal moves, an even number of them, and mate puzzles that end in mate', () => {
    for (const p of rows.map(decodePuzzle)) {
      expect(p.moves.length >= 2 && p.moves.length % 2 === 0, p.id).toBe(true);
      const chess = new Chess(p.fen);
      for (const uci of p.moves) {
        expect(uci, p.id).toMatch(UCI);
        // move() throws on an illegal move; the promotion letter must match too.
        expect(chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).promotion, p.id).toBe(uci[4]);
      }
      if (p.themes.some((t) => /^mateIn\d+$/.test(t))) expect(chess.isCheckmate(), p.id).toBe(true);
    }
  });
});
