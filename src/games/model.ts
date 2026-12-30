import type { Color } from '../chess/game';
import { parseLine, type LineMove } from '../chess/pgn';
import type { Score } from '../engine/uci';

export type Site = 'lichess' | 'chesscom';

export const SITES: Record<Site, { name: string }> = {
  lichess: { name: 'Lichess' },
  chesscom: { name: 'Chess.com' },
};

export interface Account {
  site: Site;
  username: string;
}

export type Speed = 'blitz' | 'rapid' | 'daily';
export type GameResult = 'won' | 'lost' | 'drawn';

/** One of your games, as imported. */
export interface Game extends Account {
  /** The site, its own id for the game, and your color. It names the game in the app's URLs too. */
  id: string;
  /** Its page on the site. */
  url: string;
  you: Color;
  opponent: string;
  speed: Speed;
  /** "10+0", or "1 day" a move. */
  clock: string;
  /** When it ended (ms since the epoch). */
  at: number;
  result: GameResult;
  /** The moves in SAN, separated by spaces. */
  moves: string;
}

/** Why a move ended the game in a draw. */
export type DrawReason = 'stalemate' | 'material' | 'repetition' | 'fifty';

/**
 * One of your moves that threw away a lot of winning chances. It keeps what Stockfish found. What the app
 * says about it is worked out from that on the board (explain.ts), never stored.
 */
export interface Blunder {
  /** Index of the move in the game, from 0. */
  ply: number;
  /** The position before your move. */
  fen: string;
  /** The move that led there, and the position before it. Absent if yours was the game's first move. */
  before?: { fen: string; move: string };
  /** Your move, as "e2e4". */
  played: string;
  /** Set if your move drew the game on the spot. */
  draw?: DrawReason;
  /** Stockfish's line from the position, starting with the best move. */
  best: string[];
  /** Its line after your move, starting with the reply. Empty if your move ended the game. */
  reply: string[];
  /** The score for you with the best move, and after yours. */
  bestScore: Score;
  playedScore: Score;
  /** Your winning chances in percent: with the best move, after yours, and with the second-best move. */
  from: number;
  to: number;
  second: number;
}

export interface GameReview {
  /** Your winning chances in percent at the start and after each move. */
  chances: number[];
  blunders: Blunder[];
}

/** The game's moves with the position before and after each. Throws a PgnError if they can't be replayed. */
export function gameMoves({ moves, id }: Pick<Game, 'moves' | 'id'>): LineMove[] {
  return parseLine({ headers: {}, movetext: moves }, { label: id }).moves;
}
