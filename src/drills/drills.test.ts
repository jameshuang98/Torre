import { describe, expect, it, vi } from 'vitest';
import { moveLabel } from '../chess/pgn';
import { buildOpening, type OpeningSource } from '../openings/model';
import { OPENINGS, SOURCES } from '../openings/registry';
import { masteryOf } from './mastery';
import { openingPositions, positionsIn, repertoirePositions, reviewLine, type Position } from './positions';
import { review, type Review } from './schedule';
import { EMPTY_DRILLS, type DrillProgress } from './store';
import { drillDay } from './today';

vi.mock('../openings/registry', async (original) => {
  const real = await original<typeof import('../openings/registry')>();
  return {
    ...real,
    getOpening: (slug: string) => {
      if (slug === 'broken') throw new Error('Illegal move');
      return real.getOpening(slug);
    },
  };
});

const at = (date: number, hour = 12) => new Date(2026, 11, date, hour).getTime();
const sans = ({ answers }: Position) => answers.map((a) => a.move.san);
const after = (positions: readonly Position[], ...path: string[]) =>
  positions.find((p) => p.path.map((m) => m.san).join(' ') === path.join(' '));

/** An opening with these lines. */
const openingWith = (pgn: string, patch: Partial<OpeningSource> = {}) =>
  buildOpening({ ...SOURCES[0]!.source, slug: 'test', name: 'Test', side: 'white', keyPlies: 1, pgn, ...patch });

describe('positions', () => {
  it('are the ones where it’s your move, in line order, each once', () => {
    const opening = openingWith(`[Line "Main"]
1. e4 e5 2. Nf3 Nc6 3. Bc4 *

[Line "Other"]
1. e4 e5 2. Nf3 d6 3. d4 *`);
    expect(positionsIn(opening).map(sans)).toEqual([['e4'], ['Nf3'], ['Bc4'], ['d4']]);
    const black = openingWith('[Line "Main"]\n1. e4 e5 2. Nf3 Nc6 3. Bc4 *', { side: 'black' });
    expect(positionsIn(black).map(sans)).toEqual([['e5'], ['Nc6']]);
  });

  it('are one position when two move orders reach it, with the note either line gives', () => {
    const positions = positionsIn(
      openingWith(`[Line "Main"]
1. d4 d5 2. Nf3 Nf6 3. Bf4 *

[Line "Other order"]
1. d4 Nf6 2. Nf3 d5 3. Bf4 { The London bishop. } *`),
    );
    const bishop = positions.filter((p) => sans(p).includes('Bf4'));
    expect(bishop).toHaveLength(1);
    expect(bishop[0]!.answers[0].move.note?.text).toBe('The London bishop.');
    expect(bishop[0]!.answers[0].lines.map((l) => l.name)).toEqual(['Main', 'Other order']);
  });

  it('take every right move from the lines that share them', () => {
    const fork = after(openingPositions('caro-kann'), 'e4', 'c6', 'd4', 'd5')!;
    expect(sans(fork)).toEqual(['e5', 'exd5', 'Nc3']);
    expect(fork.answers.map((a) => a.lines.map((l) => l.name))).toEqual([
      ['Advance Variation (Short System)'],
      ['Exchange Variation'],
      ['Trap: smothered mate on d6'],
    ]);
  });

  it('are shared across openings', () => {
    const slugs = ['caro-kann', 'london-system', 'italian-game'];
    const [first, ...rest] = repertoirePositions(slugs);
    expect(sans(first!)).toEqual(['e4', 'd4']);
    expect(first!.answers.map((a) => a.lines.map((l) => l.opening))).toMatchObject([
      expect.arrayContaining(['Caro-Kann Defense', 'Italian Game']),
      expect.arrayContaining(['London System']),
    ]);
    expect(rest.some((p) => p.key === first!.key)).toBe(false);
    expect(repertoirePositions(slugs)).toHaveLength(slugs.reduce((n, s) => n + openingPositions(s).length, 0) - 2);
  });

  it('leave out a trap set against you, and keep one you set', () => {
    const pgn = (by: string) => `[Line "Main"]
1. e4 e5 2. Nf3 *

[Line "Trap"]
[Kind "trap"]
[TrapSetBy "${by}"]
1. e4 e5 2. Bc4 *`;
    expect(positionsIn(openingWith(pgn('black'))).map(sans)).toEqual([['e4'], ['Nf3']]);
    expect(positionsIn(openingWith(pgn('white'))).map(sans)).toEqual([['e4'], ['Nf3', 'Bc4']]);
  });

  it('never drill a mistake, in any opening', () => {
    for (const { slug } of OPENINGS) {
      const positions = openingPositions(slug);
      expect(positions.length, slug).toBeGreaterThan(0);
      for (const p of positions) for (const { move } of p.answers) expect(move.glyph ?? '', `${slug}: ${move.san}`).not.toContain('?');
    }
  });

  it('each have a note to show after the move, whichever right move you play', () => {
    for (const { slug } of OPENINGS) {
      const silent = openingPositions(slug).flatMap((p) => p.answers.filter((a) => !a.move.note?.text).map((a) => moveLabel(a.move)));
      expect(silent, slug).toEqual([]);
    }
  });

  it('skip an opening that’s gone or broken', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(repertoirePositions(['gone', 'broken', 'caro-kann'])).toEqual(repertoirePositions(['caro-kann']));
    expect(error).toHaveBeenCalledWith(expect.stringContaining('"broken"'), expect.any(Error));
    error.mockRestore();
  });

  it('become a line of the opponent’s last move and yours, or just yours at the start', () => {
    const [start, second] = openingPositions('caro-kann');
    expect(reviewLine(start!).line.moves.map((m) => [m.ply, m.san])).toEqual([[1, 'e4']]);
    const { line } = reviewLine(second!);
    expect(line.moves.map((m) => [m.ply, m.san])).toEqual([[1, 'c6'], [2, 'd4']]);
    expect(line.moves[1]!.fenBefore).toBe(second!.fen);
  });
});

