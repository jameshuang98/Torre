/**
 * Talks to a chess engine in UCI, the text protocol Stockfish speaks. This
 * file imports nothing, so the app (browser.ts) and the Node scripts
 * (scripts/lib/nodeEngine.ts) share it: each only supplies a port.
 */

/** How good a position is for the side to move. */
export type Score =
  | { kind: 'cp'; /** Hundredths of a pawn. */ cp: number }
  | { kind: 'mate'; /** Moves until mate: positive if the side to move gives it, zero or negative if it gets mated. */ moves: number };

/**
 * Every search stops after this many positions, a few seconds' work, even short
 * of its depth. Most searches never get there, but the odd one would take minutes.
 */
const MOST_NODES = 3_000_000;

export interface SearchRequest {
  /** Must be a legal position: Stockfish quits on one where a king can be captured. */
  fen: string;
  depth: number;
  /** Look only at these moves, e.g. "e2e4" or "e7e8q". */
  only?: readonly string[];
}

export interface SearchResult {
  score: Score;
  /** The best line, starting with the best move, as "e2e4" or "e7e8q". */
  moves: string[];
}

export interface Engine {
  /** Resolves to null when the game is over (checkmate or stalemate). Searches run one at a time, in order. */
  search(request: SearchRequest): Promise<SearchResult | null>;
  /** Forgets earlier searches, so that the next ones don't depend on them. */
  newGame(): void;
  /** Stops the engine for good. A search still running is rejected. */
  close(): void;
}

/** A running engine: lines go in with `send`, and come out through the handlers. */
export interface UciPort {
  send(command: string): void;
  close(): void;
  listen(onLine: (line: string) => void, onFailure: (error: Error) => void): void;
}

/** Reads an "info ... score ... pv ..." line. Null for any other line, and for a score that is only a bound. */
export function parseInfo(line: string): SearchResult | null {
  const match = /^info .*\bscore (cp|mate) (-?\d+) (?!lowerbound|upperbound).*?\bpv (.+)$/.exec(line);
  if (!match) return null;
  const value = Number(match[2]);
  return {
    score: match[1] === 'cp' ? { kind: 'cp', cp: value } : { kind: 'mate', moves: value },
    moves: match[3]!.trim().split(/\s+/),
  };
}

interface Pending {
  only: readonly string[] | undefined;
  latest: SearchResult | null;
  resolve(result: SearchResult | null): void;
  reject(error: Error): void;
}

export function createEngine(port: UciPort): Engine {
  let pending: Pending | null = null;
  let failure: Error | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  const fail = (error: Error) => {
    if (failure) return;
    failure = error;
    pending?.reject(error);
    pending = null;
    port.close();
  };

  const onLine = (line: string) => {
    // Stockfish says why just before it quits. The error that follows doesn't.
    if (line.startsWith('info string CRITICAL ERROR')) return fail(new Error(line.slice('info string '.length)));
    if (!pending) return;
    if (line.startsWith('bestmove')) {
      const { only, latest, resolve, reject } = pending;
      pending = null;
      if (line.startsWith('bestmove (none)')) resolve(null);
      else if (!latest) reject(new Error('The engine gave a move without a score'));
      // Asked only about moves that aren't legal, Stockfish looks at all the others instead.
      else if (only && !only.includes(latest.moves[0]!)) reject(new Error(`Not legal here: ${only.join(' ')}`));
      else resolve(latest);
    } else {
      pending.latest = parseInfo(line) ?? pending.latest;
    }
  };

  port.listen(onLine, fail);

  return {
    search({ fen, depth, only }) {
      const result = queue.then(
        () =>
          new Promise<SearchResult | null>((resolve, reject) => {
            if (failure) return reject(failure);
            pending = { only, latest: null, resolve, reject };
            port.send(`position fen ${fen}`);
            port.send(`go depth ${depth} nodes ${MOST_NODES}${only ? ` searchmoves ${only.join(' ')}` : ''}`);
          }),
      );
      queue = result.catch(() => undefined);
      return result;
    },
    newGame() {
      queue = queue.then(() => {
        if (!failure) port.send('ucinewgame');
      });
    },
    close() {
      fail(new Error('The engine was closed'));
    },
  };
}
