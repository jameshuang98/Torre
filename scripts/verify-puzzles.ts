/**
 * Checks the committed puzzle data in full:
 *
 *   node scripts/verify-puzzles.ts [--dir <dir>]      (npm run puzzles:verify)
 *
 * --dir  default public/puzzles
 *
 * It replays every puzzle with chess.js, with the same checks the build uses
 * (scripts/lib/verify.ts), and checks the manifest against the band files.
 * It exits 1 and names the first bad puzzle if anything is wrong. npm test
 * (src/puzzles/data.test.ts) only replays a sample, to stay fast.
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { formatProblem, verifyPuzzleData } from './lib/verify.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SHOWN = 20;

function main(): void {
  const { values } = parseArgs({
    options: { dir: { type: 'string', default: join(ROOT, 'public', 'puzzles') } },
    strict: true,
  });
  const dir = resolve(values.dir);
  const manifestPath = join(dir, 'index.json');
  if (!existsSync(manifestPath)) throw new Error(`No manifest at ${manifestPath}`);
  const read = (name: string): unknown => JSON.parse(readFileSync(join(dir, name), 'utf8'));

  const started = Date.now();
  const manifest = read('index.json');
  const bandFiles = new Map<string, unknown>();
  for (const name of readdirSync(dir).sort()) if (/^r\d{4}\.json$/.test(name)) bandFiles.set(name, read(name));
  const problems = verifyPuzzleData(manifest, bandFiles);
  const seconds = ((Date.now() - started) / 1000).toFixed(1);

  if (problems.length === 0) {
    const total = (manifest as { total: number }).total;
    console.log(`OK: ${total.toLocaleString('en-US')} puzzles in ${bandFiles.size} band files, all replayed (${seconds} s).`);
    return;
  }
  const firstPuzzle = problems.find((p) => p.id);
  if (firstPuzzle) console.error(`First bad puzzle: ${firstPuzzle.id} (${firstPuzzle.file})`);
  console.error(`${problems.length} problem(s):`);
  for (const p of problems.slice(0, SHOWN)) console.error(`  ${formatProblem(p)}`);
  if (problems.length > SHOWN) console.error(`  … and ${problems.length - SHOWN} more`);
  process.exitCode = 1;
}

try {
  main();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
}
