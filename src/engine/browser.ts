import scriptUrl from 'stockfish/bin/stockfish-19-lite-single.js?url';
import wasmUrl from 'stockfish/bin/stockfish-19-lite-single.wasm?url';
import { createEngine, type Engine } from './uci';

/**
 * Starts Stockfish in a Web Worker. Nothing is downloaded until you call this
 * (about 1.9 MB), so call it when a page needs the engine, and close it after.
 *
 * It must stay the "lite single-threaded" build. The other builds in the
 * package are far bigger, or need HTTP headers that GitHub Pages can't send.
 */
export function startEngine(): Engine {
  // The script reads the wasm's address from its own #fragment. Without one it
  // looks for its own name with .wasm, and the build gives each file its own hash.
  const wasm = new URL(wasmUrl, window.location.href).href;
  const worker = new Worker(`${scriptUrl}#${encodeURIComponent(wasm)}`);
  return createEngine({
    send: (command) => worker.postMessage(command),
    close: () => worker.terminate(),
    listen(onLine, onFailure) {
      worker.onmessage = (event: MessageEvent<unknown>) => {
        for (const line of String(event.data).split('\n')) onLine(line);
      };
      worker.onerror = (event) => onFailure(new Error(event.message || 'The chess engine could not start'));
    },
  });
}
