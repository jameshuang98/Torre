import { afterEach, describe, expect, it, vi } from 'vitest';
import sample from './fixtures/sample-puzzles.json';
import { bandsInRange, createPuzzleLoader, PuzzleDataError, type FetchLike } from './loader';
import { nextPuzzle } from './next';
import { seededRandom } from './select';
import { decodePuzzle, type PuzzleBandFile, type PuzzleManifest, type PuzzleRow } from './types';

const fixture = sample as PuzzleBandFile;
const BASE = '/puzzles/';

/** Splits the fixture into 100-point band files, like the real data. */
function buildFiles(): Record<string, unknown> {
  const files: Record<string, unknown> = {};
  const bands: PuzzleManifest['bands'] = [];
  const themes: Record<string, number> = {};
  for (let min = 600; min < 1800; min += 100) {
    const rows = fixture.rows.filter((r) => r[3] >= min && r[3] < min + 100);
    const file = `r${min}.json`;
    files[file] = { version: 1, min, max: min + 100, rows };
    bands.push({ min, max: min + 100, file, count: rows.length });
    for (const row of rows) for (const t of row[6].split(' ')) themes[t] = (themes[t] ?? 0) + 1;
  }
  const manifest: PuzzleManifest = {
    version: 1,
    source: 'test',
    sourceDate: '2026-12-01',
    generatedAt: '2026-12-01T00:00:00Z',
    filters: {},
    total: fixture.rows.length,
    bands,
    themes,
  };
  files['index.json'] = manifest;
  return files;
}

