/**
 * Builds public/puzzles/ from the Lichess puzzle database (CC0).
 *
 *   node scripts/build-puzzles.ts [--input <csv.zst>] [--out <dir>] [--per-band <n>] [--source-date <YYYY-MM-DD>]
 *
 * --input        default data/raw/lichess_db_puzzle.csv.zst (from https://database.lichess.org/#puzzles)
 * --out          default public/puzzles
 * --per-band     most puzzles per band, default 2500
 * --source-date  the file's Last-Modified date, for the manifest. Default: the
 *                file's modification time, which is right if it was
 *                downloaded with `curl -R`.
 *
 * The file is streamed (zstd, then line by line) and read twice: once to find
 * repeated positions, once to build the bands (see scripts/lib/pipeline.ts).
 * Before anything is written, the output is checked in full with the same
 * code as npm run puzzles:verify (scripts/lib/verify.ts); on a problem the
 * build stops and writes nothing. Output format: src/puzzles/types.ts.
 *
 * Filters, applied in this order. Every row is rejected for the first one it
 * fails, so the summary counts each row once.
 *   1. Malformed: not exactly 11 fields, or a used field of the wrong shape.
 *   2. Rating 600..1799, RatingDeviation <= 90, Popularity >= 85, NbPlays >= 1000.
 *   3. Replayed with chess.js: an even number of moves (at least 2), a valid
 *      FEN, every move legal; puzzles tagged "mate" or "mateInN" must end in
 *      checkmate, and mateInN lines must be 2N moves long (mateIn5 means 5 or
 *      more on Lichess, so at least 10). Only puzzles that could still be
 *      picked are replayed: the result is the same as replaying all of them,
 *      but the replay counts in the summary cover only those.
 *   4. Duplicates: puzzles with the same position (FEN without the clocks)
 *      and the same first move keep only the best one, by the order below.
 *
 * Bands: [600,700), [700,800) ... [1700,1800), written as r0600.json ...
 * r1700.json.
 *
 * Selection, per band:
 *   - Quality order: popularity, then plays (both descending), then id.
 *   - Each puzzle has one primary motif: the first entry of MOTIF_PRIORITY
 *     that it is tagged with (mates first, then specific tactics before broad
 *     ones), else "other". See scripts/lib/motif.ts.
 *   - Cap: no motif may exceed 20% of the band (rounded down, but at least 1
 *     puzzle, so a band of 4 or fewer can be lopsided). The band size S is the
 *     largest S <= --per-band that the cap allows, so a band with few
 *     candidates comes out smaller rather than lopsided.
 *   - Floor: each core beginner motif (mateIn1, mateIn2, fork, pin, skewer,
 *     discoveredAttack, hangingPiece, trappedPiece, capturingDefender,
 *     deflection, attraction, promotion) first gets its best puzzles, up to 4%
 *     of S each.
 *   - Fill: the remaining slots go to the best remaining puzzles in quality
 *     order, skipping any motif that reached the cap.
 * Rows are written sorted by rating, then id.
 *
 * Deterministic: every sort is a total order and nothing is random. The band
 * files depend only on the input's contents and --per-band. The manifest also
 * records generatedAt (the clock), source (the input's file name) and
 * sourceDate (--source-date, else the input's modification time).
 */

import { createReadStream, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createZstdDecompress } from 'node:zlib';
import { checkHeader } from './lib/csv.ts';
import { Collector, DuplicateScan, REJECT_REASONS, buildOutputs } from './lib/pipeline.ts';
import { formatProblem, verifyPuzzleData } from './lib/verify.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PROGRESS_EVERY = 500_000;

function parseOptions() {
  const { values } = parseArgs({
    options: {
      input: { type: 'string', default: join(ROOT, 'data', 'raw', 'lichess_db_puzzle.csv.zst') },
      out: { type: 'string', default: join(ROOT, 'public', 'puzzles') },
      'per-band': { type: 'string', default: '2500' },
      'source-date': { type: 'string' },
    },
    strict: true,
  });
  const perBand = Number(values['per-band']);
  if (!Number.isInteger(perBand) || perBand < 1) throw new Error(`--per-band must be a positive integer, got ${values['per-band']}`);
  const input = resolve(values.input);
  if (!existsSync(input)) throw new Error(`Input not found: ${input}`);
  const sourceDate = values['source-date'] ?? statSync(input).mtime.toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sourceDate)) throw new Error(`--source-date must be YYYY-MM-DD, got ${sourceDate}`);
  return { input, out: resolve(values.out), perBand, sourceDate, sourceDateGiven: values['source-date'] !== undefined };
}

