import { useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { isSquare, legalTargetSquares, needsPromotion, type MoveInput, type PromotionPiece } from './game';
import { MARK, type SquareMark } from './squareStyles';

interface UseMoveInputOptions {
  /** The position the player is moving in. */
  fen: string;
  /** When false, the board ignores clicks and drags. */
  enabled: boolean;
  /** Called with a legal move. Return true if it was accepted. */
  onMove: (move: MoveInput) => boolean;
}

interface Pending {
  from: string;
  to: string;
}

/**
 * Click-to-move, drag-and-drop and the promotion picker, shared by every board
 * where the player makes moves. Any selection or pending promotion is cleared
 * as soon as the position changes or input is disabled.
 */
export function useMoveInput({ fen, enabled, onMove }: UseMoveInputOptions) {
  const chess = useMemo(() => new Chess(fen), [fen]);
  const [selected, setSelected] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [seen, setSeen] = useState({ fen, enabled });

  // Reset during render when the position or `enabled` changes, so a stale
  // selection or promotion picker can never reappear later.
  if (seen.fen !== fen || seen.enabled !== enabled) {
    setSeen({ fen, enabled });
    if (selected !== null) setSelected(null);
    if (pending !== null) setPending(null);
  }

  const isOwnPiece = (square: string) => {
    const piece = isSquare(square) ? chess.get(square) : undefined;
    return piece !== undefined && piece.color === chess.turn();
  };

  const attempt = (from: string, to: string): boolean => {
    setSelected(null);
    if (needsPromotion(chess, from, to)) {
      setPending({ from, to });
      return false; // snap back; the move is played once a piece is picked
    }
    return onMove({ from, to });
  };

  const targets = selected ? legalTargetSquares(chess, selected) : [];

  const onSquareClick = (square: string) => {
    if (!enabled || pending) return;
    if (selected && targets.some((t) => t.square === square)) {
      attempt(selected, square);
      return;
    }
    setSelected(isOwnPiece(square) && selected !== square ? square : null);
  };

  /** Selecting on drag start shows the legal-move dots while dragging. */
  const onPieceDrag = (square: string) => {
    if (enabled && !pending && isOwnPiece(square)) setSelected(square);
  };

  const onPieceDrop = (from: string, to: string): boolean => {
    if (!enabled || pending) return false;
    if (from === to) return false; // dropped back where it started: keep it selected
    if (!legalTargetSquares(chess, from).some((t) => t.square === to)) {
      setSelected(null); // a slip of the hand, not a move
      return false;
    }
    return attempt(from, to);
  };

  const canDragPiece = (_square: string, pieceType: string): boolean =>
    enabled && !pending && pieceType.startsWith(chess.turn());

  const choosePromotion = (piece: PromotionPiece) => {
    if (!pending) return;
    setPending(null);
    onMove({ from: pending.from, to: pending.to, promotion: piece });
  };

  const cancelPromotion = () => setPending(null);

  const marks: SquareMark[] = [];
  if (selected) {
    marks.push({ square: selected, layer: MARK.selected });
    for (const target of targets) {
      marks.push({ square: target.square, layer: target.capture ? MARK.legalCapture : MARK.legalDot });
    }
  }

  return {
    marks,
    pendingPromotion: pending,
    turn: chess.turn(),
    onSquareClick,
    onPieceDrag,
    onPieceDrop,
    canDragPiece,
    choosePromotion,
    cancelPromotion,
  };
}
