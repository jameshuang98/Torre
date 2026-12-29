// Solving the puzzle on the board, for the journeys that meet puzzles.
import { Chess } from 'chess.js';

export const STATUS = '.study__panel [role=status]';
const PROMOTION = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' };
export const placement = (chess) => chess.fen().split(' ')[0];
const uci = (s) => ({ from: s.slice(0, 2), to: s.slice(2, 4), promotion: s[4] });

/** Each data file the page loads, read once: its puzzles by what the board shows after the opponent's first move. */
const indexed = new Map();
async function index(url) {
  const { rows } = await (await fetch(url)).json();
  const byBoard = new Map();
  for (const [id, fen, moves, rating] of rows) {
    const chess = new Chess(fen);
    chess.move(uci(moves.split(' ')[0]));
    const board = placement(chess);
    byBoard.set(board, [...(byBoard.get(board) ?? []), { id, fen, moves, rating }]);
  }
  return byBoard;
}

/** The puzzle isn't named on screen, so match the board to the data files the page loaded. */
export async function identify(t) {
  await t.until('the opponent’s first move', async () => / played \d+\./.test(await t.text(STATUS)));
  const urls = await t.read(() => performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /\/puzzles\/r\d+\.json/.test(n)));
  for (const url of urls) if (!indexed.has(url)) indexed.set(url, index(url));
  const files = await Promise.all([...new Set(urls)].map((url) => indexed.get(url)));
  // Poll: the board still shows the old position while the first move slides into place.
  const found = await t.until('a puzzle in the data that matches the board', async () => {
    const board = await t.board();
    const matches = files.flatMap((byBoard) => byBoard.get(board) ?? []);
    return matches.length > 0 && matches;
  });
  if (found.length !== 1) throw new Error(`${found.length} puzzles share this position: run the journey again`);
  const [puzzle] = found;
  const chess = new Chess(puzzle.fen);
  const moves = puzzle.moves.split(' ').map(uci);
  chess.move(moves[0]);
  t.note(`info puzzle ${puzzle.id}, rated ${puzzle.rating}, ${moves.length - 1} moves to go`);
  return { ...puzzle, chess, solution: moves.slice(1) };
}

export async function play(t, move) {
  await t.move(move.from, move.to);
  if (move.promotion) await t.click('button', PROMOTION[move.promotion]);
}

/** Solves the puzzle on the board, checking the position after every move. */
export async function solve(t, puzzle) {
  for (const [i, move] of puzzle.solution.entries()) {
    puzzle.chess.move(move);
    // Even entries are yours. The app replies 400 ms after a right move, so check the settled position after the reply.
    if (i % 2 === 0) await play(t, move);
    if (i % 2 === 1 || i === puzzle.solution.length - 1) {
      await t.expectBoard(`${i % 2 === 0 ? 'you played' : 'the app replied'} ${move.from}-${move.to}`, placement(puzzle.chess));
    }
  }
}

/** A legal move that isn't the solution, and doesn't mate (any mate counts as solved). */
export function wrongMove({ chess, solution: [right] }) {
  const wrong = chess
    .moves({ verbose: true })
    .find((m) => !m.promotion && !m.san.includes('#') && !(m.from === right.from && m.to === right.to));
  if (!wrong) throw new Error('this puzzle has no wrong move to try: run the journey again');
  return wrong;
}
