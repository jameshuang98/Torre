// The right moves in your repertoire, read from the opening files with chess.js, for the journeys that review them.
// It shares no code with the app, so a mistake there can't hide here.
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';

export const STATUS = '.study__panel [role=status]';
const placement = (fen) => fen.split(' ')[0];

/** The lines you can practice in an opening, in the file's order: each one's name and moves. A trap set against you is left out. */
export function linesOf({ slug, side }) {
  const text = readFileSync(new URL(`../../../src/content/openings/${slug}.pgn`, import.meta.url), 'utf8');
  return text.replace(/\r/g, '').split(/\n(?=\[Line )/).flatMap((game) => {
    const header = (name) => new RegExp(`\\[${name} "([^"]*)"\\]`).exec(game)?.[1];
    if (header('Kind') === 'trap' && header('TrapSetBy') !== side) return [];
    const words = game.replace(/^\[.*\]$/gm, '').replace(/\{[^}]*\}/g, ' ').replace(/\d+\.+/g, ' ').split(/\s+/);
    const chess = new Chess();
    const sans = words.map((word) => word.replace(/[!?]+$/, '')).filter((san) => san !== '' && san !== '*');
    const moves = sans.map((san) => chess.move(san)).map((m) => ({
      san: m.san,
      from: m.from,
      to: m.to,
      yours: m.color === side[0],
      before: placement(m.before),
      after: placement(m.after),
    }));
    return [{ name: header('Line'), moves }];
  });
}

/** Every position where it's your move, by what the board shows: its right moves, and the line that has each. */
export function answersIn(...openings) {
  const byBoard = new Map();
  for (const opening of openings) {
    for (const { name, moves } of linesOf(opening)) {
      for (const { san, from, to, yours, before } of moves) {
        if (!yours) continue;
        const known = byBoard.get(before) ?? [];
        if (!known.some((m) => m.san === san)) known.push({ san, from, to, line: name });
        byBoard.set(before, known);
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
