import { useLayoutEffect, useMemo, useRef, type CSSProperties, type ReactNode } from 'react';
import { Chessboard, type Arrow } from 'react-chessboard';

export type Orientation = 'white' | 'black';

export interface BoardProps {
  /** Unique per board on a page; react-chessboard uses it in DOM ids. */
  id: string;
  fen: string;
  orientation?: Orientation;
  arrows?: Arrow[];
  squareStyles?: Record<string, CSSProperties>;
  /** pieceType looks like "wP" or "bK". Without this, no piece can be dragged. */
  canDragPiece?: (square: string, pieceType: string) => boolean;
  onPieceDrag?: (square: string) => void;
  /** Return true to accept the move, false to snap the piece back. */
  onPieceDrop?: (from: string, to: string) => boolean;
  onSquareClick?: (square: string) => void;
  /** The file letters and rank numbers. Off for a small picture of a position. */
  showNotation?: boolean;
  /** Rendered over the board, e.g. the promotion picker. */
  overlay?: ReactNode;
}

type Handlers = Pick<BoardProps, 'canDragPiece' | 'onPieceDrag' | 'onPieceDrop' | 'onSquareClick'>;

const LIGHT: CSSProperties = { backgroundColor: 'var(--sq-light)' };
const DARK: CSSProperties = { backgroundColor: 'var(--sq-dark)' };
const NO_ARROWS: Arrow[] = [];
const NO_STYLES: Record<string, CSSProperties> = {};

/**
 * Torre's board: react-chessboard with the app's colors and a simpler event API.
 *
 * react-chessboard caches some handlers between renders (the drop handler is
 * only refreshed when a drag starts), so the board always calls the latest
 * props through a ref instead of passing them straight through.
 */
export function Board({ id, fen, orientation = 'white', arrows, squareStyles, showNotation = true, overlay, ...handlers }: BoardProps) {
  const latest = useRef<Handlers>(handlers);
  useLayoutEffect(() => {
    latest.current = handlers;
  });

  // react-chessboard builds CSS selectors from the id, so keep it selector-safe.
  const safeId = `torre-${id.replace(/[^\w-]/g, '_')}`;

  const events = useMemo(
    () => ({
      canDragPiece: ({ piece, square }: { piece: { pieceType: string }; square: string | null }) =>
        square !== null && (latest.current.canDragPiece?.(square, piece.pieceType) ?? false),
      onPieceDrag: ({ square }: { square: string | null }) => {
        if (square !== null) latest.current.onPieceDrag?.(square);
      },
      onPieceDrop: ({ sourceSquare, targetSquare }: { sourceSquare: string; targetSquare: string | null }) =>
        targetSquare !== null && (latest.current.onPieceDrop?.(sourceSquare, targetSquare) ?? false),
      onSquareClick: ({ square }: { square: string }) => latest.current.onSquareClick?.(square),
    }),
    [],
  );

  return (
    <div className="board">
      <Chessboard
        options={{
          id: safeId,
          position: fen,
          boardOrientation: orientation,
          arrows: arrows ?? NO_ARROWS,
          squareStyles: squareStyles ?? NO_STYLES,
          lightSquareStyle: LIGHT,
          darkSquareStyle: DARK,
          showNotation,
          allowDragging: true,
          allowDrawingArrows: true,
          // A tap that wobbles a pixel or two should still count as a tap, not a drag.
          dragActivationDistance: 4,
          animationDurationInMs: 160,
          ...events,
        }}
      />
      {overlay}
    </div>
  );
}
