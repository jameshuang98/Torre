import { describe, expect, it } from 'vitest';
import { formatMoves, parseLine, PgnError, splitGames } from './pgn';
import { parseAnnotation } from './annotations';

const TWO_GAMES = `[Event "One"]
[Line "Main line"]

1. e4 { Center. } e5 *

[Event "Two"]
[Line "Other"]
[Kind "trap"]

1. d4 d5 *
`;

describe('splitGames', () => {
  it('splits a multi-game file and reads headers', () => {
    const games = splitGames(TWO_GAMES);
    expect(games).toHaveLength(2);
    expect(games[0]?.headers.Line).toBe('Main line');
    expect(games[1]?.headers.Kind).toBe('trap');
    expect(games[1]?.movetext).toBe('1. d4 d5 *');
  });

  it('handles CRLF line endings and escaped quotes', () => {
    const games = splitGames('[Line "The \\"best\\" line"]\r\n\r\n1. e4 *\r\n');
    expect(games[0]?.headers.Line).toBe('The "best" line');
  });
});

describe('parseLine', () => {
  const parse = (movetext: string, headers: Record<string, string> = {}) => parseLine({ headers, movetext });

  it('plays the main line and records positions', () => {
    const line = parse('1. e4 e5 2. Nf3 *');
    expect(line.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3']);
    expect(line.moves[1]).toMatchObject({ ply: 2, moveNumber: 1, color: 'b', from: 'e7', to: 'e5' });
    expect(line.moves[2]?.fenBefore).toBe(line.moves[1]?.fenAfter);
  });

  it('attaches comments to the move before them, and a leading comment to the intro', () => {
    const line = parse('{ Welcome. } 1. e4 { Center. } { More. } 1... e5 *');
    expect(line.intro?.text).toBe('Welcome.');
    expect(line.moves[0]?.note?.text).toBe('Center. More.');
    expect(line.moves[1]?.note).toBeUndefined();
  });

  it('skips variations, including nested ones and parentheses inside comments', () => {
    const line = parse('1. e4 e5 (1... c5 { Sicilian (sharp) } 2. Nf3 (2. c3)) 2. Nf3 *');
    expect(line.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3']);
  });

  it('reads glyphs from SAN suffixes and from NAGs', () => {
    const line = parse('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4!? 4. Nxe5? $2 Qg5 $1 *');
    expect(line.moves.map((m) => m.glyph ?? '')).toEqual(['', '', '', '', '', '!?', '?', '!']);
  });

  it('accepts move numbers glued to moves and ignores the result', () => {
    const line = parse('1.e4 e5 2.Nf3 1-0');
    expect(line.moves).toHaveLength(3);
  });

  it('starts from a FEN header', () => {
    const line = parse('1... Kb1 *', { FEN: '8/8/8/8/8/8/k7/4K3 b - - 0 1' });
    expect(line.moves[0]).toMatchObject({ color: 'b', san: 'Kb1', moveNumber: 1 });
  });

  it('throws a readable error on an illegal move', () => {
    expect(() => parse('1. e4 e5 2. Ke3 *', { Line: 'Bad' })).toThrow(PgnError);
    expect(() => parse('1. e4 e5 2. Ke3 *', { Line: 'Bad' })).toThrow(/Illegal move "Ke3" at move 2 in "Bad"/);
  });

  it('throws on an unclosed comment', () => {
    expect(() => parse('1. e4 { oops')).toThrow(/Unclosed/);
  });

  // Each of these used to hang or silently lose moves.
  it('throws (instead of hanging) on a stray closing brace', () => {
    expect(() => parse('1. e4 } e5 *')).toThrow(/Unmatched \}/);
    expect(() => parse('{ a {b} } e5 *')).toThrow(/Unmatched \}/);
  });

  it('throws on a result in the middle of the moves', () => {
    expect(() => parse('1. e4 1-0 e5 *')).toThrow(/in the middle/);
  });

  it('rejects null moves', () => {
    expect(() => parse('1. e4 -- 2. d4 *')).toThrow(/Null moves/);
  });

  it('handles ; comments containing parentheses inside a variation', () => {
    const line = parse('1. e4 (1. d4 ; a comment with a ) in it\n1... d5) 1... e5 *');
    expect(line.moves.map((m) => m.san)).toEqual(['e4', 'e5']);
    expect(line.skippedVariations).toBe(1);
  });

  it('reads detached glyphs and the single-character ellipsis', () => {
    const line = parse('1. e4 ! 1… e5 *');
    expect(line.moves.map((m) => [m.san, m.glyph])).toEqual([
      ['e4', '!'],
      ['e5', undefined],
    ]);
  });

  it('reads castling written with zeros and promotions with or without "="', () => {
    const castle = parse('1. 0-0 *', { FEN: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1' });
    expect(castle.moves[0]?.san).toBe('O-O');
    const promo = parse('1. e8Q *', { FEN: '8/4P3/8/8/8/8/k7/4K3 w - - 0 1' });
    expect(promo.moves[0]).toMatchObject({ san: 'e8=Q', promotion: 'q' });
  });
});

describe('a Lichess Study export', () => {
  const STUDY = `[Event "My Italian: Chapter 1"]
[Site "https://lichess.org/study/abcd1234/efgh5678"]
[Result "*"]
[UTCDate "2026.12.19"]
[ChapterName "Chapter 1"]
[Annotator "https://lichess.org/@/someone"]

{ Intro text. } 1. e4 { [%clk 0:10:00] [%eval 0.3] Center. [%cal Ge2e4] } 1... e5 2. Nf3 (2. f4 { King's Gambit } 2... exf4) 2... Nc6 $1 { [%csl Ge5] Defends. } *


[Event "My Italian: Chapter 2"]
[ChapterName "Chapter 2"]

1. e4 e5 *
`;

  it('reads every chapter with notes, arrows and highlights, and counts dropped variations', () => {
    const games = splitGames(STUDY);
    expect(games).toHaveLength(2);
    const first = parseLine(games[0]!);
    expect(first.intro?.text).toBe('Intro text.');
    expect(first.moves[0]?.note).toMatchObject({ text: 'Center.', arrows: [{ color: 'G', from: 'e2', to: 'e4' }] });
    expect(first.moves[3]).toMatchObject({ san: 'Nc6', glyph: '!' });
    expect(first.moves[3]?.note?.highlights).toEqual([{ color: 'G', square: 'e5' }]);
    expect(first.skippedVariations).toBe(1);
  });
});

describe('parseAnnotation', () => {
  it('extracts arrows and highlights and strips all commands from the text', () => {
    const a = parseAnnotation(' [%csl Gd5,Rf7][%cal Ge2e4,Bg1f3] Grab the center. [%clk 0:05:00] ');
    expect(a.text).toBe('Grab the center.');
    expect(a.highlights).toEqual([
      { color: 'G', square: 'd5' },
      { color: 'R', square: 'f7' },
    ]);
    expect(a.arrows).toEqual([
      { color: 'G', from: 'e2', to: 'e4' },
      { color: 'B', from: 'g1', to: 'f3' },
    ]);
  });

  it('ignores malformed entries but reports them', () => {
    const a = parseAnnotation('[%cal Xe2e4,Ge2-e4] hi');
    expect(a.arrows).toEqual([]);
    expect(a.invalid).toEqual(['%cal Xe2e4', '%cal Ge2-e4']);
  });
});

describe('formatMoves', () => {
  it('numbers moves, including a line that starts with Black', () => {
    const white = parseLine({ headers: {}, movetext: '1. e4 e5 2. Nf3?! *' });
    expect(formatMoves(white.moves)).toBe('1. e4 e5 2. Nf3');
    expect(formatMoves(white.moves, { glyphs: true })).toBe('1. e4 e5 2. Nf3?!');
    expect(formatMoves(white.moves.slice(1))).toBe('1... e5 2. Nf3');
  });
});
