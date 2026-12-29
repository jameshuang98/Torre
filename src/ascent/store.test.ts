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
  openPuzzle,
  parseAscent,
  resetAscentCache,
  runState,
  settleLeftPuzzle,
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
    expect(currentFloor(getAscentProgress())).toBe(10); // the top
  });

  it('can’t start on a locked floor, or one that doesn’t exist', () => {
    for (const floor of [2, 3, 10, 0, 11, 1.5]) expect(startRun(floor), `floor ${floor}`).toBe(false);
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
    settleLeftPuzzle();
    settleLeftPuzzle();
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
    expect(getAscentProgress().run!.open?.id).toBe(id); // still saved
    settleLeftPuzzle();
    refresh();
    settleLeftPuzzle();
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
    settleLeftPuzzle();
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
    settleLeftPuzzle();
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
    expect(getAscentProgress().run!.open?.id).toBe(id);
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
    settleLeftPuzzle();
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
    collectNotices(drillDay([], EMPTY_DRILLS)); // 18 puzzles and two finished runs: today's quest is done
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
