import { localDay } from '../lib/day';
import type { Position } from './positions';
import { dueDay, isDue, type Review } from './schedule';
import type { DrillProgress } from './store';

export const NEW_PER_DAY = 10;

export interface DrillDay {
  /** Today's reviews so far in any opening, oldest first. */
  done: readonly Review[];
  /** Longest overdue first. */
  due: readonly Position[];
  /** New positions for today, in line order. */
  fresh: readonly Position[];
  /** How many more new positions wait for another day. */
  waiting: number;
  /** Days until the next position you've reviewed comes back after today, or null if none will. */
  nextIn: number | null;
}

/** Today's reviews. They're worked out from your repertoire and the saved results, so nothing is dealt or stored. */
export function drillDay(positions: readonly Position[], { cards }: DrillProgress, now: number = Date.now()): DrillDay {
  const today = localDay(now);
  const reviewed = positions.flatMap((position) => {
    const card = cards[position.key];
    return card ? [{ position, card }] : [];
  });
  const unseen = positions.filter(({ key }) => !cards[key]);
  const all = Object.values(cards);
  const newToday = all.filter((card) => localDay(card.firstAt) === today).length;
  const fresh = unseen.slice(0, Math.max(0, NEW_PER_DAY - newToday));
  const later = reviewed.filter(({ card }) => !isDue(card, now)).map(({ card }) => dueDay(card) - today);
  return {
    done: all.filter((card) => localDay(card.at) === today).sort((a, b) => a.at - b.at),
    due: reviewed
      .filter(({ card }) => isDue(card, now))
      .sort((a, b) => dueDay(a.card) - dueDay(b.card))
      .map(({ position }) => position),
    fresh,
    waiting: unseen.length - fresh.length,
    nextIn: later.length > 0 ? Math.min(...later) : null,
  };
}
