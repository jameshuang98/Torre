import { describe, expect, it } from 'vitest';
import { EMPTY_PROGRESS, type Attempt, type PuzzleProgress } from '../puzzles/store';
import { announce, pendingNotices } from './notices';
import { dailyQuest } from './quest';
import { skillLevel } from './skills';
import { EMPTY_ASCENT, type AscentProgress } from './store';

const noon = new Date(2026, 11, 24, 12).getTime();
const lateYesterday = new Date(2026, 11, 23, 23, 59).getTime();
const earlyTomorrow = new Date(2026, 11, 25, 0, 1).getTime();

const attempt = (patch: Partial<Attempt> = {}): Attempt => ({
  id: 'a',
  solved: true,
  at: noon,
  puzzleRating: 700,
  ratingBefore: 700,
  ratingAfter: 710,
  themes: ['fork'],
  ms: 1,
  ...patch,
});
const attempts = (n: number, patch: Partial<Attempt> = {}) => Array.from({ length: n }, () => attempt(patch));
const tried = (history: Attempt[]): PuzzleProgress => ({ ...EMPTY_PROGRESS, history });
const rated = (rating: number, rd = 80): PuzzleProgress => ({ ...EMPTY_PROGRESS, rating: { rating, rd, volatility: 0.06 } });
const floorAt = (at: number): AscentProgress => ({ ...EMPTY_ASCENT, lastRunEndedAt: at });

describe('the Daily Quest', () => {
  it('needs 15 puzzles, solved or missed, and one finished gate run', () => {
    const mixed = [...attempts(10), ...attempts(4, { solved: false })];
    expect(dailyQuest(tried(mixed), floorAt(noon), noon)).toMatchObject({ puzzles: 14, floorTried: true, complete: false });
    const enough = tried([...mixed, attempt({ solved: false })]);
    expect(dailyQuest(enough, EMPTY_ASCENT, noon)).toMatchObject({ puzzles: 15, floorTried: false, complete: false });
    expect(dailyQuest(enough, floorAt(noon), noon)).toMatchObject({ puzzles: 15, floorTried: true, complete: true });
  });

  it('starts over on a new local day', () => {
    const today = tried([...attempts(3, { at: lateYesterday }), ...attempts(15)]);
    expect(dailyQuest(today, floorAt(noon), noon).complete).toBe(true);
    expect(dailyQuest(today, floorAt(lateYesterday), noon)).toMatchObject({ puzzles: 15, floorTried: false });
    expect(dailyQuest(today, floorAt(noon), earlyTomorrow)).toMatchObject({ puzzles: 0, floorTried: false, complete: false });
  });
});

describe('skill levels', () => {
  it('rise at 5, 15 and 30 solved puzzles', () => {
    const level = (solved: number) => skillLevel(attempts(solved), 'fork');
    expect(level(0)).toEqual({ level: 1, solved: 0, needed: 5 });
    expect(level(4)).toEqual({ level: 1, solved: 4, needed: 5 });
    expect(level(5)).toEqual({ level: 2, solved: 0, needed: 10 });
    expect(level(14)).toEqual({ level: 2, solved: 9, needed: 10 });
    expect(level(15)).toEqual({ level: 3, solved: 0, needed: 15 });
    expect(level(30)).toEqual({ level: 4, solved: 0, needed: 20 });
  });

  it('count only solved puzzles with the skill’s theme', () => {
    const history = [
      ...attempts(3, { themes: ['mateIn1', 'mate'] }),
      ...attempts(2, { themes: ['mate', 'pin'] }),
      ...attempts(4, { themes: ['mate'], solved: false }),
      ...attempts(1, { themes: ['hangingPiece'] }),
    ];
    expect(skillLevel(history, 'mate')).toMatchObject({ level: 2, solved: 0 });
    expect(skillLevel(history, 'pin')).toMatchObject({ level: 1, solved: 2 });
    expect(skillLevel(history, 'hanging')).toMatchObject({ level: 1, solved: 1 });
    expect(skillLevel(history, 'fork')).toMatchObject({ level: 1, solved: 0 });
  });
});

describe('System pop-ups', () => {
  const dismissAll = (puzzles: PuzzleProgress, ascent: AscentProgress, now = noon): AscentProgress =>
    pendingNotices(puzzles, ascent, now).reduce((a, n) => ({ ...a, announced: announce(a.announced, n) }), ascent);

  it('announce the first rank once the rating settles, and not before', () => {
    expect(pendingNotices(rated(1100, 111), EMPTY_ASCENT, noon)).toEqual([]);
    expect(pendingNotices(rated(1100, 110), EMPTY_ASCENT, noon)).toEqual([{ kind: 'rank', rank: 'C', from: null }]);
    expect(pendingNotices(rated(700), EMPTY_ASCENT, noon)).toEqual([{ kind: 'rank', rank: 'E', from: null }]);
  });

  it('announce a rank once, even when the rating wobbles around it', () => {
    const c = dismissAll(rated(1199), EMPTY_ASCENT);
    expect(pendingNotices(rated(1199), c, noon)).toEqual([]);
    expect(pendingNotices(rated(1200), c, noon)).toEqual([{ kind: 'rank', rank: 'B', from: 'C' }]);
    const b = dismissAll(rated(1200), c);
    for (const rating of [1200, 1190, 990, 1201]) expect(pendingNotices(rated(rating), b, noon), `at ${rating}`).toEqual([]);
    expect(pendingNotices(rated(1400), b, noon)).toEqual([{ kind: 'rank', rank: 'A', from: 'B' }]);
  });

  it('never forget a higher rank when a lower one is dismissed late', () => {
    expect(announce({ rank: 'B', questDay: null }, { kind: 'rank', rank: 'C', from: null })).toEqual({ rank: 'B', questDay: null });
  });

  it('announce a finished quest once a day', () => {
    const done = { ...rated(1100, 200), history: attempts(15) };
    const [notice, ...rest] = pendingNotices(done, floorAt(noon), noon);
    expect(notice?.kind).toBe('quest');
    expect(rest).toEqual([]);
    const seen = dismissAll(done, floorAt(noon));
    expect(pendingNotices(done, seen, noon)).toEqual([]);

    const nextDay = { ...done, history: [...done.history, ...attempts(15, { at: earlyTomorrow })] };
    expect(pendingNotices(nextDay, seen, earlyTomorrow)).toEqual([]); // no floor yet that day
    expect(pendingNotices(nextDay, { ...seen, lastRunEndedAt: earlyTomorrow }, earlyTomorrow)).toHaveLength(1);
  });
});
