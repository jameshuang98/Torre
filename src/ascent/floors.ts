export type SkillId = 'hanging' | 'fork' | 'pin' | 'mate';

/** The tactics the tower teaches. `theme` is the Lichess tag that counts toward the skill's level. */
export const SKILLS: Readonly<Record<SkillId, { name: string; theme: string }>> = {
  hanging: { name: 'Hanging pieces', theme: 'hangingPiece' },
  fork: { name: 'Forks', theme: 'fork' },
  pin: { name: 'Pins', theme: 'pin' },
  mate: { name: 'Mates', theme: 'mate' },
};

/** The puzzles that end a floor. */
export interface Gate {
  /** One Lichess theme per puzzle, in order. Its length is the number of puzzles. */
  deck: readonly string[];
  maxMisses: number;
  /** The puzzle rating to aim for. */
  rating: number;
}

export interface Floor {
  number: number;
  name: string;
  teaser: string;
  /** Null on a boss floor, which tests every tactic. */
  skill: SkillId | null;
  gate: Gate;
}

const eight = (theme: string, rating: number): Gate => ({ deck: Array<string>(8).fill(theme), maxMisses: 2, rating });

/** The tower, floor 1 first. */
export const FLOORS: readonly Floor[] = [
  { number: 1, name: 'Loose pieces', teaser: 'Take what nobody defends.', skill: 'hanging', gate: eight('hangingPiece', 650) },
  {
    number: 2,
    name: 'Count the defenders',
    teaser: 'Compare attackers with defenders before you capture.',
    skill: 'hanging',
    gate: eight('hangingPiece', 700),
  },
  { number: 3, name: 'The fork', teaser: 'One piece, two targets.', skill: 'fork', gate: eight('fork', 700) },
  {
    number: 4,
    name: 'Check and fork',
    teaser: 'A fork that gives check can’t be ignored.',
    skill: 'fork',
    gate: eight('fork', 750),
  },
  { number: 5, name: 'Pinned to the king', teaser: 'A piece that isn’t allowed to leave its line.', skill: 'pin', gate: eight('pin', 750) },
  {
    number: 6,
    name: 'Attack the pinned piece',
    teaser: 'It can’t run, so attack it again.',
    skill: 'pin',
    gate: eight('pin', 800),
  },
  { number: 7, name: 'Mate in one', teaser: 'Check, with no way out.', skill: 'mate', gate: eight('mateIn1', 750) },
  {
    number: 8,
    name: 'The back rank',
    teaser: 'A king shut in by its own pawns.',
    skill: 'mate',
    gate: eight('backRankMate', 800),
  },
  { number: 9, name: 'Mate in two', teaser: 'Look at forcing moves first.', skill: 'mate', gate: eight('mateIn2', 850) },
  {
    number: 10,
    name: 'The Gatekeeper',
    teaser: 'Every tactic so far, harder. No mistakes allowed.',
    skill: null,
    gate: { deck: ['hangingPiece', 'fork', 'pin', 'backRankMate', 'mateIn2'], maxMisses: 0, rating: 950 },
  },
];

export function floorAt(number: number): Floor | undefined {
  return FLOORS[number - 1];
}
