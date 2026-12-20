import { useCallback, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import {
  checkedKingSquare,
  DEFAULT_POSITION,
  gameStatus,
  moveNumberOf,
  replay,
  toMoveInput,
  tryMove,
  type MoveInput,
} from './game';

interface GameState {
  startFen: string;
  moves: MoveInput[];
  /** How many of `moves` are on the board. Less than moves.length while stepping back through the game. */
  cursor: number;
}

const freshGame = (startFen: string): GameState => ({ startFen, moves: [], cursor: 0 });

/**
 * A free game, analysis-board style: you can step back through the moves, and
 * playing a new move from an earlier position replaces everything after it.
 *
 * State is just the list of moves; positions are derived by replaying them.
 * Nothing mutable is handed out, so callers can't desync the game.
 * Changing `startFen` starts a new game from that position.
 */
export function useChessGame(startFen: string = DEFAULT_POSITION) {
  const [stored, setState] = useState<GameState>(() => freshGame(startFen));

  // A new start position means a new game. Resetting during render (rather
  // than in an effect) means the old moves are never replayed from the new FEN.
  let state = stored;
  if (stored.startFen !== startFen) {
    state = freshGame(startFen);
    setState(state);
  }

  const fullGame = useMemo(() => replay(state.startFen, state.moves), [state.startFen, state.moves]);
  const history = useMemo(() => fullGame.history({ verbose: true }), [fullGame]);
  const current = useMemo(
    () => replay(state.startFen, state.moves.slice(0, state.cursor)),
    [state.startFen, state.moves, state.cursor],
  );
  const fen = current.fen();

  const play = useCallback(
    (move: MoveInput): boolean => {
      const result = tryMove(new Chess(fen), move);
      if (!result) return false;
      const played = toMoveInput(result);
      setState((prev) => {
        // Only apply the move to the position it was checked against. A stale
        // caller (say, a drag that began before the position changed) is ignored
        // instead of corrupting the game.
        if (replay(prev.startFen, prev.moves.slice(0, prev.cursor)).fen() !== fen) return prev;
        const moves = [...prev.moves.slice(0, prev.cursor), played];
        return { ...prev, moves, cursor: moves.length };
      });
      return true;
    },
    [fen],
  );

  const goTo = useCallback((ply: number) => {
    setState((s) => ({ ...s, cursor: Math.max(0, Math.min(ply, s.moves.length)) }));
  }, []);

  /** Takes back the last move of the game. Only meaningful at the end of the game. */
  const undo = useCallback(() => {
    setState((s) => {
      if (s.moves.length === 0 || s.cursor !== s.moves.length) return s;
      const moves = s.moves.slice(0, -1);
      return { ...s, moves, cursor: moves.length };
    });
  }, []);

  const reset = useCallback(() => setState(freshGame(startFen)), [startFen]);

  const moveList = useMemo(
    () => history.map((m) => ({ san: m.san, color: m.color, moveNumber: moveNumberOf(m.before) })),
    [history],
  );

  return {
    fen,
    turn: current.turn(),
    status: gameStatus(current),
    checkSquare: checkedKingSquare(current),
    history,
    moveList,
    cursor: state.cursor,
    length: history.length,
    isAtEnd: state.cursor === history.length,
    lastMove: state.cursor > 0 ? history[state.cursor - 1] : undefined,
    pgn: () => fullGame.pgn(),
    play,
    goTo,
    undo,
    reset,
  };
}

export type ChessGame = ReturnType<typeof useChessGame>;