/** A fake fetch serving `files` from BASE, counting requests. */
function fakeFetch(files: Record<string, unknown>) {
  const calls: string[] = [];
  const fetch: FetchLike = async (url) => {
    calls.push(url);
    const name = url.slice(BASE.length);
    if (!(name in files)) return new Response('Not found', { status: 404 });
    const body = files[name];
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  return { fetch, calls };
}

describe('puzzle loader', () => {
  afterEach(() => vi.restoreAllMocks());

  it('loads the manifest and band files once each, and decodes the rows', async () => {
    const { fetch, calls } = fakeFetch(buildFiles());
    const loader = createPuzzleLoader({ baseUrl: BASE, fetch });
    const manifest = await loader.manifest();
    expect(manifest.bands).toHaveLength(12);
    expect(manifest.total).toBe(fixture.rows.length);

    const band = manifest.bands.find((b) => b.min === 1000)!;
    const puzzles = await loader.band(band);
    expect(puzzles.length).toBe(band.count);
    expect(puzzles[0]).toEqual(decodePuzzle(fixture.rows.find((r) => r[0] === puzzles[0]!.id)!));

    await Promise.all([loader.band(band), loader.manifest(), loader.band(band)]);
    expect(calls).toEqual(['/puzzles/index.json', '/puzzles/r1000.json']);
  });

  it('range loads every band that overlaps the ratings asked for', async () => {
    const { fetch, calls } = fakeFetch(buildFiles());
    const loader = createPuzzleLoader({ baseUrl: BASE, fetch });
    const puzzles = await loader.range(950, 1150);
    expect(calls.slice(1)).toEqual(['/puzzles/r900.json', '/puzzles/r1000.json', '/puzzles/r1100.json']);
    await loader.range(900, 1100);
    expect(calls).toHaveLength(4); // nothing new, and no r1200.json
    expect(puzzles.every((p) => p.rating >= 900 && p.rating < 1200)).toBe(true);
    expect(bandsInRange(await loader.manifest(), 1000, 1099).map((b) => b.min)).toEqual([1000]);
    // Half-open, like the bands: [900, 1100) doesn't need the 1100 band.
    expect(bandsInRange(await loader.manifest(), 900, 1100).map((b) => b.min)).toEqual([900, 1000]);
    expect(bandsInRange(await loader.manifest(), 0, 500)).toEqual([]);
  });

  it('reports missing data clearly, including a dev server’s index.html fallback', async () => {
    const missing = createPuzzleLoader({ baseUrl: BASE, fetch: fakeFetch({}).fetch });
    await expect(missing.manifest()).rejects.toMatchObject({ name: 'PuzzleDataError', kind: 'missing' });

    const spa: FetchLike = async () =>
      new Response('<!doctype html><html></html>', { status: 200, headers: { 'content-type': 'text/html' } });
    const error = await createPuzzleLoader({ baseUrl: BASE, fetch: spa }).manifest().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PuzzleDataError);
    expect((error as PuzzleDataError).kind).toBe('missing');
    expect((error as PuzzleDataError).message).toContain('/puzzles/index.json');

    // A missing band file isn't "not built yet": the manifest is there.
    const files = buildFiles();
    delete files['r1000.json'];
    const partial = createPuzzleLoader({ baseUrl: BASE, fetch: fakeFetch(files).fetch });
    const band = (await partial.manifest()).bands.find((b) => b.min === 1000)!;
    await expect(partial.band(band)).rejects.toMatchObject({ kind: 'missing', message: expect.stringContaining('incomplete') });
  });

  it('works out the total when the manifest leaves it out', async () => {
    const files = buildFiles();
    const { total: _total, ...rest } = files['index.json'] as PuzzleManifest;
    files['index.json'] = rest;
    const manifest = await createPuzzleLoader({ baseUrl: BASE, fetch: fakeFetch(files).fetch }).manifest();
    expect(manifest.total).toBe(fixture.rows.length);
  });

  it('reports network failures, server errors, bad JSON and the wrong format version', async () => {
    const offline: FetchLike = async () => {
      throw new TypeError('Failed to fetch');
    };
    await expect(createPuzzleLoader({ baseUrl: BASE, fetch: offline }).manifest()).rejects.toMatchObject({ kind: 'network' });

    const broken: FetchLike = async () => new Response('oops', { status: 500 });
    await expect(createPuzzleLoader({ baseUrl: BASE, fetch: broken }).manifest()).rejects.toMatchObject({ kind: 'network' });

    const files = buildFiles();
    files['index.json'] = '{"version": 1, "bands": [';
    await expect(createPuzzleLoader({ baseUrl: BASE, fetch: fakeFetch(files).fetch }).manifest()).rejects.toMatchObject({
      kind: 'invalid',
    });

    files['index.json'] = { ...(buildFiles()['index.json'] as PuzzleManifest), version: 2 };
    await expect(createPuzzleLoader({ baseUrl: BASE, fetch: fakeFetch(files).fetch }).manifest()).rejects.toMatchObject({
      kind: 'invalid',
    });

    files['index.json'] = { ...(buildFiles()['index.json'] as PuzzleManifest), bands: [{ min: 600, max: 700, file: '../secret.json', count: 1 }] };
    await expect(createPuzzleLoader({ baseUrl: BASE, fetch: fakeFetch(files).fetch }).manifest()).rejects.toMatchObject({
      kind: 'invalid',
    });
  });

  it('tries a failed file again on the next call', async () => {
    const files = buildFiles();
    const { fetch } = fakeFetch(files);
    let fail = true;
    const flaky: FetchLike = async (url) => {
      if (fail) throw new TypeError('Failed to fetch');
      return fetch(url);
    };
    const loader = createPuzzleLoader({ baseUrl: BASE, fetch: flaky });
    await expect(loader.manifest()).rejects.toBeInstanceOf(PuzzleDataError);
    fail = false;
    await expect(loader.manifest()).resolves.toMatchObject({ version: 1 });
  });

  it('skips malformed rows instead of dropping the band, and rejects a bad band file', async () => {
    const files = buildFiles();
    const good = fixture.rows.find((r) => r[3] >= 1000 && r[3] < 1100)!;
    const bad: unknown[] = [['x'], null, ['id', 'fen', 'e2e4', '1000', 0, 0, '', ''], [...good.slice(0, 2), '', ...good.slice(3)]];
    files['r1000.json'] = { version: 1, min: 1000, max: 1100, rows: [good, ...bad] as PuzzleRow[] };
    files['r1100.json'] = { version: 1, min: 1100, max: 1200 }; // no rows
    const loader = createPuzzleLoader({ baseUrl: BASE, fetch: fakeFetch(files).fetch });
    const manifest = await loader.manifest();
    const puzzles = await loader.band(manifest.bands.find((b) => b.min === 1000)!);
    expect(puzzles.map((p) => p.id)).toEqual([good[0]]);
    await expect(loader.band(manifest.bands.find((b) => b.min === 1100)!)).rejects.toMatchObject({ kind: 'invalid' });
  });
});

