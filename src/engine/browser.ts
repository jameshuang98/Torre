import scriptUrl from 'stockfish/bin/stockfish-19-lite-single.js?url';
import wasmUrl from 'stockfish/bin/stockfish-19-lite-single.wasm?url';
import { DEFAULT_POSITION } from '../chess/game';
import { createEngine, type Engine } from './uci';

/**
 * Starts Stockfish in a Web Worker. Nothing is downloaded until you call this
 * (about 1.9 MB), so call it when a page needs the engine, and close it after.
 * Rejects if the download fails or the engine doesn't work.
 *
 * It must stay the "lite single-threaded" build, and ESLint checks that. The
 * others in the package are far bigger, far slower, or need HTTP headers that
 * GitHub Pages can't send.
 */
export async function startEngine(): Promise<Engine> {
  // Left to download the wasm itself, the worker says nothing when that fails.
  const bytes = await fetch(wasmUrl)
    .then((response) => (response.ok ? response.arrayBuffer() : null))
    .catch(() => null);
  // Some hosts answer for a missing file with the app's own page, and status 200.
  if (!bytes || !WebAssembly.validate(bytes)) throw new Error('The chess engine could not be downloaded');
  const wasm = URL.createObjectURL(new Blob([bytes], { type: 'application/wasm' }));

  // The script reads the wasm's address from its own #fragment.
  const worker = new Worker(`${scriptUrl}#${encodeURIComponent(wasm)}`);
  const engine = createEngine({
    send: (command) => worker.postMessage(command),
    close: () => {
      worker.terminate();
      URL.revokeObjectURL(wasm);
    },
    listen(onLine, onFailure) {
      worker.onmessage = (event: MessageEvent<unknown>) => {
        for (const line of String(event.data).split('\n')) onLine(line);
      };
      worker.onerror = (event) => {
        event.preventDefault(); // the search that fails reports it
        onFailure(new Error(event.message || 'The chess engine could not start'));
      };
    },
  });
  // Only an answer shows that it runs.
  await engine.search({ fen: DEFAULT_POSITION, depth: 1 }).catch(() => {
    throw new Error('The chess engine could not start');
  });
  return engine;
}
