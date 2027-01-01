import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { canForceMate } from '../chess/endings';
import { lessonFor } from '../features/ascent/lessons';
import { decodePuzzle, type Puzzle, type PuzzleBandFile } from '../puzzles/types';
import { OPENINGS } from '../openings/registry';
import { FLOORS, isBoss, SKILLS } from './floors';

const files = import.meta.glob<PuzzleBandFile>('../../public/puzzles/r*.json', { eager: true, import: 'default' });
const puzzles: Puzzle[] = Object.values(files).flatMap((file) => file.rows.map(decodePuzzle));

describe('the tower', () => {
  it('numbers its floors from 1', () => {
    expect(FLOORS.map((f) => f.number)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });

  it('has a boss on floors 10 and 20, and nowhere else', () => {
    expect(FLOORS.filter(isBoss).map((f) => f.number)).toEqual([10, 20]);
  });

  it('has a floor for every Library opening after the floor 10 boss, each with all the lines you can practice', () => {
    const openings = FLOORS.slice(10, 15);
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

describe.each(FLOORS.filter((f) => f.kind === 'endgame'))('floor $number, $name', ({ number, name, gate }) => {
  const pieces = (fen: string) => fen.split(' ')[0]!.replace(/[^QRP]/g, '');

  it('has the positions and misses it should', () => {
    expect([gate.deck.length, gate.maxMisses]).toEqual(number === 20 ? [4, 0] : [3, 1]);
    expect(new Set(gate.deck).size).toBe(gate.deck.length);
    const wanted = { 16: ['RR', 'RR', 'RR'], 17: ['Q', 'Q', 'Q'], 18: ['R', 'R', 'R'], 19: ['P', 'P', 'P'], 20: ['RR', 'Q', 'R', 'P'] }[number];
    expect(gate.deck.map(pieces), name).toEqual(wanted);
  });

  it('starts only from legal positions that are proven wins for White, to move', () => {
    for (const fen of gate.deck) {
      const chess = new Chess(fen);
      expect(chess.turn()).toBe('w');
      expect(chess.isAttacked(chess.findPiece({ type: 'k', color: 'b' })[0]!, 'w'), fen).toBe(false);
      expect(canForceMate(chess), fen).toBe(true); // proven for every position in endings.test.ts
    }
  });

  it('never deals a position from its own lesson', () => {
    const shown = lessonFor(number).map((step) => step.line.startFen.split(' ')[0]);
    expect(gate.deck.filter((fen) => shown.includes(fen.split(' ')[0]!))).toEqual([]);
  });
});
