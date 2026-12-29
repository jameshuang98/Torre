import { describe, expect, it } from 'vitest';
import { buildOpening, isPracticable, slugify, summarizeOpening, type OpeningSource } from './model';
import { getOpening, OPENINGS, SOURCES } from './registry';

/**
 * Content checks for every opening in src/content/openings. buildOpening
 * replays every move, so an illegal move fails here with the opening and line
 * named. (The app itself only fully parses an opening when its page opens.)
 */
describe('opening content', () => {
  it('loads every opening into the catalog', () => {
    expect(SOURCES.length).toBeGreaterThan(0);
    expect(OPENINGS).toHaveLength(SOURCES.length);
  });

  it('uses unique slugs that match their file names', () => {
    const slugs = SOURCES.map((s) => s.source.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const { file, source } of SOURCES) {
      expect(source.slug).toBe(file);
      expect(slugify(source.slug)).toBe(source.slug);
    }
  });

  for (const { source } of SOURCES) {
    describe(source.name, () => {
      const opening = buildOpening(source);
      const main = opening.lines[0]!;

      it('summarizes to the same catalog entry as the full parse', () => {
        const summary = summarizeOpening(source);
        expect(summary.keyMoves).toBe(opening.keyMoves);
        expect(summary.lineInfo).toEqual(opening.lineInfo);
      });

      it('starts with a main line from the standard position', () => {
        expect(main.kind).toBe('main');
        expect(main.parsed.headers.FEN).toBeUndefined();
      });

      // Only your side's moves: a system like the London keeps its setup against different replies.
      it('has every line start with your side’s defining moves', () => {
        const you = opening.side === 'white' ? 'w' : 'b';
        const yours = (moves: typeof main.parsed.moves) =>
          moves.slice(0, opening.keyPlies).filter((m) => m.color === you).map((m) => m.san);
        for (const line of opening.lines) {
          expect(yours(line.parsed.moves), line.name).toEqual(yours(main.parsed.moves));
        }
      });

      it('writes variations as separate lines, never in parentheses', () => {
        for (const line of opening.lines) expect(line.parsed.skippedVariations, line.name).toBe(0);
      });

      it('explains its lines: every line has notes', () => {
        for (const line of opening.lines) {
          const notes = line.parsed.moves.filter((m) => m.note?.text).length + (line.parsed.intro ? 1 : 0);
          expect(notes, line.name).toBeGreaterThanOrEqual(2);
        }
      });

      it('has only readable arrows and highlights', () => {
        for (const line of opening.lines) {
          for (const note of [line.parsed.intro, ...line.parsed.moves.map((m) => m.note)]) {
            expect(note?.invalid ?? [], line.name).toEqual([]);
          }
        }
      });

      // The note is on show while you look for your next move in a review, so an arrow would give it away.
      it('never draws your next move on the one before', () => {
        for (const line of opening.lines.filter((l) => isPracticable(l, opening.side))) {
          const yours = line.parsed.moves.filter((m) => m.color === opening.side[0]);
          for (const [i, { note, san }] of yours.entries()) {
            const next = yours[i + 1];
            const drawn = note?.arrows.some((a) => a.from === next?.from && a.to === next.to) ?? false;
            expect(drawn, `${line.name}: ${san}`).toBe(false);
          }
        }
      });

      it('has ideas for both sides and a structure note', () => {
        expect(opening.ideas.white.length).toBeGreaterThan(0);
        expect(opening.ideas.black.length).toBeGreaterThan(0);
        expect(opening.structure.length).toBeGreaterThan(0);
      });

      it('gives traps set against you a line you can practice instead', () => {
        const practicable = opening.lines.filter((l) => isPracticable(l, opening.side));
        expect(practicable.length).toBeGreaterThan(0);
      });
    });
  }
});

describe('getOpening', () => {
  it('returns the full opening by slug, cached', () => {
    const slug = SOURCES[0]!.source.slug;
    expect(getOpening(slug)?.lines.length).toBeGreaterThan(0);
    expect(getOpening(slug)).toBe(getOpening(slug));
  });

  it('returns undefined for unknown slugs', () => {
    expect(getOpening('no-such-opening')).toBeUndefined();
    expect(getOpening(undefined)).toBeUndefined();
  });
});

describe('buildOpening validation', () => {
  const base: OpeningSource = {
    slug: 'test',
    name: 'Test',
    eco: 'A00',
    side: 'white',
    role: 'play',
    firstMove: 'e4',
    style: [],
    theory: 'low',
    keyPlies: 1,
    summary: '',
    ideas: { white: [], black: [] },
    structure: '',
    pgn: '[Line "Main"]\n[Kind "main"]\n\n1. e4 e5 *',
  };

  it('accepts a valid opening', () => {
    expect(buildOpening(base).keyMoves).toBe('1. e4');
  });

  it('falls back to Lichess Study headers for the line name, and defaults the kinds', () => {
    const pgn = '[Event "Study: Chapter 1"]\n\n1. e4 e5 *\n\n[ChapterName "Sidelines"]\n\n1. e4 c5 *';
    const opening = buildOpening({ ...base, pgn });
    expect(opening.lines.map((l) => [l.name, l.kind])).toEqual([
      ['Chapter 1', 'main'],
      ['Sidelines', 'variation'],
    ]);
  });

  it('uses [LineId] for a stable id when given', () => {
    const pgn = '[Line "Renamed main line"]\n[LineId "main"]\n\n1. e4 *';
    expect(buildOpening({ ...base, pgn }).lines[0]?.id).toBe('main');
  });

  it('rejects a line with no name at all', () => {
    expect(() => buildOpening({ ...base, pgn: '[Kind "main"]\n\n1. e4 *' })).toThrow(/needs a \[Line/);
  });

  it('rejects a first line that is not the main line', () => {
    expect(() => buildOpening({ ...base, pgn: '[Line "A"]\n[Kind "variation"]\n\n1. e4 *' })).toThrow(/first line/);
  });

  it('rejects a trap without TrapSetBy', () => {
    const pgn = `${base.pgn}\n\n[Line "T"]\n[Kind "trap"]\n\n1. e4 *`;
    expect(() => buildOpening({ ...base, pgn })).toThrow(/TrapSetBy/);
  });

  it('names the opening and line on an illegal move', () => {
    expect(() => buildOpening({ ...base, pgn: '[Line "Main"]\n[Kind "main"]\n\n1. e5 *' })).toThrow(
      /\[test\] Illegal move "e5" at move 1 in "Main"/,
    );
  });

  it('rejects duplicate line ids', () => {
    const pgn = `${base.pgn}\n\n[Line "Main"]\n\n1. e4 *`;
    expect(() => buildOpening({ ...base, pgn })).toThrow(/two lines/);
  });

  it('rejects keyPlies longer than the main line', () => {
    expect(() => summarizeOpening({ ...base, keyPlies: 5 })).toThrow(/keyPlies/);
  });

  it('does not let you practice a trap the opponent sets', () => {
    expect(isPracticable({ id: 't', name: 'T', kind: 'trap', trapSetBy: 'black' }, 'white')).toBe(false);
    expect(isPracticable({ id: 't', name: 'T', kind: 'trap', trapSetBy: 'white' }, 'white')).toBe(true);
    expect(isPracticable({ id: 'v', name: 'V', kind: 'variation' }, 'white')).toBe(true);
  });
});
