import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zstdCompressSync } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import { CSV_HEADER } from './lib/csv.ts';

// Runs the real script under Node, as npm run puzzles:build does: this also
// catches imports that Vite resolves but Node does not.
const SCRIPT = fileURLToPath(new URL('./build-puzzles.ts', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'torre-build-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const ROW =
  'KPAlR,6k1/pQp4p/6p1/2p1br1q/2P5/2Nr3P/PP4P1/3R1R1K w - - 0 24,d1d3 f5f1,657,75,100,2813,mate mateIn1 middlegame oneMove,https://lichess.org/x,,';

function build(args: string[]) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
}

describe('build-puzzles', () => {
  it('requires --source-date', () => {
    const result = build(['--input', SCRIPT]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('--source-date is missing');
    expect(result.stderr).toContain('Usage: npm run puzzles:build');
  });

  it('stops on a malformed row and writes nothing', () => {
    const input = join(dir, 'bad.csv.zst');
    writeFileSync(input, zstdCompressSync(Buffer.from(`${[CSV_HEADER, ROW, ROW.replace(',657,', ',6x7,'), ROW].join('\n')}\n`)));
    const out = join(dir, 'out');
    const result = build(['--input', input, '--out', out, '--source-date', '2026-12-01']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('1 malformed row(s), the first at data row 2 (file line 3)');
    expect(existsSync(out)).toBe(false);
  });

  it('builds and verifies a small input', () => {
    const input = join(dir, 'ok.csv.zst');
    writeFileSync(input, zstdCompressSync(Buffer.from(`${[CSV_HEADER, ROW].join('\n')}\n`)));
    const out = join(dir, 'ok');
    const result = build(['--input', input, '--out', out, '--source-date', '2026-12-01']);
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('Output verified');
    expect(existsSync(join(out, 'index.json'))).toBe(true);
    expect(existsSync(join(out, 'r0600.json'))).toBe(true);
  });
});
