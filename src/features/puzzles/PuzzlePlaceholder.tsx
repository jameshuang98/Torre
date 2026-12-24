import type { ReactNode } from 'react';
import { Board } from '../../components/Board';

const EMPTY_BOARD = '8/8/8/8/8/8/8/8 w - - 0 1';

export type PlaceholderStatus = { kind: 'loading' } | { kind: 'none' } | { kind: 'error'; message: string };

interface PuzzlePlaceholderProps {
  status: PlaceholderStatus;
  /** What to say when no puzzle fits. */
  noneText: string;
  onRetry: () => void;
  /** Shown under the status, e.g. the filters. */
  children?: ReactNode;
}

/** An empty board with the reason there's no puzzle on it. */
export function PuzzlePlaceholder({ status, noneText, onRetry, children }: PuzzlePlaceholderProps) {
  return (
    <div className="study puzzle">
      <section className="study__board" aria-label="Chessboard">
        <Board id="puzzle-placeholder" fen={EMPTY_BOARD} />
      </section>
      <aside className="study__panel panel">
        <StatusText status={status} noneText={noneText} onRetry={onRetry} />
        {children}
      </aside>
    </div>
  );
}

function StatusText({ status, noneText, onRetry }: Omit<PuzzlePlaceholderProps, 'children'>) {
  if (status.kind === 'error') {
    return (
      <div className="panel__header" role="alert">
        <p className="eyebrow">Puzzles</p>
        <h2 className="panel__subtitle">Couldn’t load the puzzles</h2>
        <p className="practice-detail practice-detail--bad">{status.message}</p>
        <div className="panel__actions">
          <button type="button" className="btn btn--primary" onClick={onRetry}>
            Try again
          </button>
        </div>
      </div>
    );
  }
  if (status.kind === 'none') {
    return (
      <div className="panel__header" role="status">
        <p className="eyebrow">Puzzles</p>
        <h2 className="panel__subtitle">No puzzles here</h2>
        <p className="practice-detail">{noneText}</p>
      </div>
    );
  }
  return (
    <div className="panel__header" role="status">
      <p className="eyebrow">Puzzles</p>
      <h2 className="panel__subtitle">Loading puzzles…</h2>
    </div>
  );
}
