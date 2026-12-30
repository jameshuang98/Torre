import { describe, expect, it } from 'vitest';
import type { DrillDay } from '../drills/today';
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

/** A day with this many opening reviews done and left. */
const reviews = (done: number, due = 0, fresh = 0): DrillDay =>
  ({ done: Array(done).fill({}), due: Array(due).fill({}), fresh: Array(fresh).fill({}), waiting: 0, nextIn: null }) as unknown as DrillDay;
const none = reviews(0);

describe('the Daily Quest', () => {
  it('needs 15 puzzles, solved or missed, and one finished gate run', () => {
    const mixed = [...attempts(10), ...attempts(4, { solved: false })];
    expect(dailyQuest(tried(mixed), floorAt(noon), none, {}, noon)).toMatchObject({ puzzles: 14, floorTried: true, complete: false });
    const enough = tried([...mixed, attempt({ solved: false })]);
    expect(dailyQuest(enough, EMPTY_ASCENT, none, {}, noon)).toMatchObject({ puzzles: 15, floorTried: false, complete: false });
    expect(dailyQuest(enough, floorAt(noon), none, {}, noon)).toMatchObject({ puzzles: 15, floorTried: true, complete: true });
  });

  it('starts over on a new local day', () => {
    const today = tried([...attempts(3, { at: lateYesterday }), ...attempts(15)]);
    expect(dailyQuest(today, floorAt(noon), none, {}, noon).complete).toBe(true);
    expect(dailyQuest(today, floorAt(lateYesterday), none, {}, noon)).toMatchObject({ puzzles: 15, floorTried: false });
    expect(dailyQuest(today, floorAt(noon), none, {}, earlyTomorrow)).toMatchObject({ puzzles: 0, floorTried: false, complete: false });
  });
});

describe('the quest’s opening reviews', () => {
  const rest = [tried(attempts(15)), floorAt(noon)] as const;
  const quest = (day: DrillDay) => dailyQuest(...rest, day, {}, noon);

  it('are done when nothing is due', () => {
    expect(quest(none)).toMatchObject({ reviews: { done: 0, goal: 0 }, complete: true });
  });

  it('are all of them on a day with fewer than 10', () => {
    expect(quest(reviews(0, 2, 1))).toMatchObject({ reviews: { done: 0, goal: 3 }, complete: false });
    expect(quest(reviews(2, 0, 1))).toMatchObject({ reviews: { done: 2, goal: 3 }, complete: false });
    expect(quest(reviews(3))).toMatchObject({ reviews: { done: 3, goal: 3 }, complete: true });
  });

  it('are 10 on a day with more', () => {
    expect(quest(reviews(0, 25))).toMatchObject({ reviews: { done: 0, goal: 10 }, complete: false });
    expect(quest(reviews(9, 16))).toMatchObject({ reviews: { done: 9, goal: 10 }, complete: false });
    expect(quest(reviews(10, 15))).toMatchObject({ reviews: { done: 10, goal: 10 }, complete: true });
    expect(quest(reviews(25))).toMatchObject({ reviews: { done: 10, goal: 10 }, complete: true });
  });

  it('don’t replace the other parts', () => {
    expect(dailyQuest(tried(attempts(14)), floorAt(noon), reviews(10), {}, noon).complete).toBe(false);
    expect(dailyQuest(rest[0], EMPTY_ASCENT, reviews(10), {}, noon).complete).toBe(false);
  });

  it('can’t undo a quest you’ve been told is complete', () => {
    const ascent = rest[1];
    const [notice] = newNotices(rest[0], ascent, none, {}, noon);
    const told = { ...ascent, ...tell(ascent, notice!) };
    expect(dailyQuest(rest[0], told, reviews(0, 0, 10), {}, noon)).toMatchObject({ reviews: { done: 0, goal: 10 }, complete: true });
    expect(newNotices(rest[0], told, reviews(0, 0, 10), {}, noon)).toEqual([]);
    expect(dailyQuest(rest[0], told, reviews(0, 0, 10), {}, earlyTomorrow).complete).toBe(false);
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
    ...newNotices(puzzles, ascent, none, {}, now).reduce((a, n) => ({ ...a, ...tell(a, n) }), ascent),
    notices: [],
  });

  it('announce the first rank once the rating settles, and not before', () => {
    expect(newNotices(rated(1100, 111), EMPTY_ASCENT, none, {}, noon)).toEqual([]);
    expect(newNotices(rated(1100, 110), EMPTY_ASCENT, none, {}, noon)).toEqual([{ kind: 'rank', rank: 'C', from: null }]);
    expect(newNotices(rated(700), EMPTY_ASCENT, none, {}, noon)).toEqual([{ kind: 'rank', rank: 'E', from: null }]);
  });

  it('announce a rank once, even when the rating wobbles around it', () => {
    const c = dismissAll(rated(1199), EMPTY_ASCENT);
    expect(newNotices(rated(1199), c, none, {}, noon)).toEqual([]);
    expect(newNotices(rated(1200), c, none, {}, noon)).toEqual([{ kind: 'rank', rank: 'B', from: 'C' }]);
    const b = dismissAll(rated(1200), c);
    for (const rating of [1200, 1190, 990, 1201]) expect(newNotices(rated(rating), b, none, {}, noon), `at ${rating}`).toEqual([]);
    expect(newNotices(rated(1400), b, none, {}, noon)).toEqual([{ kind: 'rank', rank: 'A', from: 'B' }]);
  });

  it('put two rank-ups you haven’t seen into one', () => {
    const c = dismissAll(rated(1100), EMPTY_ASCENT);
    const b = { ...c, ...tell(c, newNotices(rated(1200), c, none, {}, noon)[0]!) };
    const a = { ...b, ...tell(b, newNotices(rated(1400), b, none, {}, noon)[0]!) };
    expect(a.notices).toEqual([{ kind: 'rank', rank: 'A', from: 'C' }]);
    expect(newNotices(rated(1400), a, none, {}, noon)).toEqual([]);
  });

  it('announce a finished quest once a day', () => {
    const done = { ...rated(1100, 200), history: attempts(15) };
    const [notice, ...rest] = newNotices(done, floorAt(noon), none, {}, noon);
    expect(notice?.kind).toBe('quest');
    expect(rest).toEqual([]);
    const seen = dismissAll(done, floorAt(noon));
    expect(newNotices(done, seen, none, {}, noon)).toEqual([]);

    const nextDay = { ...done, history: [...done.history, ...attempts(15, { at: earlyTomorrow })] };
    expect(newNotices(nextDay, seen, none, {}, earlyTomorrow)).toEqual([]); // no floor yet that day
    expect(newNotices(nextDay, { ...seen, lastRunEndedAt: earlyTomorrow }, none, {}, earlyTomorrow)).toHaveLength(1);
  });
});
