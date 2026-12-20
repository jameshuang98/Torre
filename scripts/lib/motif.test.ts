import { describe, expect, it } from 'vitest';
import { CORE_MOTIFS, MOTIF_PRIORITY, OTHER_MOTIF, primaryMotif } from './motif.ts';

describe('primaryMotif', () => {
  it('puts mates first', () => {
    expect(primaryMotif(['fork', 'mate', 'mateIn2', 'middlegame', 'short'])).toBe('mateIn2');
    expect(primaryMotif(['backRankMate', 'mate', 'mateIn1', 'oneMove'])).toBe('mateIn1');
  });

  it('prefers the more specific tactic', () => {
    expect(primaryMotif(['fork', 'pin', 'short'])).toBe('pin');
    expect(primaryMotif(['fork', 'hangingPiece'])).toBe('fork');
    expect(primaryMotif(['hangingPiece', 'sacrifice'])).toBe('hangingPiece');
  });

  it('falls back to "other" for puzzles without a motif tag', () => {
    expect(primaryMotif(['advantage', 'middlegame', 'short'])).toBe(OTHER_MOTIF);
    expect(primaryMotif([])).toBe(OTHER_MOTIF);
  });

  it('only lists core motifs that can be primary', () => {
    for (const m of CORE_MOTIFS) expect(MOTIF_PRIORITY).toContain(m);
    expect(new Set(MOTIF_PRIORITY).size).toBe(MOTIF_PRIORITY.length);
  });
});
