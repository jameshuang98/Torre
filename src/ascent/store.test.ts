// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_DRILLS } from '../drills/store';
import { drillDay } from '../drills/today';
import { getPuzzleProgress, resetPuzzleProgressCache } from '../puzzles/store';
import { FLOORS } from './floors';
import {
  asIfLeft,
  collectNotices,
  currentFloor,
  EMPTY_ASCENT,
  getAscentProgress,
  isLocked,
  openNextLine,
  openNextPosition,
  openPuzzle,
  parseAscent,
  resetAscentCache,
  runState,
  settleLeft,
  settleLine,
  settlePosition,
  settlePuzzle,
  startRun,
  STORAGE_KEY,
} from './store';

let dealt = 0;

/** Deals the next puzzle of the run and returns its id. */
function deal(themes = ['fork']): string {
  const { floor, results } = getAscentProgress().run!;
  const id = `p${dealt++}`;
  expect(openPuzzle(floor, results.length, { id, puzzleRating: 700, themes })).toBe(true);
  return id;
}

/** Plays puzzles in the current run: "+" solves one, "-" misses one. */
function play(results: string) {
  for (const r of results) settlePuzzle(deal(), { solved: r === '+', ms: 1000 });
}

function climbTo(floor: number) {
  for (let n = 1; n < floor; n++) {
    startRun(n);
    play('++++++++');
  }
}

/** The id of the puzzle on the board. */
function openId(): string | undefined {
  const open = getAscentProgress().run!.open;
  return open && 'id' in open ? open.id : undefined;
}
const status = () => runState(getAscentProgress().run!).status;
/** As if the page was refreshed, or the browser reopened. */
const refresh = () => {
  resetAscentCache();
  resetPuzzleProgressCache();
};
const save = (data: unknown) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  resetAscentCache();
};

beforeEach(() => {
  localStorage.clear();
  refresh();
});
afterEach(() => vi.useRealTimers());

describe('a gate run', () => {
  it('passes with two misses, unlocks only the next floor, and survives a refresh', () => {
    expect(currentFloor(getAscentProgress())).toBe(1);
    startRun(1);
    play('+-+-+++');
    expect(status()).toBe('running');
    expect(getAscentProgress().cleared).toEqual([]);
    play('+');
    refresh();
    expect(status()).toBe('passed');
    expect(getAscentProgress().cleared).toEqual([6]);
    expect(isLocked(getAscentProgress(), 2)).toBe(false);
    expect(isLocked(getAscentProgress(), 3)).toBe(true);
    expect(currentFloor(getAscentProgress())).toBe(2);
  });

  it('fails on the third miss, unlocks nothing and deals no more puzzles', () => {
    startRun(1);
    play('+-+-');
    expect(status()).toBe('running');
    play('-');
    expect(status()).toBe('failed');
    expect(getAscentProgress().cleared).toEqual([]);
    expect(isLocked(getAscentProgress(), 2)).toBe(true);
    expect(openPuzzle(1, 5, { id: 'more', puzzleRating: 700, themes: [] })).toBe(false);
    expect(getAscentProgress().run!.results).toHaveLength(5);
  });

  it('on the boss floor fails on the first miss, and passes with none', () => {
    climbTo(10);
    startRun(10);
    play('++++-');
    expect(status()).toBe('failed');
    expect(getAscentProgress().cleared).toHaveLength(9);

    startRun(10);
    play('+++++');
    expect(status()).toBe('passed');
    expect(getAscentProgress().cleared).toHaveLength(10);
    expect(currentFloor(getAscentProgress())).toBe(11);
    expect(isLocked(getAscentProgress(), 11)).toBe(false);
    expect(isLocked(getAscentProgress(), 12)).toBe(true);
  });

  it('can’t start on a locked floor, or one that doesn’t exist', () => {
    for (const floor of [2, 3, 10, 11, 0, 16, 21, 1.5]) expect(startRun(floor), `floor ${floor}`).toBe(false);
    expect(getAscentProgress().run).toBeNull();
    expect(startRun(1)).toBe(true);
  });

  it('keeps the best score when you clear a floor again, and loses nothing when you fail it', () => {
    startRun(1);
    play('+++++++-');
    expect(getAscentProgress().cleared).toEqual([7]);
    startRun(1);
    play('++++++--');
    expect(getAscentProgress().cleared).toEqual([7]);
    startRun(1);
    play('---');
    expect(getAscentProgress().cleared).toEqual([7]);
    startRun(1);
    play('++++++++');
    expect(getAscentProgress().cleared).toEqual([8]);
  });

  it('rates every puzzle like the trainer does', () => {
    startRun(1);
    const id = deal(['hangingPiece', 'short']);
    const attempt = settlePuzzle(id, { solved: true, ms: 4200 });
    expect(attempt).toMatchObject({ id, solved: true, puzzleRating: 700, themes: ['hangingPiece', 'short'], ms: 4200 });
    expect(getPuzzleProgress().history).toEqual([attempt]);
    expect(getPuzzleProgress().rating.rating).toBeGreaterThan(1000);
  });

  it('remembers when a run last ended, passed or failed, but not when it only went on', () => {
    vi.useFakeTimers({ now: 5000 });
    startRun(1);
    play('--');
    expect(getAscentProgress().lastRunEndedAt).toBeNull();
    play('-');
    expect(getAscentProgress().lastRunEndedAt).toBe(5000);
    vi.setSystemTime(9000);
    startRun(1);
    play('+++++++');
    expect(getAscentProgress().lastRunEndedAt).toBe(5000);
    play('+');
    expect(getAscentProgress().lastRunEndedAt).toBe(9000);
  });
});

