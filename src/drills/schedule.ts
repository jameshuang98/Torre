import { createEmptyCard, fsrs, Rating, State } from 'ts-fsrs';
import { DAY_MS, localDay } from '../lib/day';
import { isNum, isRecord } from '../lib/guards';

/** What your reviews of one position add up to. */
export interface Review {
  /** How long the memory lasts and how hard the position is for you, as FSRS measures them. */
  stability: number;
  difficulty: number;
  /** When you last reviewed it (ms since the epoch). */
  at: number;
  /** Whole days from that review to the next one. */
  interval: number;
  /** That review was right first time. */
  right: boolean;
  /** You've had it right first time at least once. */
  everRight: boolean;
  firstAt: number;
}

/** Results by key: a position in your repertoire, or a blunder of yours. One you've never reviewed isn't here. */
export type Cards = Readonly<Record<string, Review>>;

const scheduler = fsrs({ enable_short_term: false, enable_fuzz: false });

/**
 * ts-fsrs counts the days between reviews in UTC, so it only ever sees whole local days. With real times,
 * an evening in New York and the next morning would be the same day to it, and the memory wouldn't grow.
 */
const asDate = (day: number) => new Date(day * DAY_MS);

export const dueDay = (review: Review): number => localDay(review.at) + review.interval;

export const isDue = (review: Review, now: number): boolean => dueDay(review) <= localDay(now);

/** Schedules the next review from how this one went. `prev` is null for a new position. */
export function review(prev: Review | null, right: boolean, at: number): Review {
  const today = asDate(localDay(at));
  const empty = createEmptyCard(today);
  const card = prev
    ? {
        ...empty,
        stability: prev.stability,
        difficulty: prev.difficulty,
        state: State.Review,
        last_review: asDate(localDay(prev.at)),
        due: asDate(dueDay(prev)),
        scheduled_days: prev.interval,
      }
    : empty;
  const next = scheduler.next(card, today, right ? Rating.Good : Rating.Again).card;
  return {
    stability: next.stability,
    difficulty: next.difficulty,
    at,
    interval: next.scheduled_days,
    right,
    everRight: right || (prev?.everRight ?? false),
    firstAt: prev?.firstAt ?? at,
  };
}

/**
 * The cards after one more result. A card that isn't due keeps the result it has, so only the first one
 * counts, even with the page open in two tabs.
 */
export function addResult(cards: Cards, key: string, right: boolean, at: number): Cards {
  const prev = cards[key] ?? null;
  return prev && !isDue(prev, at) ? cards : { ...cards, [key]: review(prev, right, at) };
}

function parseReview(value: unknown): Review | null {
  if (!isRecord(value)) return null;
  const { stability, difficulty, at, interval, right, everRight, firstAt } = value;
  if (!isNum(stability) || stability <= 0 || !isNum(difficulty) || difficulty < 1 || difficulty > 10) return null;
  if (!isNum(at) || !isNum(firstAt) || !isNum(interval) || !Number.isInteger(interval) || interval < 1) return null;
  if (typeof right !== 'boolean' || typeof everRight !== 'boolean') return null;
  return { stability, difficulty, at, interval, right, everRight, firstAt };
}

/** Reads saved cards, keeping every one that is still valid. */
export function parseCards(value: unknown): Cards {
  const cards = Object.entries(isRecord(value) ? value : {})
    .map(([key, card]) => [key, parseReview(card)] as const)
    .filter((entry): entry is [string, Review] => entry[1] !== null);
  return Object.fromEntries(cards);
}
