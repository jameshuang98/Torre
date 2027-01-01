import { isPracticable } from '../openings/model';
import { OPENINGS } from '../openings/registry';

export type SkillId = 'hanging' | 'fork' | 'pin' | 'mate';

/** The tactics the tower teaches. `theme` is the Lichess tag that counts toward the skill's level. */
export const SKILLS: Readonly<Record<SkillId, { name: string; theme: string }>> = {
  hanging: { name: 'Hanging pieces', theme: 'hangingPiece' },
  fork: { name: 'Forks', theme: 'fork' },
  pin: { name: 'Pins', theme: 'pin' },
  mate: { name: 'Mates', theme: 'mate' },
};

/** What ends a floor. */
interface Gate {
  /** What you play, in order. */
  deck: readonly string[];
  maxMisses: number;
}

interface FloorInfo {
  number: number;
  name: string;
  teaser: string;
}

/** A short lesson, then puzzles. */
export interface PuzzleFloor extends FloorInfo {
  kind: 'puzzles';
  /** Null on the floor 10 boss, which tests every tactic. */
  skill: SkillId | null;
  /** The deck is one Lichess theme per puzzle, and `rating` is the puzzle rating to aim for. */
  gate: Gate & { rating: number };
}

/** An opening from the Library: its notes, then its lines from memory. */
export interface OpeningFloor extends FloorInfo {
  kind: 'opening';
  slug: string;
  /** The deck is the ids of the lines you can practice. */
  gate: Gate;
}

/** A short lesson, then endgames you win against the engine. */
export interface EndgameFloor extends FloorInfo {
  kind: 'endgame';
  /** The deck is starting positions, as FENs. You play White, who moves first and can force checkmate. */
  gate: Gate;
}

export type Floor = PuzzleFloor | OpeningFloor | EndgameFloor;

/** A boss allows no misses. */
export const isBoss = ({ gate }: Floor): boolean => gate.maxMisses === 0;

const eight = (theme: string, rating: number): PuzzleFloor['gate'] => ({ deck: Array<string>(8).fill(theme), maxMisses: 2, rating });

function opening(number: number, slug: string, teaser: string): OpeningFloor {
  const { name, side, lineInfo } = OPENINGS.find((o) => o.slug === slug)!;
  const deck = lineInfo.filter((line) => isPracticable(line, side)).map((line) => line.id);
  return { kind: 'opening', number, name, teaser, slug, gate: { deck, maxMisses: 2 } };
}

/** `positions` are only the pieces, as in a FEN. It's always White to move. */
function endgame(number: number, name: string, teaser: string, maxMisses: number, positions: readonly string[]): EndgameFloor {
  return { kind: 'endgame', number, name, teaser, gate: { deck: positions.map((pieces) => `${pieces} w - - 0 1`), maxMisses } };
}

/** The tower, floor 1 first. */
export const FLOORS: readonly Floor[] = [
  { kind: 'puzzles', number: 1, name: 'Loose pieces', teaser: 'Take what nobody defends.', skill: 'hanging', gate: eight('hangingPiece', 650) },
  {
    kind: 'puzzles',
    number: 2,
    name: 'Count the defenders',
    teaser: 'Compare attackers with defenders before you capture.',
    skill: 'hanging',
    gate: eight('hangingPiece', 700),
  },
  { kind: 'puzzles', number: 3, name: 'The fork', teaser: 'One piece, two targets.', skill: 'fork', gate: eight('fork', 700) },
  {
    kind: 'puzzles',
    number: 4,
    name: 'Check and fork',
    teaser: 'A fork that gives check can’t be ignored.',
    skill: 'fork',
    gate: eight('fork', 750),
  },
  { kind: 'puzzles', number: 5, name: 'Pinned to the king', teaser: 'A piece that isn’t allowed to leave its line.', skill: 'pin', gate: eight('pin', 750) },
  {
    kind: 'puzzles',
    number: 6,
    name: 'Attack the pinned piece',
    teaser: 'It can’t run, so attack it again.',
    skill: 'pin',
    gate: eight('pin', 800),
  },
  { kind: 'puzzles', number: 7, name: 'Mate in one', teaser: 'Check, with no way out.', skill: 'mate', gate: eight('mateIn1', 750) },
  {
    kind: 'puzzles',
    number: 8,
    name: 'The back rank',
    teaser: 'A king shut in by its own pawns.',
    skill: 'mate',
    gate: eight('backRankMate', 800),
  },
  { kind: 'puzzles', number: 9, name: 'Mate in two', teaser: 'Look at forcing moves first.', skill: 'mate', gate: eight('mateIn2', 850) },
  {
    kind: 'puzzles',
    number: 10,
    name: 'The Gatekeeper',
    teaser: 'Every tactic so far, harder. No mistakes allowed.',
    skill: null,
    gate: { deck: ['hangingPiece', 'fork', 'pin', 'backRankMate', 'mateIn2'], maxMisses: 0, rating: 950 },
  },
  opening(11, 'italian-game', 'Aim at f7, then build slowly. You play White.'),
  opening(12, 'london-system', 'One setup against almost anything. You play White.'),
  opening(13, 'queens-gambit-declined', 'Hold d5, then break free. You play Black.'),
  opening(14, 'caro-kann', 'Take space against 1... c6. You play White.'),
  opening(15, 'sicilian-alapin', 'Meet 1... c5 with 2. c3. You play White.'),
  endgame(16, 'Two rooks', 'Push the king back, one row at a time.', 1, [
    '8/8/8/4k3/8/8/8/R3K2R',
    '8/8/2k5/1R6/8/8/6R1/6K1',
    '8/8/8/8/8/2k5/1R6/R6K',
  ]),
  endgame(17, 'King and queen', 'Shrink the king’s box, and mind the stalemate.', 1, [
    '8/8/8/4k3/8/8/8/3QK3',
    '8/8/3k4/8/8/8/6K1/Q7',
    '8/8/8/3k4/8/8/1Q6/K7',
  ]),
  endgame(18, 'King and rook', 'The rook can’t do it alone, so your king has to help.', 1, [
    '8/8/4k3/8/4K3/8/8/R7',
    '8/8/8/3k4/8/8/8/R3K3',
    '8/8/8/8/3k4/8/6R1/6K1',
  ]),
  endgame(19, 'King and pawn', 'Lead with the king, then queen the pawn.', 1, [
    '4k3/8/4K3/4P3/8/8/8/8',
    '8/3k4/8/8/4K3/2P5/8/8',
    '4k3/8/8/8/8/8/4P3/4K3',
  ]),
  endgame(20, 'The Lone King', 'Every ending so far. No mistakes allowed.', 0, [
    '8/8/8/3k4/4R3/8/8/R6K',
    '8/8/8/8/3k4/8/8/K6Q',
    '8/8/8/4k3/8/8/1K6/7R',
    '8/8/3k4/8/8/5K2/3P4/8',
  ]),
];

export function floorAt(number: number): Floor | undefined {
  return FLOORS[number - 1];
}
