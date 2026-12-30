// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { dailyQuest, QUEST_PUZZLES } from '../ascent/quest';
import { collectNotices, EMPTY_ASCENT, getAscentProgress, resetAscentCache, STORAGE_KEY as ASCENT_KEY } from '../ascent/store';
import { drillDay } from '../drills/today';
import { EMPTY_PROGRESS, getPuzzleProgress, resetPuzzleProgressCache } from '../puzzles/store';
import type { Blunder, Game, GameReview } from './model';
import { blunderDay, blunderPuzzles } from './puzzles';
import { EMPTY_GAMES, GAMES_CAP, getGamesProgress, parseGames, recordBlunder, resetGamesCache, saveImport, saveReview, STORAGE_KEY } from './store';

const at = (date: number, hour = 12) => new Date(2026, 11, date, hour).getTime();
const me = { site: 'lichess', username: 'Me' } as const;
const game = (id: string, when: number, patch: Partial<Game> = {}): Game => ({
  ...me, id: `lichess-${id}`, url: `https://lichess.org/${id}`, you: 'w', opponent: 'them', speed: 'rapid', clock: '10+0', at: when, result: 'lost', moves: 'e4 e5', ...patch,
});

/** 22. Ne5 from the mockup's game, where 22. Rg3 is the only good move. */
const blunder: Blunder = {
  ply: 42,
  fen: 'r2q1r2/p4pkp/4p3/3n2bQ/PpN5/3R4/1P3PPP/3R2K1 w - - 2 22',
  before: { fen: 'r2q1r2/p3bpkp/4p3/3n3Q/PpN5/3R4/1P3PPP/3R2K1 b - - 1 21', move: 'e7g5' },
  played: 'c4e5',
  best: ['d3g3', 'h7h6'],
  reply: ['d5f4', 'd3d8'],
  bestScore: { kind: 'cp', cp: -11 },
  playedScore: { kind: 'cp', cp: -497 },
  from: 49,
  to: 14,
  second: 30,
};
const review: GameReview = { chances: [50, 49, 14], blunders: [blunder] };
const ids = () => getGamesProgress().games.map((g) => g.id.replace('lichess-', ''));
const reload = () => {
  resetGamesCache();
  return getGamesProgress();
};

beforeEach(() => {
  localStorage.clear();
  resetGamesCache();
  resetPuzzleProgressCache();
});

describe('saving games', () => {
  it('keeps a finished review through a later import, so no game is analyzed twice', () => {
    saveImport(me, [game('a', 1), game('b', 2)]);
    saveReview('lichess-a', review);
    saveImport(me, [game('a', 1), game('c', 3)]);
    expect(ids()).toEqual(['c', 'a']); // b is no longer among the latest, and was never reviewed
    expect(reload().games[1]!.review).toEqual(review);
    saveReview('lichess-a', { chances: [], blunders: [] });
    expect(getGamesProgress().games[1]!.review).toEqual(review);
    saveImport(me, [game('d', 4)]);
    expect(ids()).toEqual(['d', 'a']);
  });

  it('leaves another account’s games alone', () => {
    saveImport(me, [game('a', 1)]);
    const other = { site: 'chesscom', username: 'Me' } as const;
    saveImport(other, [game('b', 2, other)]);
    expect(ids()).toEqual(['b', 'a']);
    expect(getGamesProgress().account).toEqual(other);
    saveImport({ ...me, username: 'ME' }, [game('c', 3)]);
    expect(ids()).toEqual(['c', 'b']);
  });

  it('drops the oldest games past the cap', () => {
    saveImport(me, Array.from({ length: GAMES_CAP + 3 }, (_, i) => game(String(i), i)));
    expect(ids()).toHaveLength(GAMES_CAP);
    expect(ids().at(-1)).toBe('3');
  });

  it('reads back what it saved, and drops only what’s broken', () => {
    saveImport(me, [game('a', 1), game('b', 2)]);
    saveReview('lichess-a', review);
    recordBlunder('k', false, at(1));
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(parseGames(JSON.stringify(saved))).toEqual(getGamesProgress());
    saved.games[0].speed = 'bullet';
    saved.games[1].review.blunders[0].best = [];
    saved.cards.bad = { stability: -1 };
    const { games, cards } = parseGames(JSON.stringify(saved));
    expect(games.map((g) => [g.id, g.review])).toEqual([['lichess-a', undefined]]);
    expect(Object.keys(cards)).toEqual(['k']);
    for (const raw of [null, '', '[]', '{"games":3}']) expect(parseGames(raw)).toEqual(EMPTY_GAMES);
  });
});

