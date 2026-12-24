import { describe, expect, it } from 'vitest';
import { decodePuzzle, type Puzzle, type PuzzleBandFile } from '../puzzles/types';
import { FLOORS, SKILLS } from './floors';

const files = import.meta.glob<PuzzleBandFile>('../../public/puzzles/r*.json', { eager: true, import: 'default' });
const puzzles: Puzzle[] = Object.values(files).flatMap((file) => file.rows.map(decodePuzzle));

describe('the tower', () => {
  it('numbers its floors from 1', () => {
    expect(FLOORS.map((f) => f.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
});

describe.each(FLOORS)('floor $number, $name', ({ skill, gate }) => {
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