/** Reviews saved so far, each as [position, right or not, when]. */
function reviewed(...results: [Position, boolean, number][]): DrillProgress {
  const cards: Record<string, Review> = {};
  for (const [{ key }, right, when] of results) cards[key] = review(cards[key] ?? null, right, when);
  return { ...EMPTY_DRILLS, cards };
}
const day = (positions: readonly Position[], progress: DrillProgress, now: number) => {
  const { due, fresh, ...rest } = drillDay(positions, progress.cards, now);
  const index = (p: Position) => positions.indexOf(p);
  return { ...rest, done: rest.done.map((r) => r.right), due: due.map(index), fresh: fresh.map(index) };
};
const range = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i);

describe('a day of reviews', () => {
  const caro = openingPositions('caro-kann');

  it('starts with the first 10 new positions, in line order', () => {
    expect(caro).toHaveLength(17);
    expect(day(caro, EMPTY_DRILLS, at(1))).toEqual({ done: [], due: [], fresh: range(0, 10), waiting: 7, nextIn: null });
  });

  it('never has more than 10 new positions, whichever openings they’re from', () => {
    const three = reviewed(...caro.slice(0, 3).map((p): [Position, boolean, number] => [p, true, at(1)]));
    expect(day(caro, three, at(1, 13))).toMatchObject({ done: [true, true, true], fresh: range(3, 10), waiting: 7 });
    const both = repertoirePositions(['caro-kann', 'queens-gambit-declined']);
    const ten = reviewed(...both.slice(0, 10).map((p): [Position, boolean, number] => [p, false, at(1)]));
    expect(day(both, ten, at(1, 23))).toMatchObject({ due: [], fresh: [], waiting: both.length - 10, nextIn: 1 });
    // Swapping the opening for another on the same day doesn't bring more.
    const other = openingPositions('queens-gambit-declined');
    expect(day(other, ten, at(1, 23))).toMatchObject({ fresh: [], waiting: other.length });
    expect(day(other, ten, at(2, 0)).fresh).toEqual(range(0, 10));
  });

  it('puts the longest overdue first, then goes in line order', () => {
    const progress = reviewed([caro[0]!, true, at(2)], [caro[1]!, false, at(2)], [caro[2]!, true, at(1)], [caro[3]!, true, at(1)], [caro[4]!, false, at(2)]);
    expect(day(caro, progress, at(3))).toMatchObject({ due: [1, 4], nextIn: 1 });
    expect(day(caro, progress, at(8)).due).toEqual([1, 4, 2, 3, 0]);
  });

  it('lists today’s results in the order they came, and says when the next review is', () => {
    const progress = reviewed([caro[3]!, false, at(4, 9)], [caro[1]!, true, at(4, 8)], [caro[2]!, true, at(3)]);
    expect(day(caro, progress, at(4))).toMatchObject({ done: [true, false], nextIn: 1 });
    expect(day(caro, reviewed([caro[0]!, true, at(4)]), at(4)).nextIn).toBe(3);
  });
});

describe('mastery', () => {
  const alapin = openingPositions('sicilian-alapin');
  const all = (results: string, until = alapin.length) => {
    const cards: Record<string, Review> = {};
    for (const { key } of alapin.slice(0, until)) {
      let when = new Date(2026, 0, 1, 12);
      for (const result of results) {
        cards[key] = review(cards[key] ?? null, result === '+', when.getTime());
        when = new Date(when.getFullYear(), when.getMonth(), when.getDate() + cards[key].interval, 12);
      }
    }
    return cards;
  };
  const level = (progress: Partial<DrillProgress>, inRepertoire = true) =>
    masteryOf('sicilian-alapin', alapin, { ...EMPTY_DRILLS, ...progress }, inRepertoire).level;

  it('is nothing until you open the opening, then Seen, then Studied', () => {
    expect(level({}, false)).toBeNull();
    expect(level({ openings: { 'sicilian-alapin': 'seen' } }, false)).toBe('seen');
    expect(level({})).toBe('seen'); // it was opened to be added, before Torre saved that
    expect(level({ openings: { 'sicilian-alapin': 'studied' } })).toBe('studied');
  });

  it('is Drilled once every position has been right at least once', () => {
    const openings = { 'sicilian-alapin': 'studied' } as const;
    expect(level({ openings, cards: all('+', alapin.length - 1) })).toBe('studied');
    expect(level({ openings, cards: { ...all('+'), [alapin[0]!.key]: all('-')[alapin[0]!.key]! } })).toBe('studied');
    expect(level({ openings, cards: all('+') })).toBe('drilled');
    expect(level({ openings, cards: all('+-') })).toBe('drilled'); // forgetting doesn't undo "at least once"
  });

  it('is Mastered when every position is 3 or more weeks out, and drops when you forget one', () => {
    expect(level({ cards: all('++') })).toBe('drilled'); // 14 days
    const cards = all('+++'); // 57 days
    expect(level({ cards })).toBe('mastered');
    const { key } = alapin[4]!;
    expect(level({ cards: { ...cards, [key]: review(cards[key]!, false, new Date(2026, 3, 1).getTime()) } })).toBe('drilled');
  });

  it('counts what the next level needs', () => {
    expect(masteryOf('sicilian-alapin', alapin, { ...EMPTY_DRILLS, cards: all('+++', 4) }, true)).toEqual({
      level: 'seen',
      positions: 15,
      right: 4,
      settled: 4,
    });
  });
});
