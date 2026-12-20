import { useEffect, useRef } from 'react';
import type { Color, PromotionPiece } from '../chess/game';

const PIECES: { piece: PromotionPiece; name: string; white: string; black: string }[] = [
  { piece: 'q', name: 'Queen', white: '♕', black: '♛' },
  { piece: 'r', name: 'Rook', white: '♖', black: '♜' },
  { piece: 'b', name: 'Bishop', white: '♗', black: '♝' },
  { piece: 'n', name: 'Knight', white: '♘', black: '♞' },
];

interface PromotionPickerProps {
  color: Color;
  onPick: (piece: PromotionPiece) => void;
  onCancel: () => void;
}

/** Shown over the board when a pawn reaches the last rank. Keeps focus inside until closed. */
export function PromotionPicker({ color, onPick, onCancel }: PromotionPickerProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const onCancelRef = useRef(onCancel);
  useEffect(() => {
    onCancelRef.current = onCancel;
  });

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.querySelector<HTMLButtonElement>('button')?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancelRef.current();
      } else if (e.key === 'Tab') {
        const buttons = [...(dialogRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, []);

  return (
    <div className="board-overlay">
      <div ref={dialogRef} className="promotion" role="dialog" aria-modal="true" aria-labelledby="promotion-title">
        <p id="promotion-title" className="promotion__title">
          Promote to
        </p>
        <div className="promotion__choices">
          {PIECES.map(({ piece, name, white, black }) => (
            <button
              key={piece}
              type="button"
              className="promotion__piece"
              title={name}
              aria-label={name}
              onClick={() => onPick(piece)}
            >
              {color === 'w' ? white : black}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn--ghost btn--small" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
