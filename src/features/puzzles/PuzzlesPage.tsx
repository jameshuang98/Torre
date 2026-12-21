import { useCallback, useEffect, useRef, useState } from 'react';
import { Board } from '../../components/Board';
import type { PuzzleLine } from '../../puzzles/line';
import { puzzleLoader, type PuzzleLoader } from '../../puzzles/loader';
import { nextPuzzle } from '../../puzzles/next';
import { isProvisional } from '../../puzzles/rating';
import { recentIds } from '../../puzzles/stats';
import {
  getPuzzleProgress,
  recordAttempt,
  setPuzzlePrefs,
  usePuzzleProgress,
  type Attempt,
  type PuzzlePrefs,
} from '../../puzzles/store';
import type { PuzzleManifest } from '../../puzzles/types';
import type { PuzzleResult } from '../../puzzles/usePuzzleSession';
import { PuzzleControls } from './PuzzleControls';
import { PuzzleStats } from './PuzzleStats';
import { PuzzleTrainer } from './PuzzleTrainer';

const EMPTY_BOARD = '8/8/8/8/8/8/8/8 w - - 0 1';

interface Current {
  key: number;
  line: PuzzleLine;
  repeat: boolean;
  /** Came from "Next puzzle": focus it when it appears. Never on the first load. */
  focus: boolean;
}

type Status = { kind: 'loading' } | { kind: 'ready' } | { kind: 'none' } | { kind: 'error'; message: string };

/** The puzzle trainer: rated puzzles near your rating, one after another. */
export default function PuzzlesPage({ loader = puzzleLoader }: { loader?: PuzzleLoader }) {
  const progress = usePuzzleProgress();
  const [manifest, setManifest] = useState<PuzzleManifest | null>(null);
  const [current, setCurrent] = useState<Current | null>(null);
  const [status, setStatus] = useState<Status>({ kind: 'loading' });
  const [loadingNext, setLoadingNext] = useState(false);
  const [saved, setSaved] = useState<{ key: number; attempt: Attempt } | null>(null);
  // Puzzles shown during this visit, most recent first, so a skipped one doesn't come straight back.
  const shown = useRef<string[]>([]);
  const request = useRef(0);
  const nextKey = useRef(0);

  /** Finds the next puzzle. State changes only in the promise callbacks, and only for the latest request. */
  const loadNext = useCallback(
    (prefs: PuzzlePrefs, focus = false) => {
      const id = ++request.current;
      const { rating, history } = getPuzzleProgress();
      const recent = [...shown.current, ...recentIds(history)];
      nextPuzzle(loader, { rating: rating.rating, difficulty: prefs.difficulty, theme: prefs.theme, recent }).then(
        ({ manifest: data, line, repeat }) => {
          if (id !== request.current) return;
          setManifest(data);
          setLoadingNext(false);
          if (!line) {
            setStatus({ kind: 'none' });
            setCurrent(null);
            return;
          }
          shown.current = [line.puzzle.id, ...shown.current].slice(0, 500);
          setCurrent({ key: nextKey.current++, line, repeat, focus });
          setStatus({ kind: 'ready' });
        },
        (error: unknown) => {
          if (id !== request.current) return;
          setLoadingNext(false);
          setStatus({ kind: 'error', message: error instanceof Error ? error.message : String(error) });
          // If only a band file failed, the manifest is in, so the settings can still be changed.
          loader.manifest().then(
            (data) => {
              if (id === request.current) setManifest(data);
            },
            () => {},
          );
        },
      );
    },
    [loader],
  );

  useEffect(() => {
    loadNext(getPuzzleProgress().prefs);
    // Ignore any request still running when the page goes away.
    const requests = request;
    return () => void ++requests.current;
  }, [loadNext]);

  const next = (focus = false) => {
    setLoadingNext(true);
    loadNext(getPuzzleProgress().prefs, focus);
  };

  const tryAgain = () => {
    setStatus({ kind: 'loading' });
    next();
  };

  /** Saves new settings; `now` swaps in a matching puzzle at once (when the current one isn't under way). */
  const changePrefs = (patch: Partial<PuzzlePrefs>, now: boolean) => {
    setPuzzlePrefs(patch);
    if (now) next();
  };

  const controls = (touched: boolean) =>
    manifest ? (
      <PuzzleControls
        prefs={progress.prefs}
        themeCounts={manifest.themes}
        total={manifest.total}
        onChange={(patch) => changePrefs(patch, !touched)}
        note={touched ? 'Changes apply from the next puzzle.' : undefined}
      />
    ) : null;

  const onResult = (key: number, line: PuzzleLine) => (result: PuzzleResult) => {
    const attempt = recordAttempt({
      id: line.puzzle.id,
      solved: result.solved,
      puzzleRating: line.puzzle.rating,
      themes: line.puzzle.themes,
      ms: result.ms,
    });
    setSaved({ key, attempt });
  };

  // nextPuzzle ignores a saved theme the data has no puzzles for.
  const savedTheme = progress.prefs.theme;
  const themeInUse = savedTheme && (manifest?.themes[savedTheme] ?? 0) > 0 ? savedTheme : null;

  let body;
  if (status.kind === 'ready' && current) {
    body = (
      <PuzzleTrainer
        key={current.key}
        line={current.line}
        attempt={saved?.key === current.key ? saved.attempt : null}
        onResult={onResult(current.key, current.line)}
        onNext={() => next(true)}
        loadingNext={loadingNext}
        repeat={current.repeat}
        provisional={isProvisional(progress.rating)}
        autoFocus={current.focus}
        renderControls={controls}
      />
    );
  } else {
    body = (
      <div className="study puzzle">
        <section className="study__board" aria-label="Chessboard">
          <Board id="puzzle-placeholder" fen={EMPTY_BOARD} />
        </section>
        <aside className="study__panel panel">
          <PlaceholderStatus status={status} theme={themeInUse} onRetry={tryAgain} />
          {controls(false)}
        </aside>
      </div>
    );
  }

  return (
    <div className="page puzzles">
      <header className="puzzles__header">
        <h1 className="visually-hidden">Puzzles</h1>
        <PuzzleStats progress={progress} />
      </header>
      {body}
      <p className="hint puzzles__credit">
        Puzzles from the{' '}
        <a href="https://database.lichess.org/#puzzles" target="_blank" rel="noreferrer">
          Lichess puzzle database
        </a>{' '}
        (CC0).
      </p>
    </div>
  );
}

function PlaceholderStatus({ status, theme, onRetry }: { status: Status; theme: string | null; onRetry: () => void }) {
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
        <p className="practice-detail">
          {theme
            ? 'There are no puzzles with this theme near your rating. Pick another theme or difficulty.'
            : 'There are no puzzles near your rating in the puzzle data. Try another difficulty.'}
        </p>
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
