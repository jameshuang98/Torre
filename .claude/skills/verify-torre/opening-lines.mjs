// The right moves in your repertoire, read from the opening files with chess.js, for the journeys that review them.
// It shares no code with the app, so a mistake there can't hide here.
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';

export const STATUS = '.study__panel [role=status]';
const placement = (fen) => fen.split(' ')[0];

/** Every position where it's your move, by what the board shows: its right moves, and the line that has each. */
export function answersIn(...openings) {
  const byBoard = new Map();
  for (const { slug, side } of openings) {
    const text = readFileSync(new URL(`../../../src/content/openings/${slug}.pgn`, import.meta.url), 'utf8');
    for (const game of text.replace(/\r/g, '').split(/\n(?=\[Line )/)) {
      const header = (name) => new RegExp(`\\[${name} "([^"]*)"\\]`).exec(game)?.[1];
      if (header('Kind') === 'trap' && header('TrapSetBy') !== side) continue;
      const moves = game.replace(/^\[.*\]$/gm, '').replace(/\{[^}]*\}/g, ' ').replace(/\d+\.+/g, ' ').split(/\s+/);
      const chess = new Chess();
      for (const word of moves) {
        const san = word.replace(/[!?]+$/, '');
        if (san === '' || san === '*') continue;
        const move = chess.move(san);
        if (move.color !== side[0]) continue;
        const board = placement(move.before);
        const known = byBoard.get(board) ?? [];
        if (!known.some((m) => m.san === move.san)) known.push({ san: move.san, from: move.from, to: move.to, line: header('Line') });
        byBoard.set(board, known);
      }
    }
  }
  return byBoard;
}

/** Waits for a position to answer, and gives its right moves. */
export async function asked(t, answers) {
  await t.until('your turn', async () => (await t.text(STATUS)).includes('Your move as'));
  return t.until('a position from the repertoire', async () => answers.get(await t.board()));
}

/** Plays the first right move, and waits for the result. */
export async function answer(t, answers) {
  const [move] = await asked(t, answers);
  await t.move(move.from, move.to);
  await t.expectText(move.san, STATUS);
  return move;
}
