import type { Chess } from 'chess.js';
import { DEFAULT_POSITION, replay, toMoveInput, tryMove } from '../chess/game';
import type { LineMove } from '../chess/pgn';
import type { Engine, Score } from '../engine/uci';
import { parseUci } from '../puzzles/line';
import { forOpponent, isBlunder, winningChances } from './chances';
import { gameMoves, type Blunder, type DrawReason, type Game, type GameReview } from './model';

/** Search depth for a first look at every position, and for a second one at moves that look like blunders. */
const QUICK = 13;
const DEEP = 18;
/** Moves that seem to cost this many points of winning chances get the second look, which decides. */
const SUSPICIOUS = 14;
/** How much of Stockfish's lines to keep: enough to show a mate in 5. */
const KEEP = 9;

export type Searcher = Pick<Engine, 'search'>;

/** Your winning chances so far, one more after each position the engine has looked at. */
export type OnProgress = (chances: readonly number[], total: number) => void;

/**
 * Finds your blunders in a game: a quick look at every position, then a deep one at each of your moves that
 * seems to throw something away. Rejects if the engine stops, so half a review is never mistaken for a whole one.
 */
export async function reviewGame(
  game: Pick<Game, 'id' | 'moves' | 'you' | 'result'>,
  engine: Searcher,
  onProgress: OnProgress = () => {},
): Promise<GameReview> {
  const moves = gameMoves(game);
  const end = replay(DEFAULT_POSITION, moves.map(lineInput));
  const draw = game.result === 'drawn' ? drawReason(end) : null;

  const chances: number[] = [];
  const positions = [DEFAULT_POSITION, ...moves.map((m) => m.fenAfter)];
  for (const [i, fen] of positions.entries()) {
    const drawn = draw !== null && i === moves.length;
    chances.push(drawn ? 50 : await chancesAt(fen, sideToMove(fen) === game.you, engine));
    onProgress([...chances], positions.length);
  }

  const blunders: Blunder[] = [];
  for (const [ply, move] of moves.entries()) {
    if (move.color !== game.you || chances[ply]! - chances[ply + 1]! < SUSPICIOUS) continue;
    const blunder = await lookAgain(moves, ply, ply === moves.length - 1 ? draw : null, engine);
    if (!blunder) continue;
    blunders.push(blunder);
    [chances[ply], chances[ply + 1]] = [blunder.from, blunder.to]; // what the text says, the ridge shows
  }
  return { chances, blunders };
}

const uciOf = ({ from, to, promotion = '' }: { from: string; to: string; promotion?: string }) => `${from}${to}${promotion}`;
const lineInput = (move: LineMove) => parseUci(uciOf(move))!;
const sideToMove = (fen: string) => fen.split(' ')[1];

async function chancesAt(fen: string, yourMove: boolean, engine: Searcher): Promise<number> {
  const found = await engine.search({ fen, depth: QUICK });
  if (!found) return gameOver(fen, yourMove);
  return winningChances(yourMove ? found.score : forOpponent(found.score));
}

/** With no legal move left: checkmate for whoever just moved, or stalemate. */
function gameOver(fen: string, yourMove: boolean): number {
  if (!replay(fen, []).isCheckmate()) return 50;
  return yourMove ? 0 : 100;
}

/** Why the board says this game is a draw, or null if the players agreed to one or ran out of time. */
function drawReason(end: Chess): DrawReason | null {
  if (end.isStalemate()) return 'stalemate';
  if (end.isInsufficientMaterial()) return 'material';
  if (end.isThreefoldRepetition()) return 'repetition';
  return end.isDrawByFiftyMoves() ? 'fifty' : null;
}

const EVEN: Score = { kind: 'cp', cp: 0 };

/** A deep look at one of your moves. Null if it isn't a blunder after all. */
async function lookAgain(moves: readonly LineMove[], ply: number, draw: DrawReason | null, engine: Searcher): Promise<Blunder | null> {
  const move = moves[ply]!;
  const { fenBefore: fen, fenAfter } = move;
  const played = uciOf(move);
  const best = await engine.search({ fen, depth: DEEP });
  if (!best || best.moves[0] === played) return null;

  const after = draw ? null : await engine.search({ fen: fenAfter, depth: DEEP });
  if (!draw && !after && replay(fenAfter, []).isCheckmate()) return null;
  const playedScore = after ? forOpponent(after.score) : EVEN;
  const [from, to] = [winningChances(best.score), winningChances(playedScore)];
  if (!isBlunder(from, to)) return null;

  const others = legalMoves(fen).filter((uci) => uci !== best.moves[0]);
  const second = (await engine.search({ fen, depth: DEEP, only: others }))!; // your move is one of them
  const before = moves[ply - 1];
  return {
    ply,
    fen,
    ...(before && { before: { fen: before.fenBefore, move: uciOf(before) } }),
    played,
    ...(draw ? { draw } : !after && { draw: 'stalemate' as const }),
    best: best.moves.slice(0, KEEP),
    reply: after?.moves.slice(0, KEEP) ?? [],
    bestScore: best.score,
    playedScore,
    from,
    to,
    second: Math.min(from, winningChances(second.score)),
  };
}

const legalMoves = (fen: string): string[] => replay(fen, []).moves({ verbose: true }).map((m) => uciOf(toMoveInput(m)));

/** Plays a line of "e2e4" moves from a position, as far as it's legal. */
export function playLine(fen: string, line: readonly string[]): { chess: Chess; played: ReturnType<Chess['move']>[] } {
  const chess = replay(fen, []);
  const played = [];
  for (const uci of line) {
    const input = parseUci(uci);
    const move = input && tryMove(chess, input);
    if (!move) break;
    played.push(move);
  }
  return { chess, played };
}
