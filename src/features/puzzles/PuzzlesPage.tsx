import { useCallback, useEffect, useRef, useState } from 'react';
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
import { lichessPage, type PuzzleManifest } from '../../puzzles/types';
import type { PuzzleResult } from '../../puzzles/usePuzzleSession';
import { PuzzleControls } from './PuzzleControls';
import { PuzzlePlaceholder, type PlaceholderStatus } from './PuzzlePlaceholder';
import { PuzzleStats } from './PuzzleStats';
import { PuzzleTrainer, RatedOutcome } from './PuzzleTrainer';

interface Current {
  key: number;
  line: PuzzleLine;
  repeat: boolean;
  /** Came from "Next puzzle": focus it when it appears. Never on the first load. */
  focus: boolean;
}

type Status = PlaceholderStatus | { kind: 'ready' };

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

  const attempt = saved?.key === current?.key ? saved?.attempt : undefined;
  let body;
  if (status.kind === 'ready' && current) {
    body = (
      <PuzzleTrainer
        key={current.key}
        line={current.line}
        source={lichessPage(current.line.puzzle.id)}
        outcome={
          attempt ? <RatedOutcome puzzle={current.line.puzzle} attempt={attempt} provisional={isProvisional(progress.rating)} /> : null
        }
        onResult={onResult(current.key, current.line)}
        onNext={() => next(true)}
        loadingNext={loadingNext}
        repeat={current.repeat}
        autoFocus={current.focus}
        renderControls={controls}
      />
    );
  } else {
    const none = themeInUse
      ? 'There are no puzzles with this theme near your rating. Pick another theme or difficulty.'
      : 'There are no puzzles near your rating in the puzzle data. Try another difficulty.';
    body = (
      <PuzzlePlaceholder status={status.kind === 'ready' ? { kind: 'loading' } : status} noneText={none} onRetry={tryAgain}>
        {controls(false)}
      </PuzzlePlaceholder>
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
