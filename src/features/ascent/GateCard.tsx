import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { FLOORS, floorAt, type Floor } from '../../ascent/floors';
import { runState, type AscentProgress, type GateRun, type RunState } from '../../ascent/store';
import { Pips } from '../../components/Pips';
import { countOf } from '../../lib/countOf';
import { WORDS } from './words';

function missesText({ missesLeft }: RunState): string {
  if (missesLeft === 0) return 'The next miss ends it';
  return missesLeft === 1 ? '1 miss left' : `${missesLeft} misses left`;
}

/** A pip per puzzle, line or position, and the misses left. */
export function GateScore({ run, onBoard }: { run: GateRun; onBoard: boolean }) {
  const state = runState(run);
  const { kind } = floorAt(run.floor)!;
  const lines = kind === 'opening';
  // A miss doesn't use up a line, so it has no pip of its own.
  const results = lines ? run.results.filter(Boolean) : run.results;
  const label = lines
    ? WORDS.opening.soFar(state)
    : `${state.done} of ${state.total} done: ${state.solved} ${kind === 'endgame' ? 'won' : 'solved'}, ${state.misses} missed`;
  return (
    <div className="gate-score">
      <Pips results={results} total={state.total} current={onBoard} label={label} />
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
  /** Why the gate can't start yet, if it can't. */
  waiting?: ReactNode;
  onStart: () => void;
  onResume: () => void;
}

/** The gate with nothing on the board: before a run, partway through one, or after it. Only its buttons start anything. */
export function GateCard({ floor, progress, run, note, autoFocus, waiting = null, onStart, onResume }: GateCardProps) {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => {
    if (autoFocus) headingRef.current?.focus();
  }, [autoFocus]);

  const { gate, number, kind } = floor;
  const words = WORDS[kind];
  const state = run && runState(run);
  const above = floorAt(number + 1);
  const other = !run && progress.run && runState(progress.run).status === 'running' ? progress.run : null;
  const review = (
    <Link to={`/ascent/${number}`} className="btn">
      {words.review}
    </Link>
  );

  let title;
  let text;
  let actions;
  if (!state) {
    title = countOf(gate.deck.length, words.unit);
    text = `${gate.maxMisses === 0 ? 'No misses allowed.' : `You can miss ${gate.maxMisses === 1 ? 'one' : `up to ${gate.maxMisses}`}.`} ${words.rules}`;
    actions = (
      <>
        <button type="button" className="btn btn--primary" onClick={onStart} disabled={waiting !== null}>
          {words.start}
        </button>
        {review}
      </>
    );
  } else if (state.status === 'running') {
    title = words.soFar(state);
    text = `${missesText(state)}.`;
    actions = (
      <>
        <button type="button" className="btn btn--primary" onClick={onResume} disabled={waiting !== null}>
          Continue
        </button>
        {review}
      </>
    );
  } else if (state.status === 'passed') {
    title = 'Floor cleared';
    text = `${words.passed(state)} ${above ? `Floor ${above.number}, ${above.name}, is open.` : `That’s all ${FLOORS.length} floors. You’ve climbed the tower.`}`;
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
        <button type="button" className="btn" onClick={onStart} disabled={waiting !== null}>
          Play it again
        </button>
      </>
    );
  } else {
    const stays = number <= progress.cleared.length ? 'You’ve cleared this floor before, so it stays cleared.' : above ? `Floor ${above.number} stays locked.` : '';
    title = 'Floor failed';
    text = `${words.failed(state)} ${stays}`;
    actions = (
      <>
        <button type="button" className="btn btn--primary" onClick={onStart} disabled={waiting !== null}>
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
          Starting here ends your run on floor {other.floor}, with {runState(other).done} of {runState(other).total} done.
        </p>
      ) : null}
      <div className="panel__actions">{actions}</div>
      {waiting ? <div className="gate-card__waiting" role="status">{waiting}</div> : null}
    </section>
  );
}
