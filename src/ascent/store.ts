import type { DrillDay } from '../drills/today';
import { isNum, isRecord, isStringArray, parseRecord } from '../lib/guards';
import { getGamesProgress } from '../games/store';
import { createLocalStore } from '../lib/localStore';
import { isRank, type Rank } from '../puzzles/ranks';
import { getPuzzleProgress, recordAttempt, type Attempt } from '../puzzles/store';
import { floorAt, FLOORS, type Floor } from './floors';
import { newNotices, tell, type Notice, type SystemLog } from './notices';

/** Your climb: the floors you've cleared and the gate run you're on, saved in localStorage. */
export const STORAGE_KEY = 'torre:ascent:v1';

/** A gate puzzle on the board. Saved before you can move, so leaving can't undo it. */
export interface OpenPuzzle {
  id: string;
  puzzleRating: number;
  themes: string[];
  /** When it was dealt (ms since the epoch). */
  at: number;
}

/** A line of an opening on the board. `at` also tells it apart from the same line dealt again. */
export interface OpenLine {
  line: string;
  at: number;
}

/** An endgame on the board, by its starting position. */
export interface OpenPosition {
  position: string;
  at: number;
}

export interface GateRun {
  floor: number;
  /** In the order they came: true for a puzzle solved, a line played to its end or an endgame won, false for a miss. */
  results: readonly boolean[];
  /** A puzzle, a line or an endgame, whichever the floor has. */
  open: OpenPuzzle | OpenLine | OpenPosition | null;
}

export interface AscentProgress {
  /**
   * Best score on each cleared floor, floor 1 first: what you solved or won, or the misses you had left on an
   * opening floor. Its length is how high you've climbed, so gaps can't exist.
   */
  cleared: readonly number[];
  /** The current or last gate run. Its status is derived (runState), never stored. */
  run: GateRun | null;
  /** When a gate run last ended, passed or failed (for the Daily Quest). */
  lastRunEndedAt: number | null;
  /** System pop-ups you haven't dismissed, at most one of each kind. */
  notices: readonly Notice[];
  /** The highest rank and the latest quest the System has told you about. */
  announced: { rank: Rank | null; questDay: string | null };
}

export const EMPTY_ASCENT: AscentProgress = {
  cleared: [],
  run: null,
  lastRunEndedAt: null,
  notices: [],
  announced: { rank: null, questDay: null },
};

export interface RunState {
  status: 'running' | 'passed' | 'failed';
  solved: number;
  misses: number;
  /** Below zero once the run has failed. */
  missesLeft: number;
  /** Puzzles, lines or endgames behind you, out of `total`. */
  done: number;
  total: number;
}

/** How a run stands, from its results and its floor's gate. What's open doesn't count yet. */
export function runState({ floor, results }: GateRun): RunState {
  const { kind, gate } = floorAt(floor)!;
  const solved = results.filter(Boolean).length;
  const misses = results.length - solved;
  // A missed puzzle or endgame is behind you. A line goes on after a miss, and only counts once you've played it to its end.
  const done = kind === 'opening' ? solved : results.length;
  const total = gate.deck.length;
  const status = misses > gate.maxMisses ? 'failed' : done === total ? 'passed' : 'running';
  return { status, solved, misses, missesLeft: gate.maxMisses - misses, done, total };
}

/** The lowest floor you haven't cleared, or the top floor. */
export function currentFloor({ cleared }: AscentProgress): number {
  return Math.min(cleared.length + 1, FLOORS.length);
}

export function isLocked({ cleared }: AscentProgress, floor: number): boolean {
  return floor > cleared.length + 1;
}

/** Settles what's open: its result, a floor it clears and the end of the run all change together. */
function settleOpen(progress: AscentProgress, result: boolean, at: number): AscentProgress {
  if (!progress.run?.open) return progress;
  const run: GateRun = { ...progress.run, results: [...progress.run.results, result], open: null };
  const { status, solved, missesLeft } = runState(run);
  if (status === 'running') return { ...progress, run };
  const score = floorAt(run.floor)!.kind === 'opening' ? missesLeft : solved;
  const cleared = [...progress.cleared];
  if (status === 'passed') cleared[run.floor - 1] = Math.max(cleared[run.floor - 1] ?? 0, score);
  return { ...progress, run, cleared, lastRunEndedAt: at };
}