describe('leaving a puzzle', () => {
  it('counts as one miss, rated like any other, however often it’s settled', () => {
    startRun(1);
    play('+');
    const id = deal(['hangingPiece']);
    settleLeft();
    settleLeft();
    expect(settlePuzzle(id, { solved: true, ms: 1 })).toBeNull();
    expect(getAscentProgress().run).toEqual({ floor: 1, results: [true, false], open: null });
    const { history } = getPuzzleProgress();
    expect(history).toHaveLength(2);
    expect(history[1]).toMatchObject({ id, solved: false, puzzleRating: 700, themes: ['hangingPiece'] });
  });

  it('by refreshing counts it once, not twice', () => {
    startRun(1);
    const id = deal();
    refresh();
    expect(openId()).toBe(id); // still saved
    settleLeft();
    refresh();
    settleLeft();
    expect(getAscentProgress().run!.results).toEqual([false]);
    expect(getPuzzleProgress().history).toHaveLength(1);
  });

  it('settles it before a new run starts', () => {
    climbTo(2);
    startRun(2);
    deal();
    const before = getPuzzleProgress().history.length;
    startRun(1);
    expect(getAscentProgress().run).toEqual({ floor: 1, results: [], open: null });
    expect(getPuzzleProgress().history).toHaveLength(before + 1);
    expect(getPuzzleProgress().history.at(-1)!.solved).toBe(false);
  });

  it('between puzzles is free', () => {
    startRun(1);
    play('+');
    refresh();
    settleLeft();
    expect(getAscentProgress().run!.results).toEqual([true]);
    expect(getPuzzleProgress().history).toHaveLength(1);
  });

  it('shows as a miss to a page that only looks, without saving anything', () => {
    startRun(1);
    play('--');
    expect(asIfLeft(getAscentProgress())).toBe(getAscentProgress());
    deal();
    const saved = localStorage.getItem(STORAGE_KEY);
    expect(runState(asIfLeft(getAscentProgress()).run!)).toMatchObject({ status: 'failed', misses: 3 });
    expect(localStorage.getItem(STORAGE_KEY)).toBe(saved);
    expect(status()).toBe('running');
    settleLeft();
    expect(status()).toBe('failed'); // and that's what then happens
  });
});

describe('a result or a puzzle from an out-of-date page', () => {
  it('does nothing when it isn’t the open puzzle', () => {
    startRun(1);
    expect(settlePuzzle('p0', { solved: true, ms: 1 })).toBeNull();
    const id = deal();
    const before = getAscentProgress();
    expect(settlePuzzle('another', { solved: true, ms: 1 })).toBeNull();
    expect(getAscentProgress()).toBe(before);
    expect(getPuzzleProgress().history).toHaveLength(0);
    expect(settlePuzzle(id, { solved: true, ms: 1 })).not.toBeNull();
  });

  it('can’t replace the open puzzle, skip one or join another floor’s run', () => {
    climbTo(2);
    startRun(2);
    const puzzle = { id: 'x', puzzleRating: 700, themes: [] };
    expect(openPuzzle(1, 0, puzzle)).toBe(false);
    expect(openPuzzle(2, 1, puzzle)).toBe(false);
    const id = deal();
    expect(openPuzzle(2, 0, puzzle)).toBe(false);
    expect(openPuzzle(2, 1, puzzle)).toBe(false);
    expect(openId()).toBe(id);
  });
});

