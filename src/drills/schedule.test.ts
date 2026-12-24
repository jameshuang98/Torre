import { afterEach, describe, expect, it, vi } from 'vitest';
import { dueDay, isDue, review, type Review } from './schedule';
import { localDay } from '../lib/day';

const at = (date: number, hour = 12, minute = 0) => new Date(2026, 11, date, hour, minute).getTime();
/** Reviews a new position on 1 December and then each time it comes due. */
function drill(results: string): Review[] {
  const reviews: Review[] = [];
  let when = at(1);
  for (const result of results) {
    const next = review(reviews.at(-1) ?? null, result === '+', when);
    reviews.push(next);
    const due = new Date(when);
    due.setDate(due.getDate() + next.interval);
    when = due.getTime();
  }
  return reviews;
}
const intervals = (results: string) => drill(results).map((r) => r.interval);

describe('review', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('spaces right answers further and further apart', () => {
    expect(intervals('+++')).toEqual([3, 14, 57]);
  });

  it('brings a missed position back sooner than a right one, whether it’s new or not', () => {
    expect(intervals('-')).toEqual([1]);
    expect(intervals('+++-').at(-1)).toBe(3);
    for (const before of ['', '+', '-', '++', '+-', '+++']) {
      expect(intervals(before + '-').at(-1), `after "${before}"`).toBeLessThan(intervals(before + '+').at(-1)!);
    }
  });

  it('remembers that you had it right once, and when you started', () => {
    expect(drill('-').at(-1)).toMatchObject({ right: false, everRight: false, firstAt: at(1) });
    expect(drill('-+-').at(-1)).toMatchObject({ right: false, everRight: true, firstAt: at(1) });
  });

  it('counts an evening and the next morning as a day apart, in every timezone', () => {
    const later = (zone: string) => {
      vi.stubEnv('TZ', zone);
      const evening = review(null, false, at(1, 21));
      expect(isDue(evening, at(1, 23, 59))).toBe(false);
      expect(isDue(evening, at(2, 0))).toBe(true);
      expect(dueDay(evening)).toBe(localDay(at(2)));
      return review(evening, true, at(2, 7));
    };
    const utc = later('UTC');
    expect(utc.stability).toBeGreaterThan(1);
    for (const zone of ['America/New_York', 'America/Los_Angeles', 'Asia/Tokyo', 'Pacific/Auckland']) {
      const { stability, interval } = later(zone);
      expect({ zone, stability, interval }).toEqual({ zone, stability: utc.stability, interval: utc.interval });
    }
  });
});
