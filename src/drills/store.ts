import { isRecord, parseRecord } from '../lib/guards';
import { createLocalStore } from '../lib/localStore';
import { addResult, parseCards, type Cards, type Review } from './schedule';

/** Your opening reviews, and the openings you've opened or practiced, saved in localStorage. */
export const STORAGE_KEY = 'torre:drills:v1';

export interface DrillProgress {
  /** By position key (see positions.ts). */
  cards: Cards;
  /** By opening slug. What you've drilled is worked out from the cards (mastery.ts), never stored. */
  openings: Readonly<Record<string, 'seen' | 'studied'>>;
}

export const EMPTY_DRILLS: DrillProgress = { cards: {}, openings: {} };

/** Reads whatever is stored, keeping every part that is still valid. */
export function parseDrills(raw: string | null): DrillProgress {
  const data = parseRecord(raw);
  if (!data) return EMPTY_DRILLS;
  const openings = Object.entries(isRecord(data.openings) ? data.openings : {}).filter(
    (entry): entry is [string, 'seen' | 'studied'] => entry[1] === 'seen' || entry[1] === 'studied',
  );
  return { cards: parseCards(data.cards), openings: Object.fromEntries(openings) };
}

const store = createLocalStore({ key: STORAGE_KEY, parse: parseDrills });

export const getDrillProgress = store.get;
export const useDrillProgress = store.use;
/** Test helper: forget the cached value so the next read comes from localStorage. */
export const resetDrillCache = store.resetCache;

/** Saves how a review went, and returns the result that counts (see addResult). */
export function recordReview(key: string, right: boolean, at: number = Date.now()): Review {
  const progress = store.get();
  const cards = addResult(progress.cards, key, right, at);
  if (cards !== progress.cards) store.set({ ...progress, cards });
  return cards[key]!;
}

function mark(slug: string, level: 'seen' | 'studied') {
  const progress = store.get();
  const saved = progress.openings[slug];
  if (saved === level || saved === 'studied') return;
  store.set({ ...progress, openings: { ...progress.openings, [slug]: level } });
}

export const markSeen = (slug: string) => mark(slug, 'seen');
export const markStudied = (slug: string) => mark(slug, 'studied');
