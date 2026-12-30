import scriptUrl from 'stockfish/bin/stockfish-19-lite-single.js?url';
import wasmUrl from 'stockfish/bin/stockfish-19-lite-single.wasm?url';
import { createEngine, type Engine } from './uci';

/**
 * Starts Stockfish in a Web Worker. Nothing is downloaded until you call this
 * (about 1.9 MB), so call it when a page needs the engine, and close it after.
 * Rejects if the download fails.
 *
 * It must stay the "lite single-threaded" build, and ESLint checks that. The
 * others in the package are far bigger, far slower, or need HTTP headers that
 * GitHub Pages can't send.
 */
export async function startEngine(): Promise<Engine> {
  // Left to download the wasm itself, the worker says nothing when that fails.
  const response = await fetch(wasmUrl);
  const bytes = await response.arrayBuffer();
  // Some hosts answer for a missing file with the app's own page, and status 200.
  if (!response.ok || !WebAssembly.validate(bytes)) throw new Error('The chess engine could not be downloaded');
  const wasm = URL.createObjectURL(new Blob([bytes], { type: 'application/wasm' }));

  // The script reads the wasm's address from its own #fragment.
  const worker = new Worker(`${scriptUrl}#${encodeURIComponent(wasm)}`);
  return createEngine({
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
}
