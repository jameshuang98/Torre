import { useSyncExternalStore } from 'react';
import { INITIAL_RATING, MAX_RD, ratePuzzle, type RatingState } from './rating';
import { isDifficulty, type Difficulty } from './select';

/**
 * Your puzzle rating, attempt history and trainer settings, saved in
 * localStorage. Ascent reads the rating from here too.
 */
export const STORAGE_KEY = 'torre:puzzles:v1';
/** The oldest attempts are dropped past this many. */
export const HISTORY_CAP = 2000;

export interface Attempt {
  id: string;
  solved: boolean;
  /** When the puzzle ended (ms since the epoch). */
  at: number;
  puzzleRating: number;
  ratingBefore: number;
  ratingAfter: number;
  themes: string[];
  /** Time spent, from your first turn to the result. */
  ms: number;
}

export interface PuzzlePrefs {
  difficulty: Difficulty;
  /** A Lichess theme tag, or null for any theme. */
  theme: string | null;
}

export interface PuzzleProgress {
  rating: RatingState;
  /** Oldest first. */
  history: readonly Attempt[];
  prefs: PuzzlePrefs;
}

export const EMPTY_PROGRESS: PuzzleProgress = {
  rating: INITIAL_RATING,
  history: [],
  prefs: { difficulty: 'normal', theme: null },
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isNum = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function sanitizeRating(value: unknown): RatingState {
  if (!isRecord(value)) return INITIAL_RATING;
  const { rating, rd, volatility } = value;
  if (!isNum(rating) || !isNum(rd) || !isNum(volatility)) return INITIAL_RATING;
  if (rating < 0 || rating > 4000 || rd <= 0 || rd > MAX_RD || volatility <= 0 || volatility >= 1) return INITIAL_RATING;
  return { rating, rd, volatility };
}

function sanitizeAttempt(value: unknown): Attempt | null {
  if (!isRecord(value)) return null;
  const { id, solved, at, puzzleRating, ratingBefore, ratingAfter, themes, ms } = value;
  if (typeof id !== 'string' || typeof solved !== 'boolean') return null;
  if (!isNum(at) || !isNum(puzzleRating) || !isNum(ratingBefore) || !isNum(ratingAfter) || !isNum(ms)) return null;
  const tags = Array.isArray(themes) ? themes.filter((t): t is string => typeof t === 'string') : [];
  return { id, solved, at, puzzleRating, ratingBefore, ratingAfter, themes: tags, ms };
}

/** Reads whatever is stored, keeping every part that is still valid. */
export function parseProgress(raw: string | null): PuzzleProgress {
  if (raw === null) return EMPTY_PROGRESS;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return EMPTY_PROGRESS;
  }
  if (!isRecord(data)) return EMPTY_PROGRESS;
  const history = Array.isArray(data.history)
    ? data.history.map(sanitizeAttempt).filter((a): a is Attempt => a !== null).slice(-HISTORY_CAP)
    : [];
  const prefs = isRecord(data.prefs) ? data.prefs : {};
  return {
    rating: sanitizeRating(data.rating),
    history,
    prefs: {
      difficulty: isDifficulty(prefs.difficulty) ? prefs.difficulty : 'normal',
      theme: typeof prefs.theme === 'string' && prefs.theme !== '' ? prefs.theme : null,
    },
  };
}

const listeners = new Set<() => void>();
let cache: PuzzleProgress | null = null;

function storageGet(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null; // storage blocked
  }
}

/** The current progress. The same object until something changes, as useSyncExternalStore needs. */
export function getPuzzleProgress(): PuzzleProgress {
  cache ??= parseProgress(storageGet());
  return cache;
}

function write(next: PuzzleProgress) {
  cache = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked (e.g. private mode): keep the in-memory copy.
  }
  for (const listener of listeners) listener();
}

/** Another tab changed (or cleared, key === null) storage: re-read on next access. */
function onStorage(e: StorageEvent) {
  if (e.key === STORAGE_KEY || e.key === null) {
    cache = null;
    for (const listener of listeners) listener();
  }
}

// Listen for as long as the module is loaded, not only while a page is subscribed:
// otherwise a page that comes back would see (and then save over) an out-of-date copy.
if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface AttemptInput {
  id: string;
  solved: boolean;
  puzzleRating: number;
  themes: readonly string[];
  ms: number;
  /** Defaults to now. */
  at?: number;
}

/** Rates one puzzle result, saves it, and returns the saved attempt (with the rating before and after). */
export function recordAttempt(input: AttemptInput): Attempt {
  const current = getPuzzleProgress();
  const rating = ratePuzzle(current.rating, input.puzzleRating, input.solved);
  const attempt: Attempt = {
    id: input.id,
    solved: input.solved,
    at: input.at ?? Date.now(),
    puzzleRating: input.puzzleRating,
    ratingBefore: round2(current.rating.rating),
    ratingAfter: round2(rating.rating),
    themes: [...input.themes],
    ms: Math.max(0, Math.round(input.ms)),
  };
  write({ ...current, rating, history: [...current.history, attempt].slice(-HISTORY_CAP) });
  return attempt;
}

export function setPuzzlePrefs(prefs: Partial<PuzzlePrefs>) {
  const current = getPuzzleProgress();
  write({ ...current, prefs: { ...current.prefs, ...prefs } });
}

/** Test helper: forget the cached value so the next read comes from localStorage. */
export function resetPuzzleProgressCache() {
  cache = null;
}

export function usePuzzleProgress(): PuzzleProgress {
  return useSyncExternalStore(subscribe, getPuzzleProgress, () => EMPTY_PROGRESS);
}
