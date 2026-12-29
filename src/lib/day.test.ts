import { afterEach, describe, expect, it, vi } from 'vitest';
import { localDay } from './day';

describe('localDay', () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ['America/New_York', 300],
    ['Pacific/Auckland', -780],
    ['UTC', 0],
  ])('goes up by one at each local midnight in %s, even when the clocks change', (zone, offset) => {
    vi.stubEnv('TZ', zone);
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe(offset);
    const day = (month: number, date: number, hour: number, minute = 0) => localDay(new Date(2026, month, date, hour, minute).getTime());
    expect(day(0, 1, 0)).toBe(Date.UTC(2026, 0, 1) / 864e5);
    // Both zones change their clocks in these weeks.
    for (const month of [2, 3, 8, 10]) {
      for (let date = 1; date < 20; date++) {
        expect(day(month, date, 23, 59)).toBe(day(month, date, 0));
        expect(day(month, date + 1, 0)).toBe(day(month, date, 0) + 1);
      }
    }
  });
});
