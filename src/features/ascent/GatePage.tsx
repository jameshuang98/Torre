import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { FLOORS, floorAt, type Floor } from '../../ascent/floors';
import {
  asIfLeft,
  getAscentProgress,
  openPuzzle,
  runState,
  settleLeftPuzzle,
  settlePuzzle,
  startRun,
  useAscentProgress,
  type AscentProgress,
  type GateRun,
  type RunState,
} from '../../ascent/store';
import type { PuzzleLine } from '../../puzzles/line';
import { puzzleLoader, type PuzzleLoader } from '../../puzzles/loader';
import { nextPuzzle } from '../../puzzles/next';
import { isProvisional } from '../../puzzles/rating';
import { recentIds } from '../../puzzles/stats';
import { getPuzzleProgress, usePuzzleProgress, type Attempt } from '../../puzzles/store';
import { PuzzlePlaceholder, type PlaceholderStatus } from '../puzzles/PuzzlePlaceholder';
import { PuzzleTrainer } from '../puzzles/PuzzleTrainer';
import { FloorHeader, FloorPage } from './FloorPage';
import { CheckIcon, CrossIcon } from './icons';

/** A floor's gate: its puzzles, one after another, with only a few misses allowed. */
export default function GatePage({ loader = puzzleLoader }: { loader?: PuzzleLoader }) {
  return <FloorPage>{(floor) => <Gate key={floor.number} floor={floor} loader={loader} />}</FloorPage>;
}

/** What's on the page: the run as it stands (idle), a puzzle, or the reason there's none. */
type View =
  | { kind: 'idle'; focus: boolean }
  | PlaceholderStatus
  | {
      kind: 'puzzle';
      /** Different for every puzzle dealt, even if one comes round again. */
      key: number;
      line: PuzzleLine;
      repeat: boolean;
      /** The saved attempt, once this page has settled the puzzle. */
      attempt: Attempt | null;
      loadingNext: boolean;
    };

const LEFT_NOTE = 'You left a puzzle on the board, so it counts as a miss.';

