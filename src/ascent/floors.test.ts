import { describe, expect, it } from 'vitest';
import { decodePuzzle, type Puzzle, type PuzzleBandFile } from '../puzzles/types';
import { OPENINGS } from '../openings/registry';
import { FLOORS, SKILLS } from './floors';

const files = import.meta.glob<PuzzleBandFile>('../../public/puzzles/r*.json', { eager: true, import: 'default' });
const puzzles: Puzzle[] = Object.values(files).flatMap((file) => file.rows.map(decodePuzzle));

describe('the tower', () => {
  it('numbers its floors from 1', () => {
    expect(FLOORS.map((f) => f.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  });

  it('has a floor for every Library opening after the floor 10 boss, each with all the lines you can practice', () => {
    const openings = FLOORS.slice(10);
    expect(openings.every((f) => f.kind === 'opening')).toBe(true);
    expect(openings.map((f) => f.name).sort()).toEqual(OPENINGS.map((o) => o.name).sort());
    // The Blackburne Shilling trap is set against you, so the Italian Game has 4 lines and not 5.
    expect(openings.map((f) => [f.gate.deck.length, f.gate.maxMisses])).toEqual([[4, 2], [2, 2], [3, 2], [3, 2], [2, 2]]);
  });
});

describe.each(FLOORS.filter((f) => f.kind === 'puzzles'))('floor $number, $name', ({ skill, gate }) => {
  const near = puzzles.filter((p) => Math.abs(p.rating - gate.rating) <= 100);

  it('has at least 40 puzzles for each theme within 100 points of its rating', () => {
    for (const theme of new Set(gate.deck)) {
      expect(near.filter((p) => p.themes.includes(theme)).length, theme).toBeGreaterThanOrEqual(40);
    }
  });

  it('has puzzles that all count toward its skill', () => {
    if (!skill) return;
    const dealt = near.filter((p) => p.themes.includes(gate.deck[0]!));
    expect(dealt.filter((p) => !p.themes.includes(SKILLS[skill].theme)).map((p) => p.id)).toEqual([]);
  });
});