/** How things stand if what's open was abandoned, which counts as a miss. For pages that only look. */
export function asIfLeft(progress: AscentProgress): AscentProgress {
  return progress.run?.open ? settleOpen(progress, false, progress.run.open.at) : progress;
}

function parseOpen(value: unknown, floor: Floor): GateRun['open'] {
  if (!isRecord(value) || !isNum(value.at)) return null;
  const { id, puzzleRating, themes, line, position, at } = value;
  if (floor.kind === 'opening') return typeof line === 'string' ? { line, at } : null;
  if (floor.kind === 'endgame') return typeof position === 'string' ? { position, at } : null;
  if (typeof id !== 'string' || !isNum(puzzleRating)) return null;
  return { id, puzzleRating, at, themes: isStringArray(themes) ? themes : [] };
}

/** A run that could have happened with these floors cleared, or null. */
function parseRun(value: unknown, cleared: readonly number[]): GateRun | null {
  if (!isRecord(value) || !isNum(value.floor) || !Array.isArray(value.results)) return null;
  const floor = floorAt(value.floor);
  const results: unknown[] = value.results;
  if (!floor || floor.number > cleared.length + 1) return null;
  if (!results.every((r) => typeof r === 'boolean')) return null;
  const run: GateRun = { floor: floor.number, results, open: null };
  if (results.some((_, i) => runState({ ...run, results: results.slice(0, i) }).status !== 'running')) return null; // it went on after its end
  const { status } = runState(run);
  if (status === 'passed' && floor.number > cleared.length) return null;
  return status === 'running' ? { ...run, open: parseOpen(value.open, floor) } : run;
}

function parseNotice(value: unknown): Notice | null {
  if (!isRecord(value)) return null;
  const { kind, rank, from, day } = value;
  if (kind === 'quest' && typeof day === 'string') return { kind, day };
  if (kind === 'rank' && isRank(rank) && (from === null || isRank(from))) return { kind, rank, from };
  return null;
}

/** Reads whatever is stored, keeping every part that is still valid. */
export function parseAscent(raw: string | null): AscentProgress {
  const data = parseRecord(raw);
  if (!data) return EMPTY_ASCENT;
  const cleared: number[] = [];
  for (const score of Array.isArray(data.cleared) ? (data.cleared as unknown[]).slice(0, FLOORS.length) : []) {
    if (!isNum(score) || score < 0) break; // floors are cleared in order, so nothing after a bad score can be trusted
    cleared.push(score);
  }
  const announced = isRecord(data.announced) ? data.announced : {};
  const notices = Array.isArray(data.notices) ? data.notices.map(parseNotice).filter((n): n is Notice => n !== null) : [];
  return {
    cleared,
    run: parseRun(data.run, cleared),
    lastRunEndedAt: isNum(data.lastRunEndedAt) ? data.lastRunEndedAt : null,
    notices,
    announced: {
      rank: isRank(announced.rank) ? announced.rank : null,
      questDay: typeof announced.questDay === 'string' ? announced.questDay : null,
    },
  };
}

const store = createLocalStore({ key: STORAGE_KEY, parse: parseAscent });

export const getAscentProgress = store.get;
export const useAscentProgress = store.use;
/** Test helper: forget the cached value so the next read comes from localStorage. */
export const resetAscentCache = store.resetCache;

/**
 * Settles the puzzle on the board: adds it to the run and rates it like any other puzzle.
 * Does nothing (null) unless `id` is the open one, so a puzzle can't be settled twice.
 */
export function settlePuzzle(id: string, result: { solved: boolean; ms: number; at?: number }): Attempt | null {
  const progress = store.get();
  const open = progress.run?.open;
  if (!open || !('id' in open) || open.id !== id) return null;
  const at = result.at ?? Date.now();
  store.set(settleOpen(progress, result.solved, at));
  return recordAttempt({ id, solved: result.solved, puzzleRating: open.puzzleRating, themes: open.themes, ms: result.ms, at });
}

