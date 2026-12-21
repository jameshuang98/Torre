import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { PuzzleBandFile, PuzzleManifest, PuzzleRow } from '../../src/puzzles/types.ts';
import { Collector, DuplicateScan, buildOutputs } from './pipeline.ts';
import { verifyPuzzleData, type Problem } from './verify.ts';

const fixture = JSON.parse(
  readFileSync(new URL('../../src/puzzles/fixtures/sample-puzzles.json', import.meta.url), 'utf8'),
) as PuzzleBandFile;

/** Good data: the fixture run through the pipeline. Returns fresh copies each time. */
function goodData(): { manifest: PuzzleManifest; bands: Map<string, PuzzleBandFile> } {
  const lines = fixture.rows.map(([id, fen, moves, rating, pop, plays, themes, openings]) =>
    [id, fen, moves, rating, 75, pop, plays, themes, '', openings, ''].join(','),
  );
  const scan = new DuplicateScan();
  for (const l of lines) scan.add(l);
  const collector = new Collector(scan.repeated, 2500);
  for (const l of lines) collector.add(l);
  const meta = { source: 't', sourceDate: '2026-12-01', generatedAt: 'now', perBand: 2500 };
  const { files } = buildOutputs(collector.finish().bands, meta);
  const parsed = new Map(files.map((f) => [f.name, JSON.parse(f.content) as unknown]));
  const manifest = parsed.get('index.json') as PuzzleManifest;
  parsed.delete('index.json');
  return { manifest, bands: parsed as Map<string, PuzzleBandFile> };
}

const messages = (problems: Problem[]) => problems.map((p) => `${p.id ?? '-'} ${p.message}`);

/** The band file with the most rows, for edits. */
function biggest(bands: Map<string, PuzzleBandFile>): PuzzleBandFile {
  return [...bands.values()].sort((a, b) => b.rows.length - a.rows.length)[0]!;
}

describe('verifyPuzzleData', () => {
  it('passes good data', () => {
    const { manifest, bands } = goodData();
    expect(verifyPuzzleData(manifest, bands)).toEqual([]);
  });

  it('names a puzzle whose moves do not replay', () => {
    const { manifest, bands } = goodData();
    const band = biggest(bands);
    const row = band.rows[0]!;
    // Swap the first two moves: the wrong side moves first.
    const [a, b, ...rest] = row[2].split(' ');
    band.rows[0] = [row[0], row[1], [b, a, ...rest].join(' '), ...row.slice(3)] as PuzzleRow;
    expect(messages(verifyPuzzleData(manifest, bands))).toEqual([`${row[0]} replay failed: illegalMove`]);
  });

  it('catches rows outside their band, repeated ids and bad order', () => {
    const { manifest, bands } = goodData();
    const band = biggest(bands);
    const [first, second] = [band.rows[0]!, band.rows[1]!];
    band.rows[0] = [first[0], first[1], first[2], band.max, ...first.slice(4)] as PuzzleRow;
    band.rows[1] = [first[0], ...second.slice(1)] as PuzzleRow;
    const found = messages(verifyPuzzleData(manifest, bands)).join('\n');
    expect(found).toContain(`rating ${band.max} is outside`);
    expect(found).toContain('id appears more than once');
    expect(found).toContain('not sorted by rating, then id');
  });

  it('catches a manifest that does not match the files', () => {
    const { manifest, bands } = goodData();
    const [firstBand, secondBand] = manifest.bands;
    firstBand!.count += 1;
    manifest.total += 2;
    secondBand!.min += 1;
    manifest.themes.fork = (manifest.themes.fork ?? 0) + 1;
    bands.set('r9900.json', { version: 1, min: 9900, max: 10000, rows: [] });
    const found = messages(verifyPuzzleData(manifest, bands)).join('\n');
    expect(found).toContain('the manifest says');
    expect(found).toContain('but the bands hold');
    expect(found).toContain('after a band ending at');
    expect(found).toContain('themes do not match');
    expect(found).toContain('not listed in the manifest');
  });

  it('catches a broken motif cap and failed filters', () => {
    const { manifest, bands } = goodData();
    const band = biggest(bands);
    band.rows = band.rows.map((r) => [...r.slice(0, 6), 'fork short', r[7]] as PuzzleRow);
    band.rows[0] = [...band.rows[0]!.slice(0, 4), 50, 10, ...band.rows[0]!.slice(6)] as PuzzleRow;
    const found = messages(verifyPuzzleData(manifest, bands)).join('\n');
    expect(found).toMatch(/puzzles have primary motif fork, over the cap of 1/);
    expect(found).toContain('popularity 50 is outside');
    expect(found).toContain('10 plays, below 1000');
  });

  it('catches mates over their shared cap, and a missing cap', () => {
    const { manifest, bands } = goodData();
    const band = biggest(bands);
    const mates = ['mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'mateIn5'];
    band.rows = band.rows.map((r, i) => [...r.slice(0, 6), `mate ${mates[i % mates.length]}`, r[7]] as PuzzleRow);
    const found = messages(verifyPuzzleData(manifest, bands)).join('\n');
    expect(found).toMatch(/\d+ mate puzzles, over the shared mate cap of 1/);
    delete manifest.filters.mateCapPercent;
    expect(messages(verifyPuzzleData(manifest, bands))).toContain('- filters.mateCapPercent is missing');
  });

  it('rejects something that is not a manifest', () => {
    expect(messages(verifyPuzzleData({ bands: 'none' }, new Map()))).toEqual(['- not a puzzle manifest']);
  });
});