describe('an opening floor', () => {
  const run = () => getAscentProgress().run!;
  /** Every floor below is cleared, and its run has begun. */
  const start = (floor: number) => {
    if (getAscentProgress().cleared.length < floor - 1) save({ cleared: Array<number>(floor - 1).fill(8) });
    expect(startRun(floor)).toBe(true);
  };
  const lineOn = (floor: number) => {
    const open = openNextLine(floor);
    expect(open, 'a line is dealt').not.toBeNull();
    return open!;
  };
  /** Plays the next line: "-" is a miss on the way, "+" its end, "x" leaving it. */
  function line(floor: number, events: string) {
    const { line, at } = lineOn(floor);
    for (const e of events) expect(settleLine(at, e === '-' ? 'missed' : e === '+' ? 'finished' : 'left')).toBe(true);
    return line;
  }
  const italian = FLOORS[10]!.gate.deck;

  it('opens when you beat floor 10, and not before', () => {
    save({ cleared: Array<number>(9).fill(8) });
    expect(startRun(11)).toBe(false);
    startRun(10);
    play('+++++');
    expect(startRun(11)).toBe(true);
    expect(isLocked(getAscentProgress(), 12)).toBe(true);
  });

  it('is cleared by playing every line to its end with two misses, and a miss doesn’t use up a line', () => {
    start(11);
    expect([line(11, '+'), line(11, '--+'), line(11, '+')]).toEqual(italian.slice(0, 3));
    expect(runState(run())).toMatchObject({ status: 'running', done: 3, total: 4, misses: 2, missesLeft: 0 });
    expect(getAscentProgress().lastRunEndedAt).toBeNull();
    expect(line(11, '+')).toBe(italian[3]);
    expect(status()).toBe('passed');
    expect(currentFloor(getAscentProgress())).toBe(12);
    expect(getAscentProgress().lastRunEndedAt).not.toBeNull();
    expect(getPuzzleProgress().history).toHaveLength(0);
  });

  it('fails on the third miss, partway through a line, and that line is over', () => {
    start(11);
    line(11, '-+');
    const { at } = lineOn(11);
    settleLine(at, 'missed');
    expect(run().open).toEqual({ line: italian[1], at });
    settleLine(at, 'missed');
    expect(status()).toBe('failed');
    expect(run().open).toBeNull();
    expect(settleLine(at, 'finished')).toBe(false);
    expect(openNextLine(11)).toBeNull();
    expect(getAscentProgress().cleared).toHaveLength(10);
    expect(getAscentProgress().lastRunEndedAt).not.toBeNull();
  });

  it('counts leaving a line as one miss, and that line starts over', () => {
    start(11);
    line(11, '+');
    expect(line(11, 'x')).toBe(italian[1]);
    expect(runState(run())).toMatchObject({ done: 1, misses: 1 });
    lineOn(11);
    refresh();
    settleLeft();
    settleLeft();
    expect(runState(run())).toMatchObject({ status: 'running', done: 1, misses: 2 });
    expect(line(11, '+')).toBe(italian[1]);
  });

  it('can’t be passed by leaving its lines', () => {
    start(12);
    expect(FLOORS[11]!.gate.deck).toHaveLength(2);
    expect(line(12, 'x')).toBe(line(12, 'x'));
    expect(runState(run())).toMatchObject({ status: 'running', done: 0 });
    line(12, 'x');
    expect(status()).toBe('failed');
  });

  it('keeps the try with the fewest misses', () => {
    const clearWith = (first: string) => {
      start(12);
      line(12, `${first}+`);
      line(12, '+');
      return getAscentProgress().cleared[11];
    };
    const [one, none, two] = [clearWith('-'), clearWith(''), clearWith('--')];
    expect(none).toBeGreaterThan(one!);
    expect(two).toBe(none);
  });

  it('ignores a page whose line isn’t the one on the board', () => {
    start(12);
    vi.useFakeTimers({ now: 1000 });
    const old = lineOn(12);
    vi.setSystemTime(2000);
    settleLeft();
    const { at } = lineOn(12); // the same line again
    const before = getAscentProgress();
    for (const event of ['missed', 'finished', 'left'] as const) expect(settleLine(old.at, event)).toBe(false);
    expect(openNextLine(12)).toBeNull();
    expect(openNextLine(11)).toBeNull();
    expect(getAscentProgress()).toBe(before);
    expect(settleLine(at, 'finished')).toBe(true);
  });

  it('is read back as it was saved, and dropped if it couldn’t have happened', () => {
    start(12);
    line(12, '-+');
    lineOn(12);
    const saved = getAscentProgress();
    refresh();
    expect(getAscentProgress()).toEqual(saved);
    const withRun = (floor: number, results: unknown[], open: unknown = null) =>
      parseAscent(JSON.stringify({ cleared: Array(11).fill(8), run: { floor, results, open } })).run;
    expect(withRun(12, [false, true, false])).not.toBeNull();
    expect(withRun(12, [false, false, false, true])).toBeNull(); // on after it failed
    expect(withRun(12, [true, true])).toBeNull(); // passed, but not cleared
    expect(withRun(12, [], { id: 'a puzzle', puzzleRating: 700, themes: [], at: 1 })!.open).toBeNull();
    expect(withRun(1, [], { line: 'a line', at: 1 })!.open).toBeNull();
  });
});

