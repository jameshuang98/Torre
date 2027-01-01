import { useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { tryMove, type MoveInput } from '../chess/game';
import { plyFrom, sameMove, type PuzzlePly, type SolvableLine } from './line';

/** The opponent's setup move plays itself after this long. */
export const FIRST_MOVE_DELAY_MS = 500;
/** And each reply to a correct move after this long. */
export const REPLY_DELAY_MS = 400;

/**
 * rated: your one attempt, which counts. It changes your rating, unless the puzzle is from one of your games.
 * practice: a retry; wrong moves just snap back, and nothing is rated.
 * solution: stepping through the solution.
 */
export type SessionMode = 'rated' | 'practice' | 'solution';

export type FailReason = 'wrong' | 'hint';

/** How the rated attempt went. Settled once, on the first mistake, hint or solve. */
export type PuzzleOutcome = { solved: true } | { solved: false; reason: FailReason };

export interface PuzzleResult {
  solved: boolean;
  reason: 'solved' | FailReason;
  /** From your first turn to the result. */
  ms: number;
}

export type Feedback =
  | { kind: 'correct' }
  | { kind: 'wrong'; square: string; san: string }
  /** `alternative`: a mate other than the stored solution's move. */
  | { kind: 'solved'; alternative: boolean };

export interface PuzzleSessionOptions {
  /** Called once per puzzle, when the rated attempt is settled. */
  onResult?: (result: PuzzleResult) => void;
  firstMoveDelayMs?: number;
  replyDelayMs?: number;
}

interface RunState {
  mode: SessionMode;
  /** Bumped by retry and view solution, so a timer from an earlier run never applies. */
  run: number;
  /** How many plies of the line are on the board. */
  cursor: number;
  /** The current run is over (solved, or failed in rated mode). */
  ended: boolean;
  /** The cursor a hint was given at. */
  hintAt: number | null;
  feedback: Feedback | null;
  /** A rated wrong move, left on the board so you can see what happened. */
  wrong: PuzzlePly | null;
  /** A mating move that isn't the stored solution's, shown in place of it. */
  alternative: PuzzlePly | null;
}

const START: RunState = {
  mode: 'rated',
  run: 0,
  cursor: 0,
  ended: false,
  hintAt: null,
  feedback: null,
  wrong: null,
  alternative: null,
};

/**
 * Solving one puzzle, separate from the board UI so it can be tested on its own.
 * Give the component a `key` per puzzle: all state starts fresh.
 *
 * The opponent's setup move plays itself, then you find each solution move;
 * after a correct one the opponent replies. Rated mode is Lichess-style: one
 * wrong move or a hint fails the puzzle. A checkmate always solves it, even if
 * it isn't the stored move. Afterwards you can retry for practice or step
 * through the solution. The rating is settled once (`onResult`), never by a retry.
 */
export function usePuzzleSession(line: SolvableLine, options: PuzzleSessionOptions = {}) {
  const { onResult, firstMoveDelayMs = FIRST_MOVE_DELAY_MS, replyDelayMs = REPLY_DELAY_MS } = options;
  const { plies, you } = line;
  const [state, setState] = useState<RunState>(START);
  const [outcome, setOutcome] = useState<PuzzleOutcome | null>(null);
  // Refs, not state, so two clicks in one frame can't report twice.
  const reported = useRef(false);
  const startedAt = useRef<number | null>(null);

  const { mode, run, cursor, ended, hintAt, feedback, wrong, alternative } = state;
  const next: PuzzlePly | undefined = plies[cursor];
  const solution = mode === 'solution';
  const opponentToMove = !solution && !ended && next !== undefined && !next.byPlayer;
  const yourTurn = !solution && !ended && next !== undefined && next.byPlayer;

  // The opponent's moves play themselves. Each timer only advances from the
  // ply and run it was set for, so a stale one can never skip a move.
  useEffect(() => {
    if (!opponentToMove) return;
    const from = cursor;
    const timer = setTimeout(
      () => {
        if (from === 0) startedAt.current ??= Date.now();
        setState((s) =>
          s.run === run && s.cursor === from && s.mode !== 'solution'
            ? { ...s, cursor: from + 1, feedback: null }
            : s,
        );
      },
      from === 0 ? firstMoveDelayMs : replyDelayMs,
    );
    return () => clearTimeout(timer);
  }, [opponentToMove, cursor, run, firstMoveDelayMs, replyDelayMs]);

  const settle = (result: PuzzleOutcome) => {
    if (reported.current) return;
    reported.current = true;
    setOutcome(result);
    const ms = startedAt.current === null ? 0 : Date.now() - startedAt.current;
    onResult?.({ solved: result.solved, reason: result.solved ? 'solved' : result.reason, ms });
  };

  const fenAt = (ply: number) => (ply === 0 ? plies[0]!.fenBefore : plies[ply - 1]!.fenAfter);
  const fen = wrong?.fenAfter ?? alternative?.fenAfter ?? fenAt(cursor);

  /** Your move. Returns true if the piece should stay where you put it. Illegal moves are ignored. */
  const playMove = (move: MoveInput): boolean => {
    if (!yourTurn || !next) return false;
    const chess = new Chess(fen);
    if (!tryMove(chess, move)) return false;
    const correct = sameMove(move, next.move);
    const mate = chess.isCheckmate();

    if (correct || mate) {
      const last = mate || cursor === plies.length - 1;
      const alt = correct ? null : plyFrom(fen, move, next.index);
      setState((s) => ({
        ...s,
        cursor: alt ? s.cursor : s.cursor + 1,
        alternative: alt,
        ended: last,
        hintAt: null,
        feedback: last ? { kind: 'solved', alternative: alt !== null } : { kind: 'correct' },
      }));
      if (last && mode === 'rated') settle({ solved: true });
      return true;
    }

    const played = plyFrom(fen, move, next.index)!;
    if (mode === 'practice') {
      setState((s) => ({ ...s, feedback: { kind: 'wrong', square: move.to, san: played.san } }));
      return false; // snap back and try again
    }
    setState((s) => ({ ...s, ended: true, wrong: played, feedback: { kind: 'wrong', square: move.to, san: played.san } }));
    settle({ solved: false, reason: 'wrong' });
    return true; // leave the wrong move on the board
  };

  /** Highlights the piece to move. In rated mode this fails the puzzle. */
  const showHint = () => {
    if (!yourTurn) return;
    if (mode === 'rated') settle({ solved: false, reason: 'hint' });
    setState((s) => ({ ...s, hintAt: s.cursor, feedback: null }));
  };

  /** Plays the puzzle again from the start, for practice. Only once the rating is settled. */
  const retry = () => {
    if (!reported.current) return;
    setState((s) => ({ ...START, mode: 'practice', run: s.run + 1 }));
  };

  /** Steps through the solution, starting where you went wrong. Only once the rating is settled. */
  const viewSolution = () => {
    if (!reported.current) return;
    setState((s) => ({ ...START, mode: 'solution', run: s.run + 1, cursor: s.wrong ? s.wrong.index : 1 }));
  };

  /** Solution mode: show the position after `ply` moves. */
  const goTo = (ply: number) => {
    if (!solution) return;
    setState((s) => ({ ...s, cursor: Math.max(0, Math.min(ply, plies.length)) }));
  };

  const lastPly: PuzzlePly | undefined = wrong ?? alternative ?? (cursor > 0 ? plies[cursor - 1] : undefined);
  const yourPlies = plies.filter((p) => p.byPlayer).length;
  const found = plies.slice(0, cursor).filter((p) => p.byPlayer).length + (alternative ? 1 : 0);

  return {
    you,
    mode,
    fen,
    cursor,
    length: plies.length,
    yourTurn,
    opponentToMove,
    ended,
    outcome,
    /** True once you've moved or taken a hint, i.e. the puzzle is under way. */
    touched: outcome !== null || cursor > 1 || mode !== 'rated',
    feedback,
    /** The last move on the board (the opponent's, yours, or your wrong one). */
    lastPly,
    wrong,
    hintSquare: yourTurn && hintAt === cursor && next ? next.move.from : null,
    /** Solution mode: the move that comes next, to draw as an arrow. */
    solutionNext: solution ? next : undefined,
    progress: { found, total: yourPlies },
    playMove,
    showHint,
    retry,
    viewSolution,
    goTo,
  };
}

export type PuzzleSession = ReturnType<typeof usePuzzleSession>;