/**
 * Something happened in the line opened at `at`: you made a miss and play on, you played it to its end, or you left it,
 * which is a miss too. Does nothing (false) unless that line is the open one.
 */
export function settleLine(at: number, event: 'missed' | 'finished' | 'left', now: number = Date.now()): boolean {
  const progress = store.get();
  const open = progress.run?.open;
  if (!open || !('line' in open) || open.at !== at) return false;
  const next = settleOpen(progress, event === 'finished', now);
  const playOn = event === 'missed' && runState(next.run!).status === 'running';
  store.set(playOn ? { ...next, run: { ...next.run!, open } } : next);
  return true;
}

/** The endgame opened at `at` was won, or it wasn't, which is a miss. Does nothing (false) unless that one is open. */
export function settlePosition(at: number, won: boolean, now: number = Date.now()): boolean {
  const progress = store.get();
  const open = progress.run?.open;
  if (!open || !('position' in open) || open.at !== at) return false;
  store.set(settleOpen(progress, won, now));
  return true;
}

/** Settles what you left on the board, if there is anything, as a miss. It counts for the day you left it, not today. */
export function settleLeft(): void {
  const open = store.get().run?.open;
  if (!open) return;
  if ('id' in open) settlePuzzle(open.id, { solved: false, ms: 0, at: open.at }); // how long you spent isn't known
  else if ('line' in open) settleLine(open.at, 'left', open.at);
  else settlePosition(open.at, false, open.at);
}

/** Starts a floor's gate from the beginning. Returns false if the floor is locked. */
export function startRun(floor: number): boolean {
  settleLeft();
  const progress = store.get();
  if (!floorAt(floor) || isLocked(progress, floor)) return false;
  store.set({ ...progress, run: { floor, results: [], open: null } });
  return true;
}

/**
 * Puts puzzle number `index` (from 0) of a floor's run on the board. Returns false if the run
 * isn't waiting for that puzzle, e.g. because another tab went on with it.
 */
export function openPuzzle(floor: number, index: number, puzzle: Omit<OpenPuzzle, 'at'>): boolean {
  const progress = store.get();
  const { run } = progress;
  if (!run || run.floor !== floor || run.results.length !== index || run.open || runState(run).status !== 'running') return false;
  store.set({ ...progress, run: { ...run, open: { ...puzzle, at: Date.now() } } });
  return true;
}

/**
 * Puts the next card of a floor's deck on the board, and says which one it is. Null if the run isn't waiting for one,
 * e.g. because another tab went on with it.
 */
function openNext<T extends OpenLine | OpenPosition>(floor: number, kind: Floor['kind'], open: (card: string, at: number) => T): T | null {
  const progress = store.get();
  const { run } = progress;
  const { kind: dealt, gate } = floorAt(floor) ?? {};
  if (!run || run.floor !== floor || run.open || dealt !== kind) return null;
  const { status, done } = runState(run);
  if (status !== 'running') return null;
  const opened = open(gate!.deck[done]!, Date.now());
  store.set({ ...progress, run: { ...run, open: opened } });
  return opened;
}

/** The next line of an opening floor. A line you left comes round again. */
export const openNextLine = (floor: number): OpenLine | null => openNext(floor, 'opening', (line, at) => ({ line, at }));

/** The next position of an endgame floor. One you left is behind you. */
export const openNextPosition = (floor: number): OpenPosition | null =>
  openNext(floor, 'endgame', (position, at) => ({ position, at }));

/** Saves the pop-ups that have become due. Does nothing when there's no news, so call it after any change. */
export function collectNotices(drills: DrillDay): void {
  const progress = store.get();
  const news = newNotices(getPuzzleProgress(), progress, drills, getGamesProgress().cards);
  if (news.length > 0) store.set({ ...progress, ...news.reduce<SystemLog>(tell, progress) });
}

export function dismissNotice(kind: Notice['kind']): void {
  const progress = store.get();
  store.set({ ...progress, notices: progress.notices.filter((n) => n.kind !== kind) });
}
