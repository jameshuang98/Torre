import { useEffect, useMemo, useState } from 'react';
import { replay, toMoveInput } from '../chess/game';
import { useChessGame } from '../chess/useChessGame';
import type { Engine } from '../engine/uci';
import { parseUci } from '../puzzles/line';
import { REPLY_DELAY_MS } from '../puzzles/usePuzzleSession';
import { endingOf } from './endgame';

/** How far the engine looks ahead. Against a lone king that takes it a fraction of a second. */
const DEPTH = 14;

/**
 * You play White from `startFen` against the engine. Every move counts, so there's no way back until the game is over.
 * Give the component a `key` per position. `onEnd` is called once, and must stay the same between renders.
 */
export function useEndgame(startFen: string, engine: Engine | null, onEnd: (won: boolean) => void) {
  const game = useChessGame(startFen);
  const { history, fen, play } = game;
  const ending = useMemo(() => endingOf(replay(startFen, history.map(toMoveInput))), [startFen, history]);
  const [failure, setFailure] = useState<string | null>(null);
  const opponentToMove = ending === null && history.length % 2 === 1;

  useEffect(() => {
    if (ending) onEnd(ending.won);
  }, [ending, onEnd]);

  useEffect(() => {
    if (!opponentToMove || !engine) return;
    let stale = false;
    const pause = new Promise((resolve) => setTimeout(resolve, REPLY_DELAY_MS));
    Promise.all([engine.search({ fen, depth: DEPTH }), pause]).then(
      ([best]) => {
        if (!stale) play(parseUci(best!.moves[0]!)!);
      },
      (error: unknown) => {
        if (!stale) setFailure(error instanceof Error ? error.message : String(error));
      },
    );
    return () => {
      stale = true;
    };
  }, [opponentToMove, engine, fen, play]);

  return {
    game,
    ending,
    yourTurn: ending === null && !opponentToMove,
    /** Why the engine hasn't moved. */
    failure,
    clearFailure: () => setFailure(null),
  };
}
