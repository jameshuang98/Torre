import { localDay } from '../lib/day';
import type { Position } from './positions';
import { dueDay, isDue, type Cards, type Review } from './schedule';

export const NEW_PER_DAY = 10;

/** A day of reviews: of your openings, or of whatever else has a key and a card. */
export interface DrillDay<T extends { key: string } = Position> {
  /** Today's reviews so far, oldest first. */
  done: readonly Review[];
  /** Longest overdue first. */
  due: readonly T[];
  /** New ones for today, in the order given. */
  fresh: readonly T[];
  /** How many more new ones wait for another day. */
  waiting: number;
  /** Days until the next one you've reviewed comes back after today, or null if none will. */
  nextIn: number | null;
}

/** The cards whose last review was on that day, oldest first. */
export function reviewedOn(cards: Cards, now: number): Review[] {
  return Object.values(cards)
    .filter((card) => localDay(card.at) === localDay(now))
    .sort((a, b) => a.at - b.at);
}

/** Today's reviews. They're worked out from what there is to review and the saved results, so nothing is dealt or stored. */
export function drillDay<T extends { key: string }>(items: readonly T[], cards: Cards, now: number = Date.now()): DrillDay<T> {
  const today = localDay(now);
  const reviewed = items.flatMap((item) => {
    const card = cards[item.key];
    return card ? [{ item, card }] : [];
  });
  const unseen = items.filter(({ key }) => !cards[key]);
  const newToday = Object.values(cards).filter((card) => localDay(card.firstAt) === today).length;
  const fresh = unseen.slice(0, Math.max(0, NEW_PER_DAY - newToday));
  const later = reviewed.filter(({ card }) => !isDue(card, now)).map(({ card }) => dueDay(card) - today);
  return {
    done: reviewedOn(cards, now),
    due: reviewed
      .filter(({ card }) => isDue(card, now))
      .sort((a, b) => dueDay(a.card) - dueDay(b.card))
      .map(({ item }) => item),
    fresh,
    waiting: unseen.length - fresh.length,
    nextIn: later.length > 0 ? Math.min(...later) : null,
  };
}