function Gate({ floor, loader }: { floor: Floor; loader: PuzzleLoader }) {
  const saved = useAscentProgress();
  const { rating } = usePuzzleProgress();
  const [view, setView] = useState<View>({ kind: 'idle', focus: false });
  // Read before the effect below settles it, to explain the extra miss.
  const [cameBack, setCameBack] = useState(() => getAscentProgress().run?.open != null);
  const request = useRef(0);
  /** The puzzle this page put on the board. */
  const dealt = useRef<string | null>(null);

  // A puzzle still open was left by closing or refreshing the page: it's a miss.
  // Leaving this page for another settles the one on the board the same way.
  useEffect(() => {
    settleLeftPuzzle();
    const requests = request;
    const onBoard = dealt;
    /** Settles the puzzle on the board as a miss. False if there was none to settle. */
    const leave = () => onBoard.current !== null && settlePuzzle(onBoard.current, { solved: false, ms: 0 }) !== null;
    // The browser's Back can bring this page back as it was, from another site: that was leaving too.
    const onShow = (e: PageTransitionEvent) => {
      if (!e.persisted || !leave()) return;
      setCameBack(true);
      setView({ kind: 'idle', focus: false });
    };
    window.addEventListener('pageshow', onShow);
    return () => {
      window.removeEventListener('pageshow', onShow);
      requests.current++; // ignore a puzzle that's still loading
      leave();
    };
  }, []);

  /** Puts the run's next puzzle on the board, or shows how the run ended. */
  const deal = useCallback(() => {
    const id = ++request.current;
    const { run } = getAscentProgress();
    const index = run?.results.length ?? 0;
    if (run?.floor !== floor.number || runState(run).status !== 'running') {
      setView({ kind: 'idle', focus: true });
      return;
    }
    setView((v) => (v.kind === 'puzzle' ? { ...v, loadingNext: true } : { kind: 'loading' }));
    nextPuzzle(loader, {
      rating: floor.gate.rating,
      difficulty: 'normal',
      theme: floor.gate.deck[index]!,
      recent: recentIds(getPuzzleProgress().history),
    }).then(
      ({ line, repeat }) => {
        if (id !== request.current) return;
        if (!line) {
          setView({ kind: 'none' });
          return;
        }
        const { puzzle } = line;
        // Saved as open before it can be played, so from here on leaving is a miss.
        if (!openPuzzle(floor.number, index, { id: puzzle.id, puzzleRating: puzzle.rating, themes: puzzle.themes })) {
          setView({ kind: 'idle', focus: true }); // another tab went on with this run
          return;
        }
        dealt.current = puzzle.id;
        setView({ kind: 'puzzle', key: id, line, repeat, attempt: null, loadingNext: false });
      },
      (error: unknown) => {
        if (id === request.current) setView({ kind: 'error', message: error instanceof Error ? error.message : String(error) });
      },
    );
  }, [floor, loader]);

  const start = () => {
    setCameBack(false);
    if (startRun(floor.number)) deal();
  };

  const resume = () => {
    setCameBack(false);
    settleLeftPuzzle();
    deal();
  };

  const onBoard = view.kind === 'puzzle' ? view.line.puzzle.id : null;
  const open = saved.run?.open ?? null;
  // An open puzzle that isn't on this board was left (or is being played in another tab).
  const left = open !== null && open.id !== onBoard;
  const progress = left ? asIfLeft(saved) : saved;
  const run = progress.run?.floor === floor.number ? progress.run : null;

  return (
    <div className="page gate">
      <FloorHeader floor={floor}>
        {run ? <GateScore run={run} onBoard={!left && open !== null} /> : null}
      </FloorHeader>
      {view.kind === 'puzzle' ? (
        <>
          <p className="hint gate__note">{puzzleNote(view.attempt !== null, open?.id === onBoard, run)}</p>
          <PuzzleTrainer
            key={view.key}
            line={view.line}
            attempt={view.attempt}
            onResult={(result) => {
              const attempt = settlePuzzle(view.line.puzzle.id, result);
              setView((v) => (v.kind === 'puzzle' ? { ...v, attempt } : v));
            }}
            onNext={deal}
            nextLabel={run && runState(run).status !== 'running' ? 'See the result' : undefined}
            loadingNext={view.loadingNext}
            repeat={view.repeat}
            provisional={isProvisional(rating)}
            autoFocus
          />
        </>
      ) : view.kind === 'idle' ? (
        <GateCard
          floor={floor}
          progress={progress}
          run={run}
          note={left || (cameBack && run) ? LEFT_NOTE : null}
          autoFocus={view.focus}
          onStart={start}
          onResume={resume}
        />
      ) : (
        <PuzzlePlaceholder
          status={view}
          noneText="There are no puzzles for this floor in the puzzle data. Rebuild it."
          onRetry={deal}
        />
      )}
    </div>
  );
}

/** The line above the board: what leaving would do now. */
function puzzleNote(settled: boolean, open: boolean, run: GateRun | null): string {
  if (open) return 'Leaving with a puzzle on the board counts as a miss.';
  if (!settled) return 'This floor was opened in another tab, so this puzzle already counts as a miss.';
  return run && runState(run).status === 'running' ? 'You can stop here and go on later.' : 'That was the last puzzle of this try.';
}

function missesText({ missesLeft }: RunState): string {
  if (missesLeft === 0) return 'The next miss ends it';
  return missesLeft === 1 ? '1 miss left' : `${missesLeft} misses left`;
}

