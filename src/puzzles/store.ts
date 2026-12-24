import { isNum, isRecord, parseRecord } from '../lib/guards';
import { createLocalStore } from '../lib/localStore';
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
  /** Puzzles you've ever solved with each Lichess theme tag. The history forgets old ones, this doesn't. */
  solvedByTheme: Readonly<Record<string, number>>;
  prefs: PuzzlePrefs;
}

export const EMPTY_PROGRESS: PuzzleProgress = {
  rating: INITIAL_RATING,
  history: [],
  solvedByTheme: {},
  prefs: { difficulty: 'normal', theme: null },
};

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

function countSolved(counts: Readonly<Record<string, number>>, attempts: readonly Attempt[]): Record<string, number> {
  const next = { ...counts };
  for (const { solved, themes } of attempts) if (solved) for (const theme of themes) next[theme] = (next[theme] ?? 0) + 1;
  return next;
}

/** Progress saved before these counts existed gets them from its history. */
function sanitizeCounts(value: unknown, history: readonly Attempt[]): Record<string, number> {
  if (!isRecord(value)) return countSolved({}, history);
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, number] => isNum(entry[1]) && entry[1] >= 0));
}

/** Reads whatever is stored, keeping every part that is still valid. */
export function parseProgress(raw: string | null): PuzzleProgress {
  const data = parseRecord(raw);
  if (!data) return EMPTY_PROGRESS;
  const history = Array.isArray(data.history)
    ? data.history.map(sanitizeAttempt).filter((a): a is Attempt => a !== null).slice(-HISTORY_CAP)
    : [];
  const prefs = isRecord(data.prefs) ? data.prefs : {};
  return {
    rating: sanitizeRating(data.rating),
    history,
    solvedByTheme: sanitizeCounts(data.solvedByTheme, history),
    prefs: {
      difficulty: isDifficulty(prefs.difficulty) ? prefs.difficulty : 'normal',
      theme: typeof prefs.theme === 'string' && prefs.theme !== '' ? prefs.theme : null,
    },
  };
}

const store = createLocalStore({ key: STORAGE_KEY, parse: parseProgress });

/** The current progress. The same object until something changes. */
export const getPuzzleProgress = store.get;
export const usePuzzleProgress = store.use;
/** Test helper: forget the cached value so the next read comes from localStorage. */
export const resetPuzzleProgressCache = store.resetCache;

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
    ratingBefore: current.rating.rating,
    ratingAfter: rating.rating,
    themes: [...input.themes],
    ms: Math.max(0, Math.round(input.ms)),
  };
  store.set({
    ...current,
    rating,
    history: [...current.history, attempt].slice(-HISTORY_CAP),
    solvedByTheme: countSolved(current.solvedByTheme, [attempt]),
  });
  return attempt;
}

export function setPuzzlePrefs(prefs: Partial<PuzzlePrefs>) {
  const current = getPuzzleProgress();
  store.set({ ...current, prefs: { ...current.prefs, ...prefs } });
}