describe('an endgame floor', () => {
  const run = () => getAscentProgress().run!;
  const deck = (floor: number) => FLOORS[floor - 1]!.gate.deck;
  const start = (floor: number) => {
    if (getAscentProgress().cleared.length < floor - 1) save({ cleared: Array<number>(floor - 1).fill(2) });
    expect(startRun(floor)).toBe(true);
  };
  /** Plays the next positions: "+" wins one, "-" doesn't. Returns the last one. */
  function positions(results: string) {
    let position = '';
    for (const r of results) {
      const open = openNextPosition(run().floor)!;
      expect(settlePosition(open.at, r === '+')).toBe(true);
      position = open.position;
    }
    return position;
  }

  it('opens when you beat floor 15, and not before', () => {
    save({ cleared: [...Array<number>(9).fill(8), 5, 2, 2, 2, 2] });
    expect(startRun(16)).toBe(false);
    startRun(15);
    for (const line of deck(15)) {
      const open = openNextLine(15)!;
      expect(open.line).toBe(line);
      settleLine(open.at, 'finished');
    }
    expect(currentFloor(getAscentProgress())).toBe(16);
    expect(startRun(16)).toBe(true);
    expect(isLocked(getAscentProgress(), 17)).toBe(true);
  });

  it('is waiting for you if floor 15 was the top when you beat it', () => {
    save({ cleared: [8, 7, 8, 6, 8, 8, 7, 8, 8, 5, 2, 1, 0, 2, 2], run: null, lastRunEndedAt: 5, notices: [], announced: { rank: 'C', questDay: null } });
    expect(currentFloor(getAscentProgress())).toBe(16);
    expect(getAscentProgress().cleared).toEqual([8, 7, 8, 6, 8, 8, 7, 8, 8, 5, 2, 1, 0, 2, 2]);
  });

  it('deals each position once, in order, and passes with one miss', () => {
    start(16);
    expect([positions('+'), positions('-')]).toEqual(deck(16).slice(0, 2));
    expect(runState(run())).toMatchObject({ status: 'running', done: 2, solved: 1, missesLeft: 0 });
    expect(positions('+')).toBe(deck(16)[2]);
    expect(status()).toBe('passed');
    expect(getAscentProgress().cleared[15]).toBe(2);
    expect(getPuzzleProgress().history).toHaveLength(0); // no rating, rank or skills
    refresh();
    expect(currentFloor(getAscentProgress())).toBe(17);
  });

  it('fails on the second miss', () => {
    start(16);
    positions('--');
    expect(status()).toBe('failed');
    expect(openNextPosition(16)).toBeNull();
    expect(currentFloor(getAscentProgress())).toBe(16);
  });

  it('allows the boss no miss, and passes it with none', () => {
    start(20);
    positions('+++-');
    expect(status()).toBe('failed');
    start(20);
    positions('++++');
    expect(status()).toBe('passed');
    expect(getAscentProgress().cleared).toHaveLength(20);
  });

  it('counts a position you left as one miss, and it doesn’t come back', () => {
    start(16);
    const { at } = openNextPosition(16)!;
    refresh();
    expect(run().open).toEqual({ position: deck(16)[0], at });
    expect(runState(asIfLeft(getAscentProgress()).run!)).toMatchObject({ done: 1, misses: 1 });
    settleLeft();
    settleLeft();
    expect(run()).toEqual({ floor: 16, results: [false], open: null });
    expect(settlePosition(at, true)).toBe(false);
    expect(openNextPosition(16)!.position).toBe(deck(16)[1]);
  });

  it('only takes a result for what’s on the board', () => {
    start(16);
    expect(openNextLine(16)).toBeNull();
    const { at } = openNextPosition(16)!;
    expect(openNextPosition(16)).toBeNull();
    expect(settlePosition(at + 1, true)).toBe(false);
    expect(settleLine(at, 'finished')).toBe(false);
    expect(run().results).toEqual([]);
  });
});

