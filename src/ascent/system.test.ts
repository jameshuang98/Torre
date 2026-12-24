import { describe, expect, it } from 'vitest';
import { EMPTY_PROGRESS, parseProgress, type Attempt, type PuzzleProgress } from '../puzzles/store';
import { newNotices, tell } from './notices';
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
/** A save from before solves were counted by theme: they come from its history. */
const solvedBefore = (history: Attempt[]) => parseProgress(JSON.stringify({ history }));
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
    const level = (solved: number) => skillLevel(solvedBefore(attempts(solved)), 'fork');
    expect(level(0)).toEqual({ level: 1, solved: 0, needed: 5 });
    expect(level(4)).toEqual({ level: 1, solved: 4, needed: 5 });
    expect(level(5)).toEqual({ level: 2, solved: 0, needed: 10 });
    expect(level(14)).toEqual({ level: 2, solved: 9, needed: 10 });
    expect(level(15)).toEqual({ level: 3, solved: 0, needed: 15 });
    expect(level(30)).toEqual({ level: 4, solved: 0, needed: 20 });
  });

  it('count only solved puzzles with the skill’s theme', () => {
    const progress = solvedBefore([
      ...attempts(3, { themes: ['mateIn1', 'mate'] }),
      ...attempts(2, { themes: ['mate', 'pin'] }),
      ...attempts(4, { themes: ['mate'], solved: false }),
      ...attempts(1, { themes: ['hangingPiece'] }),
    ]);
    expect(skillLevel(progress, 'mate')).toMatchObject({ level: 2, solved: 0 });
    expect(skillLevel(progress, 'pin')).toMatchObject({ level: 1, solved: 2 });
    expect(skillLevel(progress, 'hanging')).toMatchObject({ level: 1, solved: 1 });
    expect(skillLevel(progress, 'fork')).toMatchObject({ level: 1, solved: 0 });
  });
});

describe('System pop-ups', () => {
  /** Everything due is told, and then dismissed. */
  const dismissAll = (puzzles: PuzzleProgress, ascent: AscentProgress, now = noon): AscentProgress => ({
    ...newNotices(puzzles, ascent, now).reduce((a, n) => ({ ...a, ...tell(a, n) }), ascent),
    notices: [],
  });

  it('announce the first rank once the rating settles, and not before', () => {
    expect(newNotices(rated(1100, 111), EMPTY_ASCENT, noon)).toEqual([]);
    expect(newNotices(rated(1100, 110), EMPTY_ASCENT, noon)).toEqual([{ kind: 'rank', rank: 'C', from: null }]);
    expect(newNotices(rated(700), EMPTY_ASCENT, noon)).toEqual([{ kind: 'rank', rank: 'E', from: null }]);
  });

  it('announce a rank once, even when the rating wobbles around it', () => {
    const c = dismissAll(rated(1199), EMPTY_ASCENT);
    expect(newNotices(rated(1199), c, noon)).toEqual([]);
    expect(newNotices(rated(1200), c, noon)).toEqual([{ kind: 'rank', rank: 'B', from: 'C' }]);
    const b = dismissAll(rated(1200), c);
    for (const rating of [1200, 1190, 990, 1201]) expect(newNotices(rated(rating), b, noon), `at ${rating}`).toEqual([]);
    expect(newNotices(rated(1400), b, noon)).toEqual([{ kind: 'rank', rank: 'A', from: 'B' }]);
  });

  it('put two rank-ups you haven’t seen into one', () => {
    const c = dismissAll(rated(1100), EMPTY_ASCENT);
    const b = { ...c, ...tell(c, newNotices(rated(1200), c, noon)[0]!) };
    const a = { ...b, ...tell(b, newNotices(rated(1400), b, noon)[0]!) };
    expect(a.notices).toEqual([{ kind: 'rank', rank: 'A', from: 'C' }]);
    expect(newNotices(rated(1400), a, noon)).toEqual([]);
  });

  it('announce a finished quest once a day', () => {
    const done = { ...rated(1100, 200), history: attempts(15) };
    const [notice, ...rest] = newNotices(done, floorAt(noon), noon);
    expect(notice?.kind).toBe('quest');
    expect(rest).toEqual([]);
    const seen = dismissAll(done, floorAt(noon));
    expect(newNotices(done, seen, noon)).toEqual([]);

    const nextDay = { ...done, history: [...done.history, ...attempts(15, { at: earlyTomorrow })] };
    expect(newNotices(nextDay, seen, earlyTomorrow)).toEqual([]); // no floor yet that day
    expect(newNotices(nextDay, { ...seen, lastRunEndedAt: earlyTomorrow }, earlyTomorrow)).toHaveLength(1);
  });
});
