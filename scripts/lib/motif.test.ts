import { describe, expect, it } from 'vitest';
import {
  MATERIAL_TACTICS,
  MATE_MOTIFS,
  MOTIF_PRIORITY,
  OTHER_CORE_MOTIFS,
  OTHER_MOTIF,
  capProblems,
  primaryMotif,
  shareCap,
} from './motif.ts';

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
    for (const m of [...MATERIAL_TACTICS, ...OTHER_CORE_MOTIFS, ...MATE_MOTIFS]) expect(MOTIF_PRIORITY).toContain(m);
    expect(new Set(MOTIF_PRIORITY).size).toBe(MOTIF_PRIORITY.length);
    expect(new Set([...MATERIAL_TACTICS, ...OTHER_CORE_MOTIFS]).size).toBe(MATERIAL_TACTICS.length + OTHER_CORE_MOTIFS.length);
  });
});

describe('caps', () => {
  it('rounds a share down, but allows at least one puzzle', () => {
    expect(shareCap(2500, 20)).toBe(500);
    expect(shareCap(2500, 30)).toBe(750);
    expect(shareCap(4, 20)).toBe(1);
  });

  it('reports a motif over its cap and mates over their shared cap', () => {
    const tooManyOther = new Map([['fork', 20], ['pin', 20], ['mateIn1', 15], ['mateIn2', 15], ['other', 30]]);
    expect(capProblems(tooManyOther, 20, 30)).toEqual(['30 puzzles have primary motif other, over the cap of 20']);
    const mates = new Map([['fork', 20], ['pin', 20], ['skewer', 20], ['mateIn1', 20], ['mateIn3', 11], ['mate', 9]]);
    expect(capProblems(mates, 20, 30)).toEqual(['40 mate puzzles, over the shared mate cap of 30']);
  });
});