/** Streams the data lines of the CSV (after checking the header) to `onLine`. */
async function readLines(input: string, label: string, onLine: (line: string) => void): Promise<void> {
  const file = createReadStream(input);
  const zstd = createZstdDecompress();
  // pipe() does not pass a read error on to the decompressor: fail on an
  // unreadable or corrupt file instead of building from a short read.
  const failed = new Promise<never>((_, reject) => {
    file.once('error', reject);
    zstd.once('error', reject);
  });
  failed.catch(() => {}); // Observed by the race below.
  const lines = createInterface({ input: file.pipe(zstd), crlfDelay: Infinity });
  let n = -1;
  const read = (async () => {
    for await (const line of lines) {
      if (n === -1) checkHeader(line);
      else onLine(line);
      n++;
      if (n > 0 && n % PROGRESS_EVERY === 0) process.stderr.write(`  ${label}: ${n.toLocaleString('en-US')} rows\n`);
    }
  })();
  await Promise.race([read, failed]);
  if (n < 0) throw new Error(`${input} is empty`);
}

const fmt = (n: number): string => n.toLocaleString('en-US');
const pct = (n: number, of: number): string => `${of ? Math.round((n / of) * 100) : 0}%`;

async function main(): Promise<void> {
  const opts = parseOptions();
  const started = Date.now();
  console.log(`Reading ${opts.input}`);

  const scan = new DuplicateScan();
  await readLines(opts.input, 'pass 1/2', (line) => scan.add(line));
  const collector = new Collector(scan.repeated, opts.perBand);
  await readLines(opts.input, 'pass 2/2', (line) => collector.add(line));
  const { stats, bands } = collector.finish();

  const { manifest, files } = buildOutputs(bands, {
    source: basename(opts.input),
    sourceDate: opts.sourceDate,
    generatedAt: new Date().toISOString(),
    perBand: opts.perBand,
  });

  // Check exactly what is about to be written, replaying every puzzle again.
  const parsed = new Map(files.map((f) => [f.name, JSON.parse(f.content) as unknown]));
  const parsedManifest = parsed.get('index.json');
  parsed.delete('index.json');
  const problems = verifyPuzzleData(parsedManifest, parsed);
  if (problems.length > 0) {
    for (const p of problems.slice(0, 20)) console.error(`  ${formatProblem(p)}`);
    throw new Error(`The output failed verification (${problems.length} problem(s)); nothing was written.`);
  }

  mkdirSync(opts.out, { recursive: true });
  const written = new Set(files.map((f) => f.name));
  for (const name of readdirSync(opts.out)) {
    if (/^r\d{4}\.json$/.test(name) && !written.has(name)) {
      rmSync(join(opts.out, name));
      console.log(`Removed stale ${name}`);
    }
  }
  let bytes = 0;
  for (const f of files) {
    writeFileSync(join(opts.out, f.name), f.content);
    bytes += Buffer.byteLength(f.content);
  }

  // Summary.
  const seconds = ((Date.now() - started) / 1000).toFixed(0);
  console.log(`\nScanned ${fmt(stats.scanned)} rows in ${seconds} s.`);
  console.log('Rejected:');
  for (const reason of REJECT_REASONS) console.log(`  ${reason.padEnd(16)} ${fmt(stats.rejected[reason]).padStart(10)}`);
  console.log(`  ${'duplicate'.padEnd(16)} ${fmt(stats.duplicates).padStart(10)}`);
  console.log(`Replayed ${fmt(stats.replayed)} puzzles with chess.js; the others could never have been picked.`);
  console.log('Output verified: every written puzzle replayed again.');
  console.log('\nKept per band (candidates -> kept; top primary motifs):');
  for (const band of bands) {
    const motifs = new Map<string, number>();
    for (const c of band.picked) motifs.set(c.motif, (motifs.get(c.motif) ?? 0) + 1);
    const top = [...motifs]
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .slice(0, 6)
      .map(([m, n]) => `${m} ${pct(n, band.picked.length)}`)
      .join(', ');
    console.log(`  ${band.min}-${band.max - 1}  ${fmt(band.pool).padStart(8)} -> ${fmt(band.picked.length).padStart(5)}  ${top}`);
  }
  const topThemes = Object.entries(manifest.themes)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, 20)
    .map(([t, n]) => `${t} ${fmt(n)}`)
    .join(', ');
  console.log(`\nTotal ${fmt(manifest.total)} puzzles. Top themes: ${topThemes}`);
  console.log(`\nWrote ${files.length} files, ${fmt(bytes)} bytes, to ${relative(process.cwd(), opts.out) || '.'}`);
  console.log(`sourceDate ${opts.sourceDate}${opts.sourceDateGiven ? '' : " (the input file's modification time)"}`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
