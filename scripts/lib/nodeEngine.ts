/** Runs the same Stockfish build as the app, in a Node child process. */

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createInterface } from 'node:readline';
import { createEngine, type Engine } from '../../src/engine/uci.ts';

const SCRIPT = createRequire(import.meta.url).resolve('stockfish/bin/stockfish-19-lite-single.js');

export function startNodeEngine(): Engine {
  const child = spawn(process.execPath, [SCRIPT], { stdio: ['pipe', 'pipe', 'ignore'] });
  return createEngine({
    send: (command) => child.stdin.write(`${command}\n`),
    close: () => child.kill(),
    listen(onLine, onFailure) {
      let last = '';
      createInterface({ input: child.stdout }).on('line', (line) => {
        last = line || last;
        onLine(line);
      });
      child.stdin.on('error', onFailure);
      child.on('error', onFailure);
      child.on('close', (code) => onFailure(new Error(`Stockfish stopped (exit code ${code}): ${last}`)));
    },
  });
}
