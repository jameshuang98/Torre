import { useCallback, useEffect, useRef, useState } from 'react';
import type { PuzzleFloor } from '../../ascent/floors';
import {
  asIfLeft,
  getAscentProgress,
  openPuzzle,
  runState,
  settleLeft,
  settlePuzzle,
  startRun,
  useAscentProgress,
  type GateRun,
} from '../../ascent/store';
import type { Engine } from '../../engine/uci';
import type { PuzzleLine } from '../../puzzles/line';
import { puzzleLoader, type PuzzleLoader } from '../../puzzles/loader';
import { nextPuzzle } from '../../puzzles/next';
import { isProvisional } from '../../puzzles/rating';
import { recentIds } from '../../puzzles/stats';
import { getPuzzleProgress, usePuzzleProgress, type Attempt } from '../../puzzles/store';
import { lichessPage } from '../../puzzles/types';
import { PuzzlePlaceholder, type PlaceholderStatus } from '../puzzles/PuzzlePlaceholder';
import { PuzzleTrainer, RatedOutcome } from '../puzzles/PuzzleTrainer';
import { EndgameGate } from './EndgameGate';
import { FloorHeader, FloorPage } from './FloorPage';
import { GateCard, GateScore } from './GateCard';
import { LinesGate } from './LinesGate';
import { useLeaving } from './useLeaving';
import { leftText } from './words';

interface GatePageProps {
  loader?: PuzzleLoader;
  startEngine?: () => Promise<Engine>;
}

/** A floor's gate: its puzzles, lines or endgames, one after another, with only a few misses allowed. */
export default function GatePage({ loader = puzzleLoader, startEngine }: GatePageProps) {
  return (
    <FloorPage>
      {(floor) => {
        if (floor.kind === 'opening') return <LinesGate key={floor.number} floor={floor} />;
        if (floor.kind === 'endgame') return <EndgameGate key={floor.number} floor={floor} startEngine={startEngine} />;
        return <PuzzleGate key={floor.number} floor={floor} loader={loader} />;
      }}
    </FloorPage>
  );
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

function PuzzleGate({ floor, loader }: { floor: PuzzleFloor; loader: PuzzleLoader }) {
  const saved = useAscentProgress();
  const { rating } = usePuzzleProgress();
  const [view, setView] = useState<View>({ kind: 'idle', focus: false });
  // Read before useLeaving settles it, to explain the extra miss.
  const [cameBack, setCameBack] = useState(() => getAscentProgress().run?.open != null);
  const request = useRef(0);
  /** The puzzle this page put on the board. */
  const dealt = useRef<string | null>(null);

  /** Settles the puzzle on the board as a miss. */
  const leave = useCallback(() => dealt.current !== null && settlePuzzle(dealt.current, { solved: false, ms: 0 }) !== null, []);
  const onReturn = useCallback(() => {
    setCameBack(true);
    setView({ kind: 'idle', focus: false });
  }, []);
  useLeaving(leave, onReturn);
  useEffect(() => {
    const requests = request;
    return () => void requests.current++; // ignore a puzzle that's still loading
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
    settleLeft();
    deal();
  };

  const onBoard = view.kind === 'puzzle' ? view.line.puzzle.id : null;
  const open = saved.run?.open ?? null;
  const openId = open && 'id' in open ? open.id : null;
  // An open puzzle that isn't on this board was left (or is being played in another tab).
  const left = open !== null && (openId === null || openId !== onBoard);
  const progress = left ? asIfLeft(saved) : saved;
  const run = progress.run?.floor === floor.number ? progress.run : null;

  return (
    <div className="page gate">
      <FloorHeader floor={floor}>
        {run ? <GateScore run={run} onBoard={!left && open !== null} /> : null}
      </FloorHeader>
      {view.kind === 'puzzle' ? (
        <>
          <p className="hint gate__note">{puzzleNote(view.attempt !== null, openId === onBoard, run)}</p>
          <PuzzleTrainer
            key={view.key}
            line={view.line}
            source={lichessPage(view.line.puzzle.id)}
            outcome={
              view.attempt ? <RatedOutcome puzzle={view.line.puzzle} attempt={view.attempt} provisional={isProvisional(rating)} /> : null
            }
            onResult={(result) => {
              const attempt = settlePuzzle(view.line.puzzle.id, result);
              setView((v) => (v.kind === 'puzzle' ? { ...v, attempt } : v));
            }}
            onNext={deal}
            nextLabel={run && runState(run).status !== 'running' ? 'See the result' : undefined}
            loadingNext={view.loadingNext}
            repeat={view.repeat}
            autoFocus
          />
        </>
      ) : view.kind === 'idle' ? (
        <GateCard
          floor={floor}
          progress={progress}
          run={run}
          note={progress.run && (left || (cameBack && run)) ? leftText(progress.run) : null}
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
