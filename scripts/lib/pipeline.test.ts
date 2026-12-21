import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { PuzzleBandFile, PuzzleManifest, PuzzleRow } from '../../src/puzzles/types.ts';
import { MATERIAL_TACTICS, MATE_MOTIFS, OTHER_CORE_MOTIFS, shareCap } from './motif.ts';
import {
  Collector,
  DuplicateScan,
  MATE_CAP_PERCENT,
  MOTIF_CAP_PERCENT,
  buildOutputs,
  hashKey,
  selectOptions,
  type CollectResult,
} from './pipeline.ts';
import { selectBand, type Candidate } from './select.ts';

const fixture = JSON.parse(
  readFileSync(new URL('../../src/puzzles/fixtures/sample-puzzles.json', import.meta.url), 'utf8'),
) as PuzzleBandFile;

/** A CSV line for a row, as the Lichess file would have it. */
function line(row: PuzzleRow, ratingDeviation = 75): string {
  const [id, fen, moves, rating, popularity, plays, themes, openingTags] = row;
  return [id, fen, moves, rating, ratingDeviation, popularity, plays, themes, `https://lichess.org/${id}#1`, openingTags, ''].join(',');
}

function run(lines: readonly string[], perBand: number): CollectResult {
  const scan = new DuplicateScan();
  for (const l of lines) scan.add(l);
  const collector = new Collector(scan.repeated, perBand);
  for (const l of lines) collector.add(l);
  return collector.finish();
}

