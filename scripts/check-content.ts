/**
 * Checks the moves Torre teaches with Stockfish:
 *
 *   node scripts/check-content.ts [--quick <n>] [--deep <n>]      (npm run content:check)
 *
 * --quick  Stockfish's search depth for the first look at every move, default 16
 * --deep   its depth for a second look, at moves that seem at least half a pawn worse, default 22
 *
 * It lists every move of the Library's lines, and every move the lessons on
 * floors 1-10 ask you to find, that is more than 1 pawn worse than the best
 * one, unless the line marks it as a mistake. It changes nothing, and exits 1
 * only if the check itself breaks: what to do with the list is up to you.
 *
 * The check is src/content/check.ts. It reads the content through the app's
 * own code, which needs Vite, so this script loads it with Vite.
 */

import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { runnerImport } from 'vite';
import type { Engine } from '../src/engine/uci.ts';
import { startNodeEngine } from './lib/nodeEngine.ts';

interface ContentCheck {
  checkContent(engines: readonly Engine[], depths: { quick: number; deep: number }, onProgress: (done: number, total: number) => void): Promise<string>;
}

const ROOT = fileURLToPath(new URL('..', import.meta.url));

function readDepth(name: string, value: string): number {
  const depth = Number(value);
  if (!Number.isInteger(depth) || depth < 1) throw new Error(`--${name} must be a whole number above 0, not "${value}"`);
  return depth;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { quick: { type: 'string', default: '16' }, deep: { type: 'string', default: '22' } },
    strict: true,
  });
  const depths = { quick: readDepth('quick', values.quick), deep: readDepth('deep', values.deep) };

  const { module } = await runnerImport<ContentCheck>('/src/content/check.ts', { root: ROOT, logLevel: 'error' });
  const engines = Array.from({ length: Math.max(1, Math.floor(availableParallelism() / 2)) }, startNodeEngine);
  const started = Date.now();
  try {
    const text = await module.checkContent(engines, depths, (done, total) => {
      if (process.stderr.isTTY) process.stderr.write(`\r${done} of ${total} moves`);
    });
    if (process.stderr.isTTY) process.stderr.write('\r\x1b[K');
    console.log(`${text}\n(${((Date.now() - started) / 1000).toFixed(0)} s)`);
  } finally {
    for (const engine of engines) engine.close();
  }
}

try {
  await main();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
}
