import { describe, expect, it } from 'vitest';
import { CSV_HEADER, checkHeader, parseRow } from './csv.ts';

// Real rows from the Lichess file (puzzles 0000D and 0009B).
const ROW =
  '0000D,5rk1/1p3ppp/pq3b2/8/8/1P1Q1N2/P4PPP/3R2K1 w - - 2 27,d3d6 f8d8 d6d8 f6d8,1460,75,96,37953,advantage endgame short,https://lichess.org/game/F8M8OS71#53,,';
const ROW_WITH_OPENING =
  '0009B,r2qr1k1/b1p2ppp/pp4n1/P1P1p3/4P1n1/B2P2Pb/3NBP1P/RN1QR1K1 b - - 1 16,b6c5 e2g4 h3g4 d1g4,1058,78,88,621,advantage middlegame short,https://lichess.org/game/4MWQCxQ6/black#32,Kings_Pawn_Game Kings_Pawn_Game_Leonardis_Variation,';

/** ROW with field `index` replaced. */
function withField(index: number, value: string): string {
  const fields = ROW.split(',');
  fields[index] = value;
  return fields.join(',');
}

describe('checkHeader', () => {
  it('accepts the Lichess header and rejects anything else', () => {
    expect(() => checkHeader(CSV_HEADER)).not.toThrow();
    expect(() => checkHeader(CSV_HEADER.replace('NbPlays', 'Plays'))).toThrow(/Unexpected CSV header/);
  });
});

describe('parseRow', () => {
  it('parses a row', () => {
    expect(parseRow(ROW)).toEqual({
      ok: true,
      puzzle: {
        id: '0000D',
        fen: '5rk1/1p3ppp/pq3b2/8/8/1P1Q1N2/P4PPP/3R2K1 w - - 2 27',
        moves: 'd3d6 f8d8 d6d8 f6d8',
        rating: 1460,
        ratingDeviation: 75,
        popularity: 96,
        plays: 37953,
        themes: 'advantage endgame short',
        openingTags: '',
      },
    });
    const withOpening = parseRow(ROW_WITH_OPENING);
    expect(withOpening.ok && withOpening.puzzle.openingTags).toBe('Kings_Pawn_Game Kings_Pawn_Game_Leonardis_Variation');
  });

  it('rejects a row with the wrong number of fields', () => {
    expect(parseRow(`${ROW},extra`)).toEqual({ ok: false, reason: 'fieldCount' });
    expect(parseRow(ROW.slice(0, ROW.lastIndexOf(',')))).toEqual({ ok: false, reason: 'fieldCount' });
    expect(parseRow('')).toEqual({ ok: false, reason: 'fieldCount' });
  });

  it.each([
    ['id', 0, '00 0D'],
    ['FEN', 1, '5rk1/1p3ppp w - -'],
    ['moves', 2, 'd3d6 f8d9'],
    ['moves', 2, 'd3d6  f8d8'],
    ['rating', 3, '14.5'],
    ['rating', 3, ''],
    ['rating deviation', 4, 'n/a'],
    ['popularity', 5, '101'],
    ['plays', 6, '-1'],
    ['themes', 7, ''],
    ['themes', 7, '"advantage"'],
    ['opening tags', 9, 'Kings Pawn Game!'],
  ])('rejects a bad %s field', (_name, index, value) => {
    expect(parseRow(withField(index, value))).toEqual({ ok: false, reason: 'badField' });
  });

  it('ignores the fields it does not use', () => {
    expect(parseRow(withField(8, 'anything at all')).ok).toBe(true);
    expect(parseRow(withField(10, '2024-01-01')).ok).toBe(true);
  });
});
