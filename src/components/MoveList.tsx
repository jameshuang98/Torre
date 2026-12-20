import { useEffect, useRef } from 'react';
import type { Color } from '../chess/game';

export interface MoveListItem {
  san: string;
  color: Color;
  moveNumber: number;
  /** Move quality glyph, e.g. "?" or "!". */
  glyph?: string;
  /** Whether the move has a note, shown as a small dot. */
  hasNote?: boolean;
}

export interface MoveListProps {
  moves: readonly MoveListItem[];
  /** Number of moves currently on the board (0 = start position). */
  cursor: number;
  onSelect: (ply: number) => void;
  /** False renders plain text instead of buttons (e.g. during practice). */
  interactive?: boolean;
  emptyText?: string;
}

interface Row {
  number: number;
  white?: number;
  black?: number;
}

/** Builds rows by move number, so lines that start with Black to move read "12... Nf6". */
function toRows(moves: readonly MoveListItem[]): Row[] {
  const rows: Row[] = [];
  moves.forEach((move, index) => {
    const ply = index + 1;
    const last = rows[rows.length - 1];
    if (move.color === 'w') rows.push({ number: move.moveNumber, white: ply });
    else if (last && last.number === move.moveNumber && last.black === undefined) last.black = ply;
    else rows.push({ number: move.moveNumber, black: ply });
  });
  return rows;
}

/** Two-column move list (1. e4 e5 / 2. Nf3 Nc6 ...). Click a move to jump to it. */
export function MoveList({ moves, cursor, onSelect, interactive = true, emptyText = 'No moves yet.' }: MoveListProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const activeRef = useRef<HTMLElement | null>(null);
  const setActive = (el: HTMLElement | null) => {
    activeRef.current = el;
  };

  // Keep the current move in view by scrolling only this list, never the page.
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const active = activeRef.current;
    if (!active) {
      if (cursor === 0) box.scrollTop = 0;
      return;
    }
    const boxRect = box.getBoundingClientRect();
    const rect = active.getBoundingClientRect();
    if (rect.top < boxRect.top) box.scrollTop -= boxRect.top - rect.top;
    else if (rect.bottom > boxRect.bottom) box.scrollTop += rect.bottom - boxRect.bottom;
  }, [cursor]);

  const cell = (ply: number | undefined, placeholder: string) => {
    const move = ply === undefined ? undefined : moves[ply - 1];
    if (ply === undefined || !move) return <span className="movelist__move movelist__move--empty">{placeholder}</span>;
    const active = ply === cursor;
    const content = (
      <>
        {move.san}
        {move.glyph ? <span className={`glyph glyph--${glyphTone(move.glyph)}`}>{move.glyph}</span> : null}
        {move.hasNote ? (
          <>
            <span className="movelist__note" aria-hidden="true" />
            <span className="visually-hidden">(has a note)</span>
          </>
        ) : null}
      </>
    );
    const className = `movelist__move${active ? ' is-active' : ''}`;
    if (!interactive) {
      return (
        <span ref={active ? setActive : undefined} className={`${className} movelist__move--static`}>
          {content}
        </span>
      );
    }
    return (
      <button
        type="button"
        ref={active ? setActive : undefined}
        className={className}
        aria-current={active ? 'step' : undefined}
        onClick={() => onSelect(ply)}
      >
        {content}
      </button>
    );
  };

  return (
    <div className="movelist" ref={boxRef}>
      {moves.length === 0 ? (
        <p className="movelist__empty">{emptyText}</p>
      ) : (
        <ol className="movelist__rows">
          {toRows(moves).map((row) => (
            <li key={`${row.number}-${row.white ?? row.black}`} className="movelist__row">
              <span className="movelist__number">{row.number}.</span>
              {cell(row.white, '…')}
              {cell(row.black, '')}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function glyphTone(glyph: string): 'good' | 'bad' | 'interesting' {
  if (glyph === '!' || glyph === '!!') return 'good';
  if (glyph === '?' || glyph === '??') return 'bad';
  return 'interesting';
}
