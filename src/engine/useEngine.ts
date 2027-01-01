import { useCallback, useEffect, useState } from 'react';
import { startEngine } from './browser';
import type { Engine } from './uci';

export interface EngineState {
  /** Null while it downloads, and after a failure. */
  engine: Engine | null;
  failure: string | null;
  /** Starts a new engine, after a failure here or in a search. */
  restart: () => void;
}

const LOADING = { engine: null, failure: null };

/** An engine for as long as the page is open. It downloads at once, and stops when you leave. */
export function useEngine(start: () => Promise<Engine> = startEngine): EngineState {
  const [state, setState] = useState<Pick<EngineState, 'engine' | 'failure'>>(LOADING);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let left = false;
    let running: Engine | null = null;
    start().then(
      (engine) => {
        if (left) return engine.close();
        running = engine;
        setState({ engine, failure: null });
      },
      (error: unknown) => {
        if (!left) setState({ engine: null, failure: error instanceof Error ? error.message : String(error) });
      },
    );
    return () => {
      left = true;
      running?.close();
    };
  }, [start, attempt]);

  const restart = useCallback(() => {
    setState(LOADING);
    setAttempt((n) => n + 1);
  }, []);
  return { ...state, restart };
}
