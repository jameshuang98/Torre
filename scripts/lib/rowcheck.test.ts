import { describe, expect, it } from 'vitest';
import {
  boardIsWellFormed,
  checkRows,
  isMateTagged,
  isPuzzleRow,
  lineReason,
  mateInN,
  positionKey,
  type RowBand,
  type RowShape,
} from './rowcheck.ts';

const words = (s: string) => s.split(' ');

// Real Lichess puzzles (KPAlR, 078kF), rated for a 600-699 band.
const MATE: RowShape = ['KPAlR', '6k1/pQp4p/6p1/2p1br1q/2P5/2Nr3P/PP4P1/3R1R1K w - - 0 24', 'd1d3 f5f1', 657, 100, 2813, 'mate mateIn1 middlegame oneMove', ''];
const SKEWER: RowShape = ['078kF', 'r7/5ppp/8/1pk5/2b5/5P2/P2R2PP/K1R5 w - - 2 32', 'a1b2 a8a2 b2b1 a2d2', 697, 100, 3145, 'crushing endgame short skewer', ''];
const LIMITS = { minPopularity: 85, minPlays: 1000 };

const band = (rows: unknown[], min = 600): RowBand => ({ file: `r0${min}.json`, min, max: min + 100, rows });
const messages = (bands: RowBand[]) => checkRows(bands, LIMITS).map((p) => `${p.id ?? '-'} ${p.message}`);

describe('mate tags and line shape', () => {
  it('reads mate tags', () => {
    expect(mateInN(words('mate mateIn2 short'))).toBe(2);
    expect(mateInN(words('mate long'))).toBeNull();
    expect(isMateTagged(words('mate long'))).toBe(true);
    expect(isMateTagged(words('fork short'))).toBe(false);
  });

  it('needs an even number of moves, at least two', () => {
    expect(lineReason(words('a1b2 a8a2'), [])).toBeNull();
    expect(lineReason(words('a1b2'), [])).toBe('moveCount');
    expect(lineReason(words('a1b2 a8a2 b2b1'), [])).toBe('moveCount');
  });

  it('needs mateInN lines of 2N moves, or at least 10 for mateIn5', () => {
    expect(lineReason(words('d1d3 f5f1'), words('mate mateIn1'))).toBeNull();
    expect(lineReason(words('d1d3 f5f1'), words('mate mateIn2'))).toBe('mateLength');
    expect(lineReason(words('a b c d e f g h i j k l'), words('mate mateIn5'))).toBeNull();
    expect(lineReason(words('a b c d e f g h'), words('mate mateIn5'))).toBe('mateLength');
  });
});

describe('boardIsWellFormed', () => {
  it('needs 8 ranks of 8 squares and one king per side', () => {
    expect(boardIsWellFormed(MATE[1])).toBe(true);
    expect(boardIsWellFormed('8/8/8/8/8/8/8/8 w - - 0 1')).toBe(false);
    expect(boardIsWellFormed('8/8/8/8/8/8/k7/4K2K w - - 0 1')).toBe(false);
    expect(boardIsWellFormed('8/8/8/8/8/8/k7/4K3/8 w - - 0 1')).toBe(false);
    expect(boardIsWellFormed('8/8/8/8/8/8/k6/4K3 w - - 0 1')).toBe(false);
  });
});

describe('positionKey', () => {
  it('ignores the clocks but not the first move', () => {
    expect(positionKey(MATE[1], 'd1d3 f5f1')).toBe(positionKey(MATE[1].replace('0 24', '5 40'), 'd1d3 f5f1'));
    expect(positionKey(MATE[1], 'd1d3 f5f1')).not.toBe(positionKey(MATE[1], 'd1d2 f5f1'));
  });
});

describe('checkRows', () => {
  it('passes good rows', () => {
    expect(isPuzzleRow(MATE)).toBe(true);
    expect(messages([band([MATE, SKEWER])])).toEqual([]);
  });

  it('catches wrong field types', () => {
    expect(messages([band([[...MATE.slice(0, 3), '657', ...MATE.slice(4)]])])).toEqual(['- row 0 is not a puzzle row']);
    expect(messages([band([MATE.slice(0, 7)])])).toEqual(['- row 0 is not a puzzle row']);
  });

  it('catches the hand edits a sampled replay would miss', () => {
    const cutMate: RowShape = ['cut01', MATE[1], 'd1d3 f5f1', 660, 100, 2813, 'mate mateIn2', ''];
    const emptyBoard: RowShape = ['empty', '8/8/8/8/8/8/8/8 w - - 0 1', 'a1a2 a3a4', 670, 100, 2813, 'endgame', ''];
    const twin: RowShape = ['twin1', MATE[1].replace('0 24', '9 99'), MATE[2], 680, 90, 2000, MATE[6], ''];
    expect(messages([band([MATE, cutMate, emptyBoard, twin, SKEWER])])).toEqual([
      'cut01 bad line: mateLength',
      'cut01 same position and first move as KPAlR',
      'empty bad FEN',
      'twin1 same position and first move as KPAlR',
    ]);
  });

  it('catches repeated ids and positions across bands, bad order and limits', () => {
    const late: RowShape = [MATE[0], SKEWER[1], SKEWER[2], 750, 80, 999, 'fork', 'Not An Opening!'];
    expect(messages([band([SKEWER, MATE]), band([late], 700)])).toEqual([
      'KPAlR not sorted by rating, then id (after 078kF)',
      'KPAlR id appears more than once',
      'KPAlR bad opening tags',
      'KPAlR popularity 80 is outside 85..100',
      'KPAlR 999 plays, below 1000',
      'KPAlR same position and first move as 078kF',
    ]);
  });

  it('catches ratings outside the band, bad moves and empty themes', () => {
    const row: RowShape = ['abcde', SKEWER[1], 'a1b2 a8', 700, 90, 2000, '', ''];
    expect(messages([band([row])])).toEqual([
      'abcde moves are not space-separated UCI',
      'abcde bad or empty themes',
      'abcde rating 700 is outside 600-699',
    ]);
  });
});