describe('a run left yesterday', () => {
  it('counts for the day it was left, not the day it is found', () => {
    vi.useFakeTimers({ now: 1000 });
    startRun(1);
    play('--');
    deal();
    vi.setSystemTime(5 * 24 * 3600_000);
    expect(asIfLeft(getAscentProgress()).lastRunEndedAt).toBe(1000);
    refresh();
    settleLeft();
    expect(status()).toBe('failed');
    expect(getAscentProgress().lastRunEndedAt).toBe(1000);
    expect(getPuzzleProgress().history.at(-1)).toMatchObject({ solved: false, at: 1000 });
  });
});

describe('parseAscent', () => {
  const open = { id: 'abc', puzzleRating: 700, themes: ['fork'], at: 5 };

  it('reads back what was saved', () => {
    climbTo(3);
    startRun(3);
    play('+-');
    deal();
    collectNotices(drillDay([], EMPTY_DRILLS.cards)); // 18 puzzles and two finished runs: today's quest is done
    const saved = getAscentProgress();
    expect(saved.notices).toMatchObject([{ kind: 'quest' }]);
    expect(saved.run!.open).not.toBeNull();
    refresh();
    expect(getAscentProgress()).toEqual(saved);
  });

  it('starts over when nothing usable is stored', () => {
    for (const junk of [null, '', '{not json', 'null', '[]', '42', '"text"', '{}']) expect(parseAscent(junk)).toEqual(EMPTY_ASCENT);
  });

  it('keeps every valid part and drops the rest', () => {
    save({ cleared: [8, 6, 'x', 7], run: { floor: 3, results: [true], open }, lastRunEndedAt: 'today', notices: [{ kind: 'rank', rank: 'B', from: 'C' }, { kind: 'rank', rank: 'Z', from: null }, 7], announced: { rank: 'Z', questDay: 'd' } });
    expect(getAscentProgress()).toEqual({
      cleared: [8, 6],
      run: { floor: 3, results: [true], open },
      lastRunEndedAt: null,
      notices: [{ kind: 'rank', rank: 'B', from: 'C' }],
      announced: { rank: null, questDay: 'd' },
    });
    save({ cleared: 'all', run: { floor: 1, results: [], open: { id: 7 } }, lastRunEndedAt: 5, announced: { rank: 'B' } });
    expect(getAscentProgress()).toEqual({
      cleared: [],
      run: { floor: 1, results: [], open: null },
      lastRunEndedAt: 5,
      notices: [],
      announced: { rank: 'B', questDay: null },
    });
  });

  it('drops a run that couldn’t have happened', () => {
    const run = (value: unknown) => parseAscent(JSON.stringify({ cleared: [8], run: value })).run;
    expect(run({ floor: 3, results: [] }), 'locked floor').toBeNull();
    expect(run({ floor: 99, results: [] }), 'no such floor').toBeNull();
    expect(run({ floor: 2, results: [true, 'x'] }), 'bad result').toBeNull();
    expect(run({ floor: 2, results: Array(9).fill(true) }), 'too many results').toBeNull();
    expect(run({ floor: 2, results: Array(8).fill(true) }), 'passed, but not cleared').toBeNull();
    // A run that's over has no puzzle on the board.
    expect(run({ floor: 2, results: [false, false, false], open })).toEqual({ floor: 2, results: [false, false, false], open: null });
  });

  it('never has more floors than the tower', () => {
    expect(parseAscent(JSON.stringify({ cleared: Array(50).fill(8) })).cleared).toHaveLength(FLOORS.length);
  });
});
