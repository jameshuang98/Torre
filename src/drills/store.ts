import { isNum, isRecord, parseRecord } from '../lib/guards';
import { createLocalStore } from '../lib/localStore';
import { isDue, review, type Review } from './schedule';

/** Your opening reviews, and the openings you've opened or practiced, saved in localStorage. */
export const STORAGE_KEY = 'torre:drills:v1';

export interface DrillProgress {
  /** By position key (see positions.ts). A position you've never reviewed isn't here. */
  cards: Readonly<Record<string, Review>>;
  /** By opening slug. What you've drilled is worked out from the cards (mastery.ts), never stored. */
  openings: Readonly<Record<string, 'seen' | 'studied'>>;
}

export const EMPTY_DRILLS: DrillProgress = { cards: {}, openings: {} };

function parseReview(value: unknown): Review | null {
  if (!isRecord(value)) return null;
  const { stability, difficulty, at, interval, right, everRight, firstAt } = value;
  if (!isNum(stability) || stability <= 0 || !isNum(difficulty) || difficulty < 1 || difficulty > 10) return null;
  if (!isNum(at) || !isNum(firstAt) || !isNum(interval) || !Number.isInteger(interval) || interval < 1) return null;
  if (typeof right !== 'boolean' || typeof everRight !== 'boolean') return null;
  return { stability, difficulty, at, interval, right, everRight, firstAt };
}

/** Reads whatever is stored, keeping every part that is still valid. */
export function parseDrills(raw: string | null): DrillProgress {
  const data = parseRecord(raw);
  if (!data) return EMPTY_DRILLS;
  const cards = Object.entries(isRecord(data.cards) ? data.cards : {})
    .map(([key, value]) => [key, parseReview(value)] as const)
    .filter((entry): entry is [string, Review] => entry[1] !== null);
  const openings = Object.entries(isRecord(data.openings) ? data.openings : {}).filter(
    (entry): entry is [string, 'seen' | 'studied'] => entry[1] === 'seen' || entry[1] === 'studied',
  );
  return { cards: Object.fromEntries(cards), openings: Object.fromEntries(openings) };
}

const store = createLocalStore({ key: STORAGE_KEY, parse: parseDrills });

export const getDrillProgress = store.get;
export const useDrillProgress = store.use;
/** Test helper: forget the cached value so the next read comes from localStorage. */
export const resetDrillCache = store.resetCache;

/**
 * Saves how a review went, and returns it. A position that isn't due keeps the result it has,
 * so only the first one counts, even with the page open in two tabs.
 */
export function recordReview(key: string, right: boolean, at: number = Date.now()): Review {
  const progress = store.get();
  const prev = progress.cards[key] ?? null;
  if (prev && !isDue(prev, at)) return prev;
  const next = review(prev, right, at);
  store.set({ ...progress, cards: { ...progress.cards, [key]: next } });
  return next;
}

function mark(slug: string, level: 'seen' | 'studied') {
  const progress = store.get();
  const saved = progress.openings[slug];
  if (saved === level || saved === 'studied') return;
  store.set({ ...progress, openings: { ...progress.openings, [slug]: level } });
}

export const markSeen = (slug: string) => mark(slug, 'seen');
export const markStudied = (slug: string) => mark(slug, 'studied');