describe('puzzles from your blunders', () => {
  const withReview = (...reviews: GameReview[]) => reviews.map((r, i) => ({ ...game(String(i), 100 - i), review: r }));

  it('are the blunders with one clearly best move, each position once', () => {
    const vague = { ...blunder, fen: blunder.fen.replace('w - -', 'b - -'), second: 45 };
    const puzzles = blunderPuzzles(withReview({ chances: [], blunders: [vague, blunder] }, { chances: [], blunders: [blunder] }));
    expect(puzzles).toHaveLength(1);
    expect(puzzles[0]).toMatchObject({ fen: blunder.before!.fen, moves: ['e7g5', 'd3g3'], game: { id: 'lichess-0' } });
  });

  it('come back after a miss, on the opening reviews’ schedule, and not after being solved first time', () => {
    const puzzles = blunderPuzzles(withReview(review));
    const key = puzzles[0]!.key;
    const dealt = (now: number) => {
      const { due, fresh } = blunderDay(puzzles, getGamesProgress().cards, now);
      return { due: due.length, fresh: fresh.length };
    };
    expect(dealt(at(1))).toEqual({ due: 0, fresh: 1 });
    expect(recordBlunder(key, false, at(1)).interval).toBe(1);
    expect(dealt(at(1))).toEqual({ due: 0, fresh: 0 });
    expect(dealt(at(2))).toEqual({ due: 1, fresh: 0 });
    const again = recordBlunder(key, true, at(2));
    expect(dealt(at(2 + again.interval - 1))).toEqual({ due: 0, fresh: 0 });
    expect(dealt(at(2 + again.interval))).toEqual({ due: 1, fresh: 0 });

    localStorage.clear();
    reload();
    recordBlunder(key, true, at(1));
    for (const day of [1, 2, 5, 30]) expect(dealt(at(day))).toEqual({ due: 0, fresh: 0 });
  });

  it('open again when you make the same blunder in a later game', () => {
    const key = blunderPuzzles(withReview(review))[0]!.key;
    recordBlunder(key, true, at(1));
    const later = blunderPuzzles([{ ...game('new', at(10)), review }]);
    const { cards } = getGamesProgress();
    expect(blunderDay(later, cards, at(10)).due).toHaveLength(1);
    const again = recordBlunder(key, true, at(10, 13));
    expect(blunderDay(later, getGamesProgress().cards, at(10, 14)).due).toHaveLength(0);
    expect(blunderDay(later, getGamesProgress().cards, at(10 + again.interval)).due).toHaveLength(1);
  });

  it('can finish the Daily Quest, and the System says so', () => {
    localStorage.setItem(ASCENT_KEY, JSON.stringify({ cleared: [], lastRunEndedAt: Date.now() }));
    resetAscentCache();
    for (let i = 0; i < QUEST_PUZZLES; i++) {
      expect(getAscentProgress().notices).toEqual([]);
      recordBlunder(`k${i}`, true);
      collectNotices(drillDay([], {}));
    }
    expect(getAscentProgress().notices).toMatchObject([{ kind: 'quest' }]);
  });

  it('count toward the Daily Quest once a day each, and leave your rating, rank and skills alone', () => {
    const quest = (now: number) => dailyQuest(EMPTY_PROGRESS, { ...EMPTY_ASCENT, lastRunEndedAt: now }, drillDay([], {}), getGamesProgress().cards, now);
    for (let i = 0; i < QUEST_PUZZLES - 1; i++) recordBlunder(`k${i}`, i % 2 === 0, at(1));
    recordBlunder('k0', false, at(1, 13)); // again on the same day
    expect(quest(at(1))).toMatchObject({ puzzles: QUEST_PUZZLES - 1, complete: false });
    recordBlunder('last', false, at(1));
    expect(quest(at(1))).toMatchObject({ puzzles: QUEST_PUZZLES, complete: true });
    expect(quest(at(2)).puzzles).toBe(0);
    expect(getPuzzleProgress()).toEqual(EMPTY_PROGRESS);
  });
});
