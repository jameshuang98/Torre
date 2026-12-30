import { useEffect, useState } from 'react';
import { startEngine } from '../engine/browser';
import type { Engine } from '../engine/uci';
import type { Game } from './model';
import { reviewGame } from './review';
import { saveReview } from './store';

export interface ReviewProgress {
  /** Your winning chances at the positions looked at so far. */
  chances: readonly number[];
  /** How many positions the game has. 0 until the engine has started. */
  total: number;
  failure: string | null;
  /** After a failure. */
  retry: () => void;
}

/** Analyzes a game while the page is open, and saves the review once it's whole. Leaving stops the engine. */
export function useReview({ id, moves, you, result }: Game, start: () => Promise<Engine> = startEngine): ReviewProgress {
  const [progress, setProgress] = useState<{ chances: readonly number[]; total: number }>({ chances: [], total: 0 });
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let left = false;
    let engine: Engine | null = null;
    const run = async () => {
      engine = await start();
      if (left) return;
      const review = await reviewGame({ id, moves, you, result }, engine, (chances, total) => {
        if (!left) setProgress({ chances, total });
      });
      if (!left) saveReview(id, review);
    };
    run()
      .catch((error: unknown) => {
        if (!left) setFailure(error instanceof Error ? error.message : String(error));
      })
      .finally(() => engine?.close());
    return () => {
      left = true;
      engine?.close();
    };
  }, [id, moves, you, result, start, attempt]);

  const retry = () => {
    setFailure(null);
    setProgress({ chances: [], total: 0 });
    setAttempt(attempt + 1);
  };
  return { ...progress, failure, retry };
}
