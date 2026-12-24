import { useEffect, useState } from 'react';
import { Chess } from 'chess.js';
import type { Annotation } from '../../chess/annotations';
import { tryMove, type Color, type MoveInput } from '../../chess/game';
import type { LineMove, ParsedLine } from '../../chess/pgn';

export type Mode = 'study' | 'practice';

export type Feedback =
  | { kind: 'correct'; ply: number }
  | { kind: 'shown'; ply: number }
  | { kind: 'wrong'; ply: number; square: string };

export const OPPONENT_DELAY_MS = 600;

/**
 * State for studying or practicing one line, separate from the board UI so it
 * can be tested on its own.
 *
 * Study: step freely through the line; every note is visible.
 * Practice: the opponent's moves play themselves after a short delay and you
 * find yours. A note is shown only after you play its move, so it can't give
 * the answer away.
 *
 * Use a fresh instance (a React `key`) per line. It starts in `initialMode`.
 */
export function useLineSession(
  line: ParsedLine,
  you: Color,
  initialMode: Mode = 'study',
  opponentDelayMs = OPPONENT_DELAY_MS,
) {
  const moves = line.moves;
  const [mode, setMode] = useState<Mode>(initialMode);
  const [cursor, setCursor] = useState(0);
  const [misses, setMisses] = useState<ReadonlySet<number>>(() => new Set());
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [hint, setHint] = useState(false);

  const fen = cursor === 0 ? line.startFen : moves[cursor - 1]!.fenAfter;
  const last: LineMove | undefined = cursor > 0 ? moves[cursor - 1] : undefined;
  const next: LineMove | undefined = moves[cursor];
  const practicing = mode === 'practice';
  const yourTurn = practicing && next !== undefined && next.color === you;
  const finished = practicing && next === undefined;

  // Practice: the opponent's moves play themselves. Only advances from the
  // ply it was scheduled for, so a stale timer can never skip a move.
  useEffect(() => {
    if (!practicing || !next || next.color === you) return;
    const from = next.ply - 1;
    const timer = setTimeout(() => setCursor((c) => (c === from ? c + 1 : c)), opponentDelayMs);
    return () => clearTimeout(timer);
  }, [practicing, next, you, opponentDelayMs]);

  const advanceFrom = (ply: number) => setCursor((c) => (c === ply - 1 ? c + 1 : c));
  const miss = (ply: number) => setMisses((prev) => new Set(prev).add(ply));

  const goTo = (ply: number) => {
    if (practicing) return;
    setCursor(Math.max(0, Math.min(ply, moves.length)));
  };

  const startPractice = () => {
    setMode('practice');
    setCursor(0);
    setMisses(new Set());
    setFeedback(null);
    setHint(false);
  };

  const stopPractice = () => {
    setMode('study');
    setFeedback(null);
    setHint(false);
  };

  /** Your move in practice. Returns true if it was the line's move. Illegal moves are ignored. */
  const playMove = (move: MoveInput): boolean => {
    if (!yourTurn || !next) return false;
    if (!tryMove(new Chess(fen), move)) return false;
    const correct =
      move.from === next.from && move.to === next.to && (move.promotion ?? null) === (next.promotion ?? null);
    if (correct) {
      setHint(false);
      setFeedback({ kind: 'correct', ply: next.ply });
      advanceFrom(next.ply);
      return true;
    }
    miss(next.ply);
    setFeedback({ kind: 'wrong', ply: next.ply, square: move.to });
    return false;
  };

  /** Highlights the piece to move. Counts as not getting it on the first try. */
  const showHint = () => {
    if (!yourTurn || !next) return;
    setHint(true);
    miss(next.ply);
  };

  const showMove = () => {
    if (!yourTurn || !next) return;
    miss(next.ply);
    setHint(false);
    setFeedback({ kind: 'shown', ply: next.ply });
    advanceFrom(next.ply);
  };

  let note: Annotation | undefined;
  if (!practicing) note = cursor === 0 ? line.intro : last?.note;
  else if (last && (last.color === you || finished)) note = last.note;

  const total = moves.filter((m) => m.color === you).length;
  const missed = [...misses].filter((ply) => moves[ply - 1]?.color === you).length;

  return {
    mode,
    practicing,
    cursor,
    fen,
    last,
    next,
    yourTurn,
    finished,
    feedback: feedback && (feedback.kind !== 'wrong' || feedback.ply === next?.ply) ? feedback : null,
    hint: yourTurn && hint,
    note,
    score: { firstTry: total - missed, total },
    goTo,
    startPractice,
    stopPractice,
    playMove,
    showHint,
    showMove,
  };
}

export type LineSession = ReturnType<typeof useLineSession>;
