import type { Attempt } from '../puzzles/store';
import { SKILLS, type SkillId } from './floors';

export interface SkillLevel {
  level: number;
  /** Puzzles solved since this level, out of the `needed` that reach the next one. */
  solved: number;
  needed: number;
}

/** Solved puzzles it takes in total to reach a level: 0, 5, 15, 30, 50, ... */
const totalFor = (level: number) => (5 * level * (level - 1)) / 2;

/** Your level in a skill, from every solved puzzle with its theme, in the tower or the trainer. */
export function skillLevel(history: readonly Attempt[], skill: SkillId): SkillLevel {
  const { theme } = SKILLS[skill];
  const total = history.filter((a) => a.solved && a.themes.includes(theme)).length;
  let level = 1;
  while (total >= totalFor(level + 1)) level++;
  return { level, solved: total - totalFor(level), needed: totalFor(level + 1) - totalFor(level) };
}