/** A pip per puzzle, and the misses left. */
function GateScore({ run, onBoard }: { run: GateRun; onBoard: boolean }) {
  const state = runState(run);
  const done = run.results.length;
  const label = `${done} of ${state.total} done: ${state.solved} solved, ${state.misses} missed`;
  return (
    <div className="gate-score">
      <div className="pips" role="img" aria-label={label}>
        {Array.from({ length: state.total }, (_, i) => {
          const kind = i < done ? (run.results[i] ? 'solved' : 'missed') : i === done && onBoard ? 'current' : 'ahead';
          return (
            <span key={i} className={`pip pip--${kind}`}>
              {kind === 'solved' ? <CheckIcon /> : kind === 'missed' ? <CrossIcon /> : null}
            </span>
          );
        })}
      </div>
      <span className="gate-score__misses">{state.status === 'passed' ? 'Passed' : state.status === 'failed' ? 'Failed' : missesText(state)}</span>
    </div>
  );
}

interface GateCardProps {
  floor: Floor;
  progress: AscentProgress;
  /** This floor's run, if it has the current or last one. */
  run: GateRun | null;
  note: string | null;
  autoFocus: boolean;
  onStart: () => void;
  onResume: () => void;
}

/** The gate with no puzzle on the board: before a run, partway through one, or after it. Only its buttons start anything. */
function GateCard({ floor, progress, run, note, autoFocus, onStart, onResume }: GateCardProps) {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => {
    if (autoFocus) headingRef.current?.focus();
  }, [autoFocus]);

  const { gate, number } = floor;
  const state = run && runState(run);
  const above = floorAt(number + 1);
  const other = !run && progress.run && runState(progress.run).status === 'running' ? progress.run : null;
  const review = (
    <Link to={`/ascent/${number}`} className="btn">
      Review the lesson
    </Link>
  );

  let title;
  let text;
  let actions;
  if (!state) {
    title = `${gate.deck.length} puzzles`;
    text = `${gate.maxMisses === 0 ? 'No misses allowed.' : `You can miss up to ${gate.maxMisses}.`} A hint counts as a miss, and so does leaving with a puzzle on the board.`;
    actions = (
      <>
        <button type="button" className="btn btn--primary" onClick={onStart}>
          Start the puzzles
        </button>
        {review}
      </>
    );
  } else if (state.status === 'running') {
    title = `${state.solved + state.misses} of ${state.total} done, ${state.misses} missed`;
    text = `${missesText(state)}.`;
    actions = (
      <>
        <button type="button" className="btn btn--primary" onClick={onResume}>
          Continue
        </button>
        {review}
      </>
    );
  } else if (state.status === 'passed') {
    title = 'Floor cleared';
    text = `You solved ${state.solved} of ${state.total}. ${above ? `Floor ${above.number}, ${above.name}, is open.` : `That’s all ${FLOORS.length} floors. You’ve climbed the tower.`}`;
    actions = (
      <>
        {above ? (
          <Link to={`/ascent/${above.number}`} className="btn btn--primary">
            Go to floor {above.number}
          </Link>
        ) : (
          <Link to="/ascent" className="btn btn--primary">
            Back to the tower
          </Link>
        )}
        <button type="button" className="btn" onClick={onStart}>
          Play it again
        </button>
      </>
    );
  } else {
    const stays = number <= progress.cleared.length ? 'You’ve cleared this floor before, so it stays cleared.' : above ? `Floor ${above.number} stays locked.` : '';
    title = 'Floor failed';
    text = `You solved ${state.solved} and missed ${state.misses}. ${stays}`;
    actions = (
      <>
        <button type="button" className="btn btn--primary" onClick={onStart}>
          Try again
        </button>
        {review}
      </>
    );
  }

  return (
    <section className={`card gate-card${state ? ` gate-card--${state.status}` : ''}`} aria-label="Gate">
      <h2 className="gate-card__title" ref={headingRef} tabIndex={-1}>
        {title}
      </h2>
      {note ? <p className="gate-card__note">{note}</p> : null}
      <p className="muted">{text}</p>
      {other ? (
        <p className="muted">
          Starting here ends your run on floor {other.floor}, with {other.results.length} of {runState(other).total} done.
        </p>
      ) : null}
      <div className="panel__actions">{actions}</div>
    </section>
  );
}
