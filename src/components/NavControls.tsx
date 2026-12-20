import { useEffect, useRef } from 'react';

interface NavControlsProps {
  cursor: number;
  length: number;
  onGoTo: (ply: number) => void;
  /**
   * Also step with ← and → anywhere on the page. Turn this on for at most one
   * board per page. (Home and End are left alone so they still scroll the page.)
   */
  keyboard?: boolean;
}

const IGNORE_KEYS_IN = 'input, textarea, select, [contenteditable="true"], [role="dialog"]';

/** First / back / forward / last buttons for stepping through moves. */
export function NavControls({ cursor, length, onGoTo, keyboard = false }: NavControlsProps) {
  // Read the latest values from a ref so the listener is registered once, not on every move.
  const latest = useRef({ cursor, length, onGoTo });
  useEffect(() => {
    latest.current = { cursor, length, onGoTo };
  });

  useEffect(() => {
    if (!keyboard) return;
    const onKey = (e: KeyboardEvent) => {
      // defaultPrevented: someone else (e.g. keyboard dragging of a piece) already handled it.
      if (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest(IGNORE_KEYS_IN)) return;
      const { cursor: c, length: n, onGoTo: go } = latest.current;
      const next = { ArrowLeft: c - 1, ArrowRight: c + 1 }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      go(Math.max(0, Math.min(next, n)));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [keyboard]);

  const atStart = cursor <= 0;
  const atEnd = cursor >= length;
  return (
    <div className="navcontrols" role="group" aria-label="Move navigation">
      <button type="button" className="btn btn--icon" onClick={() => onGoTo(0)} disabled={atStart} aria-label="First move" title="First move">
        <Icon path="M6 5v14M19 5l-9 7 9 7z" />
      </button>
      <button type="button" className="btn btn--icon" onClick={() => onGoTo(cursor - 1)} disabled={atStart} aria-label="Previous move" title="Back (←)">
        <Icon path="M16 5l-9 7 9 7z" />
      </button>
      <button type="button" className="btn btn--icon" onClick={() => onGoTo(cursor + 1)} disabled={atEnd} aria-label="Next move" title="Forward (→)">
        <Icon path="M8 5l9 7-9 7z" />
      </button>
      <button type="button" className="btn btn--icon" onClick={() => onGoTo(length)} disabled={atEnd} aria-label="Last move" title="Last move">
        <Icon path="M18 5v14M5 5l9 7-9 7z" />
      </button>
    </div>
  );
}

function Icon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <path d={path} fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}
