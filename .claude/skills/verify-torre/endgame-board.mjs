// Winning the endgame on the board, or spoiling it, for the journeys that meet the engine. It needs Node 22.18 or newer.
import { Chess } from 'chess.js';
import { place, solve } from '../../../src/chess/endingTables.ts';
import { placement, play, STATUS } from './puzzle-board.mjs';

const index = (square) => square.charCodeAt(0) - 97 + 8 * (Number(square[1]) - 1);
const tables = {};
const table = (kinds) =>
  (tables[kinds] ??= solve(kinds[0], kinds.length, kinds === 'p' ? { q: table('q'), r: table('r') } : kinds === 'rr' ? { r: table('r') } : undefined));

/** How far White still has to go with Black to move, or null if the win is gone. Lower is better. */
function toGo(chess) {
  const men = chess.board().flat().filter(Boolean);
  const king = (color) => index(men.find((m) => m.type === 'k' && m.color === color).square);
  const pieces = men.filter((m) => m.type !== 'k');
  const kinds = pieces.map((m) => m.type).join('');
  if (!['q', 'r', 'rr', 'p'].includes(kinds)) return null;
  const moves = table(kinds).black[place(king('w'), king('b'), ...pieces.map((m) => index(m.square)))];
  return moves === 0 ? null : moves + (kinds === 'p' ? 30 : 0);
}

const after = (chess, move) => new Chess(move.after);

/** The fastest win. */
function best(chess) {
  const moves = chess.moves({ verbose: true }).map((move) => ({ move, left: toGo(after(chess, move)) }));
  return moves.filter((m) => m.left !== null).sort((a, b) => a.left - b.left)[0].move;
}

/** A stalemate if there is one. Otherwise the winning move that leaves Black the fewest replies, without mating. */
function spoil(chess) {
  const moves = chess.moves({ verbose: true }).map((move) => ({ move, next: after(chess, move) }));
  const stalemate = moves.find((m) => m.next.isStalemate());
  if (stalemate) return stalemate.move;
  const safe = moves.filter((m) => !m.next.isCheckmate() && toGo(m.next) !== null);
  return safe.sort((a, b) => a.next.moves().length - b.next.moves().length || toGo(a.next) - toGo(b.next))[0].move;
}

/** Plays the position on the board with `choose`, reading Black's replies off the page, until the game is over. */
async function playOut(t, choose) {
  const chess = new Chess(`${await t.board()} w - - 0 1`);
  while (!chess.isGameOver()) {
    const move = choose(chess);
    chess.move(move);
    await play(t, move);
    if (chess.isGameOver()) break;
    const replied = new RegExp(`Black played ${chess.moveNumber()}\\.\\.\\. (\\S+?)\\. Your move`);
    chess.move(await t.until(`Black’s reply to ${move.san}`, async () => replied.exec(await t.text(STATUS))?.[1]));
    // Black's king slides into place, over anything a click is meant for.
    await t.until(`the board after ${chess.history().at(-1)}`, async () => (await t.board()) === placement(chess));
  }
  t.note(`info ${chess.history().join(' ')}`);
  return chess;
}

export const win = (t) => playOut(t, best);
export const stalemate = (t) => playOut(t, spoil);
