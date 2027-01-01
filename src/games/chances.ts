import type { Score } from '../engine/uci';
import type { Blunder } from './model';

/** A move that costs you this many points of winning chances is a blunder: about a piece in an even game. */
export const BLUNDER = 20;
/** A blunder is a puzzle if every other move is at least this much worse than the best one, or if only the best one forces mate. */
export const CLEARLY_BEST = 15;

/**
 * Winning chances in percent for the side the score is for, on the curve Lichess fitted to real games:
 * +1 is 59%, +3 is 75% and +9 is 96%. Only a forced mate is 0% or 100%.
 */
export function winningChances(score: Score): number {
  if (score.kind === 'mate') return score.moves > 0 ? 100 : 0;
  const percent = 100 / (1 + Math.exp(-0.00368208 * score.cp));
  return Math.min(99, Math.max(1, Math.round(percent)));
}

/** The same score for the other side. */
export function forOpponent(score: Score): Score {
  return score.kind === 'cp' ? { kind: 'cp', cp: -score.cp || 0 } : { kind: 'mate', moves: -score.moves };
}

export const isBlunder = (from: number, to: number): boolean => from - to >= BLUNDER;

/** Is one move clearly best? Then finding it is a fair puzzle. */
export function isPuzzle({ before, from, second }: Blunder): boolean {
  const onlyMate = from === 100 && second < 100;
  return before !== undefined && (onlyMate || from - second >= CLEARLY_BEST);
}