/** A fixed-seed shuffle (mulberry32), so the tests are repeatable. */
function shuffled<T>(items: readonly T[], seed: number): T[] {
  const out = [...items];
  let s = seed;
  const random = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const META = { source: 'test.csv.zst', sourceDate: '2026-12-01', generatedAt: '2026-12-20T00:00:00.000Z', perBand: 2500 };

// Real puzzle KPAlR, a mate in 1 rated 657.
const MATE: PuzzleRow = ['KPAlR', '6k1/pQp4p/6p1/2p1br1q/2P5/2Nr3P/PP4P1/3R1R1K w - - 0 24', 'd1d3 f5f1', 657, 100, 2813, 'mate mateIn1 middlegame oneMove', ''];

describe('hashKey', () => {
  it('is FNV-1a', () => {
    expect(hashKey('')).toBe(0x811c9dc5);
    expect(hashKey('a')).toBe(0xe40c292c);
  });
});

describe('DuplicateScan', () => {
  it('counts malformed rows and remembers the first', () => {
    const scan = new DuplicateScan();
    for (const l of [line(MATE), 'not,a,row', line(MATE).replace(',657,', ',x,'), line(MATE)]) scan.add(l);
    expect(scan.malformed).toBe(2);
    expect(scan.firstMalformedRow).toBe(2);
    expect(scan.repeated.size).toBe(1);
  });
});

describe('Collector', () => {
  it('counts every rejected row under the first reason it fails', () => {
    // ill01 shares KPAlR's position. More plays make it better, so it is
    // replayed instead of being skipped as a worse duplicate. odd01 and len01
    // fail the line check, before any replay.
    const lines = [
      line(MATE),
      'not,a,row',
      line(MATE).replace(',657,', ',six hundred,'),
      line([...MATE.slice(0, 3), 1900, ...MATE.slice(4)] as PuzzleRow),
      line(MATE, 120),
      line([...MATE.slice(0, 4), 50, ...MATE.slice(5)] as PuzzleRow),
      line([...MATE.slice(0, 5), 10, ...MATE.slice(6)] as PuzzleRow),
      line(['ill01', MATE[1], 'd1d3 f5e4', 657, 100, 5000, MATE[6], '']),
      line(['odd01', MATE[1], 'd1d3', 657, 100, 5000, MATE[6], '']),
      line(['len01', MATE[1], MATE[2], 657, 100, 5000, 'mate mateIn2', '']),
    ];
    const { stats, bands } = run(lines, 10);
    expect(stats.scanned).toBe(lines.length);
    expect(stats.rejected).toEqual({
      fieldCount: 1,
      badField: 1,
      rating: 1,
      ratingDeviation: 1,
      popularity: 1,
      plays: 1,
      moveCount: 1,
      mateLength: 1,
      invalidFen: 0,
      illegalMove: 1,
      notCheckmate: 0,
    });
    expect(Object.keys(stats.rejected)).toEqual([
      'fieldCount', 'badField', 'rating', 'ratingDeviation', 'popularity', 'plays',
      'moveCount', 'mateLength', 'invalidFen', 'illegalMove', 'notCheckmate',
    ]);
    expect(stats.replayed).toBe(2);
    expect(stats.duplicates).toBe(0);
    expect(bands.map((b) => b.picked.length)).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('skips the replay of a puzzle that could never be picked', () => {
    // Same band and motif as KPAlR but worse, and a full shortlist (perBand 5 keeps 1 per motif).
    const hopeless: PuzzleRow = ['bad01', MATE[1], 'd1d2 f5e4', 657, 85, 1000, MATE[6], ''];
    const first = run([line(MATE), line(hopeless)], 5);
    expect(first.stats.replayed).toBe(1);
    expect(first.stats.rejected.illegalMove).toBe(0);
    // In the other order it is replayed and rejected. The picks are the same
    // (only the candidate count, which includes puzzles never replayed, differs).
    const second = run([line(hopeless), line(MATE)], 5);
    expect(second.stats.replayed).toBe(2);
    expect(second.stats.rejected.illegalMove).toBe(1);
    expect(second.bands.map((b) => b.picked)).toEqual(first.bands.map((b) => b.picked));
  });

  it('keeps the best valid puzzle of each position', () => {
    const worse: PuzzleRow = ['dup01', MATE[1].replace('0 24', '3 30'), MATE[2], 1210, 90, 9000, MATE[6], ''];
    const invalidBetter: PuzzleRow = ['dup02', MATE[1], MATE[2], 1220, 100, 99999, 'mate mateIn2', ''];
    const otherFirstMove: PuzzleRow = ['dup03', MATE[1], 'd1d2 f5f1', 1230, 100, 9000, 'advantage', ''];
    const { stats, bands } = run([line(MATE), line(worse), line(invalidBetter), line(otherFirstMove)], 10);
    // worse loses to KPAlR; invalidBetter is rejected, so it cannot hide KPAlR;
    // otherFirstMove is a different puzzle.
    expect(stats.duplicates).toBe(1);
    expect(stats.rejected.mateLength).toBe(1);
    expect(stats.replayed).toBe(2); // Neither worse nor invalidBetter is replayed.
    expect(bands.flatMap((b) => b.picked.map((c) => c.id))).toEqual(['KPAlR', 'dup03']);
  });

  it('builds bands that respect the caps and the band ranges', () => {
    const { stats, bands } = run(fixture.rows.map((r) => line(r)), 10);
    expect(stats.scanned).toBe(fixture.rows.length);
    expect(Object.values(stats.rejected).every((n) => n === 0)).toBe(true);
    for (const band of bands) {
      expect(band.picked.length).toBeLessThanOrEqual(Math.min(10, band.pool));
      const cap = shareCap(band.picked.length, MOTIF_CAP_PERCENT);
      const motifs = band.picked.map((c) => c.motif);
      for (const m of motifs) expect(motifs.filter((x) => x === m).length).toBeLessThanOrEqual(cap);
      const mates = motifs.filter((m) => MATE_MOTIFS.includes(m)).length;
      expect(mates).toBeLessThanOrEqual(shareCap(band.picked.length, MATE_CAP_PERCENT));
      for (const c of band.picked) {
        expect(c.rating).toBeGreaterThanOrEqual(band.min);
        expect(c.rating).toBeLessThan(band.max);
      }
    }
    expect(bands.reduce((n, b) => n + b.pool, 0)).toBe(fixture.rows.length);
  });
});

describe('selectOptions', () => {
  it('caps the mates together and puts the material tactics first, with the higher floor', () => {
    const options = selectOptions(2500);
    expect(options.capPercent).toBe(20);
    expect([...(options.group?.motifs ?? [])]).toEqual(MATE_MOTIFS);
    expect(options.group?.capPercent).toBe(30);
    expect(options.floors).toEqual([...MATERIAL_TACTICS.map((m) => [m, 6]), ...OTHER_CORE_MOTIFS.map((m) => [m, 4])]);
  });

  it('gives the slots the mate cap frees to the material tactics', () => {
    // Mates are the most popular and the five tactics below fork the least.
    const popularity: Record<string, number> = { mateIn1: 100, mateIn2: 100, mateIn3: 100, other: 95, deflection: 95, fork: 90 };
    const motifs = [...Object.keys(popularity), 'hangingPiece', 'pin', 'skewer', 'discoveredAttack', 'trappedPiece'];
    const byMotif = new Map<string, Candidate[]>(
      motifs.map((motif) => [
        motif,
        Array.from({ length: 40 }, (_, i): Candidate => {
          const id = `${motif}${String(i).padStart(2, '0')}`;
          const pop = popularity[motif] ?? 85;
          return { id, motif, rating: 1000, popularity: pop, plays: 1000 + i, row: [id, '', '', 1000, pop, 1000 + i, motif, ''] };
        }),
      ]),
    );
    const picked = selectBand(byMotif, selectOptions(100));
    const count = (m: string) => picked.filter((c) => c.motif === m).length;
    expect(picked).toHaveLength(100);
    expect(MATE_MOTIFS.reduce((n, m) => n + count(m), 0)).toBe(30);
    // Each would lose every quality comparison; the 6% floor gets it in.
    for (const m of ['hangingPiece', 'pin', 'skewer', 'discoveredAttack', 'trappedPiece']) expect(count(m), m).toBe(6);
  });
});

describe('buildOutputs', () => {
  const lines = fixture.rows.map((r) => line(r));
  const { manifest, files } = buildOutputs(run(lines, 2500).bands, META);

  it('writes 12 band files and the manifest, as minified JSON', () => {
    expect(files.map((f) => f.name)).toEqual([
      'r0600.json', 'r0700.json', 'r0800.json', 'r0900.json', 'r1000.json', 'r1100.json',
      'r1200.json', 'r1300.json', 'r1400.json', 'r1500.json', 'r1600.json', 'r1700.json', 'index.json',
    ]);
    for (const f of files) {
      expect(f.content.endsWith('}\n')).toBe(true);
      expect(f.content.slice(0, -1)).not.toContain('\n');
    }
    expect(JSON.parse(files.at(-1)!.content)).toEqual(manifest);
  });

  it('describes the bands in the manifest', () => {
    expect(manifest).toMatchObject({ version: 1, source: 'test.csv.zst', sourceDate: '2026-12-01', generatedAt: META.generatedAt });
    expect(manifest.filters).toMatchObject({ minRating: 600, maxRating: 1799, maxRatingDeviation: 90, minPopularity: 85, minPlays: 1000, perBand: 2500 });
    const bandFiles = files.slice(0, -1).map((f) => JSON.parse(f.content) as PuzzleBandFile);
    expect(manifest.bands.map((b) => b.count)).toEqual(bandFiles.map((f) => f.rows.length));
    expect(manifest.total).toBe(bandFiles.reduce((n, f) => n + f.rows.length, 0));
    const themes: Record<string, number> = {};
    for (const row of bandFiles.flatMap((f) => f.rows)) for (const t of row[6].split(' ')) themes[t] = (themes[t] ?? 0) + 1;
    expect(manifest.themes).toEqual(themes);
    expect(Object.keys(manifest.themes)).toEqual(Object.keys(themes).sort());
  });

  it('gives the same bytes whatever order the rows come in', () => {
    // Full shortlists (perBand 5 keeps 1 per motif), duplicates and an invalid
    // copy, so that the order-sensitive paths all run.
    const busy = [
      ...lines,
      ...fixture.rows.map((r, i) => line([`dup${i}`, r[1].replace(/ \d+ \d+$/, ' 0 1'), r[2], r[3], r[4] - 1, r[5], r[6], r[7]])),
      ...fixture.rows.map((r, i) => line([`bad${i}`, r[1], r[2].split(' ').slice(0, 1).join(' '), r[3], 100, 99999, r[6], r[7]])),
    ];
    const expected = buildOutputs(run(busy, 5).bands, META).files;
    for (const seed of [1, 2, 3]) {
      const order = shuffled(busy, seed);
      expect(buildOutputs(run(order, 5).bands, META).files, `seed ${seed}`).toEqual(expected);
    }
    expect(buildOutputs(run([...lines].reverse(), 2500).bands, META).files).toEqual(files);
  });

  it('writes rows sorted by rating, then id', () => {
    for (const f of files.slice(0, -1)) {
      const rows = (JSON.parse(f.content) as PuzzleBandFile).rows;
      const sorted = [...rows].sort((a, b) => a[3] - b[3] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
      expect(rows).toEqual(sorted);
    }
  });

  it('is a valid manifest type', () => {
    const typed: PuzzleManifest = manifest;
    expect(typed.bands).toHaveLength(12);
  });
});
