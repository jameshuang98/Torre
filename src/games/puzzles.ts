import { useMemo } from 'react';
import { positionKey } from '../chess/game';
import type { Cards, Review } from '../drills/schedule';
import { drillDay, type DrillDay } from '../drills/today';
import { useToday } from '../lib/useToday';
import { isPuzzle } from './chances';
import type { Blunder } from './model';
import { useGamesProgress, type SavedGame } from './store';

/** A blunder of yours to put right: the opponent's move plays itself, and you find the move you missed. */
export interface BlunderPuzzle {
  /** The position (see positionKey). The same blunder in two games is one puzzle. */
  key: string;
  /** As in the Lichess puzzles, the position before the opponent's move, then that move and the solution. */
  fen: string;
  moves: [string, string];
  game: SavedGame;
  blunder: Blunder;
}

/** The puzzles in your reviewed games, from your latest game to your oldest. Each is from the latest game with that blunder. */
export function blunderPuzzles(games: readonly SavedGame[]): readonly BlunderPuzzle[] {
  const byKey = new Map<string, BlunderPuzzle>();
  for (const game of games) {
    for (const blunder of game.review?.blunders ?? []) {
      const { before, fen, best } = blunder;
      const key = positionKey(fen);
      if (!before || !isPuzzle(blunder) || byKey.has(key)) continue;
      byKey.set(key, { key, fen: before.fen, moves: [before.move, best[0]!], game, blunder });
    }
  }
  return [...byKey.values()];
}

/** Solved the first time you saw it, so it doesn't come back. Only a miss puts a puzzle on the schedule. */
export const isSettled = (card: Review): boolean => card.right && card.at === card.firstAt;

/** Today's puzzles from your blunders, on the same schedule as opening reviews. Making the same mistake in a later game is a miss too. */
export function blunderDay(puzzles: readonly BlunderPuzzle[], cards: Cards, now?: number): DrillDay<BlunderPuzzle> {
  const open = puzzles.filter(({ key, game }) => {
    const card = cards[key];
    return !card || !isSettled(card) || game.at > card.at;
  });
  return drillDay(open, cards, now);
}

export function useBlunderDay(): { puzzles: readonly BlunderPuzzle[]; day: DrillDay<BlunderPuzzle> } {
  const { games, cards } = useGamesProgress();
  useToday(); // so a page left open overnight shows the new day's puzzles
  const puzzles = useMemo(() => blunderPuzzles(games), [games]);
  return { puzzles, day: blunderDay(puzzles, cards) };
}
