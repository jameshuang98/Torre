import { useEffect, useState } from 'react';
import { Chess } from 'chess.js';
import type { Annotation } from '../chess/annotations';
import { tryMove, type Color, type MoveInput } from '../chess/game';
import type { LineMove, ParsedLine } from '../chess/pgn';

export type Mode = 'study' | 'practice';

export type Feedback =
  | { kind: 'correct'; ply: number }
  | { kind: 'shown'; ply: number }
  | { kind: 'wrong'; ply: number; square: string };

export const OPPONENT_DELAY_MS = 600;

interface LineSessionOptions {
  /** What it starts in. */
  mode?: Mode;
  /** Other right moves in place of the line's last one, which is yours (an opening review can have several). */
  alternatives?: readonly LineMove[];
  /** Your first wrong move, hint or shown move on each move of the line. */
  onMiss?: () => void;
}

/**
 * State for studying or practicing one line, separate from the board UI so it
 * can be tested on its own.
 *
 * Study: step freely through the line; every note is visible.
 * Practice: the opponent's moves play themselves after a short delay and you
 * find yours. A note is shown only after you play its move, so it can't give
 * the answer away.
 *
 * Use a fresh instance (a React `key`) per line.
 */
export function useLineSession(
  line: ParsedLine,
  you: Color,
  { mode: initialMode = 'study', alternatives = [], onMiss }: LineSessionOptions = {},
) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [cursor, setCursor] = useState(0);
  /** The right move that stands in for the line's last one. */
  const [lastMove, setLastMove] = useState<LineMove | null>(null);
  const moves = lastMove ? [...line.moves.slice(0, -1), lastMove] : line.moves;
  const [misses, setMisses] = useState<ReadonlySet<number>>(() => new Set());
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [hint, setHint] = useState(false);

  const fen = cursor === 0 ? line.startFen : moves[cursor - 1]!.fenAfter;
  const last: LineMove | undefined = cursor > 0 ? moves[cursor - 1] : undefined;
  const next: LineMove | undefined = moves[cursor];
  const practicing = mode === 'practice';
  const yourTurn = practicing && next !== undefined && next.color === you;
  const finished = practicing && next === undefined;
  /** Every move of yours is played. The opponent's last reply may still be on its way. */
  const answered = practicing && !moves.slice(cursor).some((m) => m.color === you);

  // Practice: the opponent's moves play themselves. Only advances from the
  // ply it was scheduled for, so a stale timer can never skip a move.
  useEffect(() => {
    if (!practicing || !next || next.color === you) return;
    const from = next.ply - 1;
    const timer = setTimeout(() => setCursor((c) => (c === from ? c + 1 : c)), OPPONENT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [practicing, next, you]);

  const advanceFrom = (ply: number) => setCursor((c) => (c === ply - 1 ? c + 1 : c));
  const miss = (ply: number) => {
    if (misses.has(ply)) return;
    setMisses(new Set(misses).add(ply));
    onMiss?.();
  };

  const goTo = (ply: number) => {
    if (practicing) return;
    setCursor(Math.max(0, Math.min(ply, moves.length)));
  };

  const startPractice = () => {
    setMode('practice');
    setCursor(0);
    setLastMove(null);
    setMisses(new Set());
    setFeedback(null);
    setHint(false);
  };

  const stopPractice = () => {
    setMode('study');
    setFeedback(null);
    setHint(false);
  };

  /** Your move in practice. Returns true if it was a right move. Illegal moves are ignored. */
  const playMove = (move: MoveInput): boolean => {
    if (!yourTurn || !next) return false;
    if (!tryMove(new Chess(fen), move)) return false;
    const right = next === moves.at(-1) ? [next, ...alternatives] : [next];
    const played = right.find(
      (m) => move.from === m.from && move.to === m.to && (move.promotion ?? null) === (m.promotion ?? null),
    );
    if (played) {
      if (played !== next) setLastMove(played);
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

  /** After the end: puts another of the right moves on the board in place of yours. */
  const showInstead = (move: LineMove) => {
    if (finished) setLastMove(move);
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
    answered,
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
    showInstead,
  };
}

export type LineSession = ReturnType<typeof useLineSession>;
