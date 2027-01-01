import { floorAt, type Floor } from '../../ascent/floors';
import { runState, type GateRun, type RunState } from '../../ascent/store';
import { countOf } from '../../lib/countOf';

interface FloorWords {
  /** What the gate has several of. */
  unit: string;
  /** "3 of them": what follows the number on the tower's page. */
  deck: string;
  read: string;
  review: string;
  skip: string;
  start: string;
  /** What counts as a miss. */
  rules: string;
  /** Your run so far. */
  soFar: (state: RunState) => string;
  left: (state: RunState) => string;
  passed: (state: RunState) => string;
  failed: (state: RunState) => string;
  /** The best score on a cleared floor (see AscentProgress.cleared). */
  best: (score: number, floor: Floor) => string;
}

const puzzles: FloorWords = {
  unit: 'puzzle',
  deck: 'puzzles after a short lesson',
  read: 'Start the lesson',
  review: 'Review the lesson',
  skip: 'Skip to the puzzles',
  start: 'Start the puzzles',
  rules: 'A hint counts as a miss, and so does leaving with a puzzle on the board.',
  soFar: ({ done, total, misses }) => `${done} of ${total} done, ${misses} missed`,
  left: () => 'You left a puzzle on the board, so it counts as a miss.',
  passed: ({ solved, total }) => `You solved ${solved} of ${total}.`,
  failed: ({ solved, misses }) => `You solved ${solved} and missed ${misses}.`,
  best: (score, { gate }) => `Best score: ${score} of ${gate.deck.length}`,
};

const misses = (n: number) => (n === 0 ? 'no misses' : countOf(n, 'miss', 'misses'));

/** How each kind of floor talks about its lesson and its gate. */
export const WORDS: Readonly<Record<Floor['kind'], FloorWords>> = {
  puzzles,
  endgame: {
    ...puzzles,
    unit: 'position',
    deck: 'positions to win against the engine',
    skip: 'Skip to the positions',
    start: 'Play the engine',
    rules:
      'You have to give checkmate. A draw, a position you can no longer win, or leaving midway is a miss. It’s a draw after stalemate, the same position three times, or 50 moves without a capture or a pawn move.',
    left: () => 'You left a position on the board, so it counts as a miss.',
    passed: ({ solved, total }) => `You won ${solved} of ${total}.`,
    failed: ({ solved, misses }) => `You won ${solved} and missed ${misses}.`,
  },
  opening: {
    unit: 'line',
    deck: 'lines to play from memory',
    read: 'Read the notes',
    review: 'Review the notes',
    skip: 'Play the lines',
    start: 'Start the lines',
    rules: 'Every move you don’t find first time is a miss, and so is leaving partway through a line. A line you leave starts over.',
    soFar: ({ done, total, misses: n }) => `${done} of ${countOf(total, 'line')} done, ${misses(n)}`,
    left: ({ status }) =>
      `You left partway through a line, so it counts as a miss.${status === 'running' ? ' That line starts over.' : ''}`,
    passed: ({ total, misses: n }) => `You played ${total === 2 ? 'both' : `all ${total}`} lines from memory, with ${misses(n)}.`,
    failed: (state) => `You finished ${state.done} of ${countOf(state.total, 'line')} before you ran out of misses.`,
    best: (score, { gate }) => `Best try: ${misses(gate.maxMisses - score)}`,
  },
};

/** Why a run has a miss you didn't make on the board. The run can be another floor's, of the other kind. */
export const leftText = (run: GateRun): string => WORDS[floorAt(run.floor)!.kind].left(runState(run));
