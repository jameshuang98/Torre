import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import sample from './fixtures/sample-puzzles.json';
import { decodePuzzle, encodePuzzle, lichessPage, PUZZLE_DATA_VERSION, type PuzzleBandFile } from './types';

const fixture = sample as PuzzleBandFile;

describe('puzzle contract', () => {
  it('round-trips a row', () => {
    for (const row of fixture.rows) expect(encodePuzzle(decodePuzzle(row))).toEqual(row);
  });

  it('decodes lists and empty opening tags', () => {
    const p = decodePuzzle(['abc', '8/8/8/8/8/8/k7/4K3 w - - 0 1', 'e1d1 a2b2', 1000, 90, 5000, 'endgame short', '']);
    expect(p.moves).toEqual(['e1d1', 'a2b2']);
    expect(p.themes).toEqual(['endgame', 'short']);
    expect(p.openingTags).toEqual([]);
    expect(lichessPage(p.id).href).toBe('https://lichess.org/training/abc');
  });
});

describe('sample fixture (real Lichess puzzles)', () => {
  it('uses the current format version and stays in its band', () => {
    expect(fixture.version).toBe(PUZZLE_DATA_VERSION);
    expect(fixture.rows.length).toBeGreaterThan(40);
    for (const row of fixture.rows.map(decodePuzzle)) {
      expect(row.rating).toBeGreaterThanOrEqual(fixture.min);
      expect(row.rating).toBeLessThan(fixture.max);
    }
  });

  it('has legal moves, an opponent move first, and mate puzzles that end in mate', () => {
    for (const p of fixture.rows.map(decodePuzzle)) {
      const chess = new Chess(p.fen);
      expect(p.moves.length % 2, p.id).toBe(0); // opponent move + player/opponent pairs, ending on the player's move
      for (const uci of p.moves) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      if (p.themes.some((t) => /^mateIn\d$/.test(t))) expect(chess.isCheckmate(), p.id).toBe(true);
    }
  });
});