describe('nextPuzzle', () => {
  it('picks a playable puzzle near the rating, from the loaded bands', async () => {
    const { fetch, calls } = fakeFetch(buildFiles());
    const loader = createPuzzleLoader({ baseUrl: BASE, fetch });
    const { manifest, line, repeat } = await nextPuzzle(loader, {
      rating: 1000,
      difficulty: 'harder',
      theme: null,
      recent: [],
      random: seededRandom(5),
    });
    expect(manifest.total).toBe(fixture.rows.length);
    expect(line).not.toBeNull();
    expect(Math.abs(line!.puzzle.rating - 1200)).toBeLessThanOrEqual(400);
    expect(repeat).toBe(false);
    expect(calls).toContain('/puzzles/r1200.json');
    expect(calls).not.toContain('/puzzles/r600.json');
    expect(calls).not.toContain('/puzzles/r1300.json'); // ±100 around 1200 is [1100, 1300)
  });

  it('skips a puzzle whose moves don’t replay, and returns no line when the theme has none nearby', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const files = buildFiles();
    const row = fixture.rows.find((r) => r[0] === '003jb')!; // the only fork puzzle in 1000–1099
    const broken: PuzzleRow = ['broken', row[1], 'a1a1 a2a2', 1050, 0, 0, 'fork', ''];
    const band = files['r1000.json'] as PuzzleBandFile;
    files['r1000.json'] = { ...band, rows: [...band.rows, broken] };
    const loader = createPuzzleLoader({ baseUrl: BASE, fetch: fakeFetch(files).fetch });

    const recent = fixture.rows.filter((r) => r[6].includes('fork') && r[0] !== '003jb').map((r) => r[0]);
    for (let seed = 0; seed < 5; seed++) {
      const { line } = await nextPuzzle(loader, { rating: 1050, difficulty: 'normal', theme: 'fork', recent, random: seededRandom(seed) });
      expect(line?.puzzle.id).toBe('003jb');
    }
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('broken'));

    // The only Anastasia's mate is rated 758: too far from 1500.
    const none = await nextPuzzle(loader, { rating: 1500, difficulty: 'normal', theme: 'anastasiaMate', recent: [] });
    expect(none.line).toBeNull();
  });

  it('ignores a saved theme the data has no puzzles for', async () => {
    const loader = createPuzzleLoader({ baseUrl: BASE, fetch: fakeFetch(buildFiles()).fetch });
    const { line } = await nextPuzzle(loader, { rating: 1000, difficulty: 'normal', theme: 'smotheredMate', recent: [] });
    expect(line).not.toBeNull();
  });

  it('treats puzzle after puzzle that won’t replay as broken data', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const files = buildFiles();
    // Every puzzle in reach is broken.
    for (let min = 600; min < 1800; min += 100) {
      const rows: PuzzleRow[] = Array.from({ length: 12 }, (_, i) => [`bad${min}-${i}`, fixture.rows[0]![1], 'a1a1 a2a2', min + i, 0, 0, 'fork', '']);
      files[`r${min}.json`] = { version: 1, min, max: min + 100, rows };
    }
    const loader = createPuzzleLoader({ baseUrl: BASE, fetch: fakeFetch(files).fetch });
    await expect(nextPuzzle(loader, { rating: 1050, difficulty: 'normal', theme: null, recent: [] })).rejects.toMatchObject({
      kind: 'invalid',
    });
  });
});
