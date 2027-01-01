import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { canForceMate, pawnWins } from './endings';
import { eachPosition, inCheck, NONE, place, solve, type Kind, type Table } from './endingTables';

/*
 * The proof of endings.ts, against every position of the endings it's for. The tables themselves are checked against
 * chess.js on samples, and against what's known: a queen mates in 10 at most, a rook in 16, two rooks in 7, and
 * Stockfish's own king-and-pawn table has 111,282 wins with the pawn on files a to d.
 */

const queen = solve('q', 1);
const rook = solve('r', 1);
const pawn = solve('p', 1, { q: queen, r: rook });
const rooks = solve('r', 2, { r: rook });

const ENDINGS: { name: string; kind: Kind; count: 1 | 2; table: Table }[] = [
  { name: 'queen', kind: 'q', count: 1, table: queen },
  { name: 'rook', kind: 'r', count: 1, table: rook },
  { name: 'two rooks', kind: 'r', count: 2, table: rooks },
  { name: 'pawn', kind: 'p', count: 1, table: pawn },
];

/** The position on a real board. */
function onBoard(kind: Kind, turn: 'w' | 'b', king: number, lone: number, a: number, b: number): Chess {
  const squares = Array<string>(64).fill('1');
  squares[king] = 'K';
  squares[lone] = 'k';
  squares[a] = kind.toUpperCase();
  if (b !== NONE) squares[b] = kind.toUpperCase();
  const ranks = Array.from({ length: 8 }, (_, r) => squares.slice(r * 8, r * 8 + 8).join('')).reverse();
  return new Chess(`${ranks.join('/').replace(/1+/g, (empty) => String(empty.length))} ${turn} - - 0 1`);
}

/** About 1,500 positions, spread over the whole ending. */
function sample(kind: Kind, count: 1 | 2, visit: (king: number, lone: number, a: number, b: number) => void) {
  let total = 0;
  eachPosition(kind, count, () => void total++);
  const every = Math.floor(total / 1499);
  let i = 0;
  eachPosition(kind, count, (...position) => {
    if (i++ % every === 0) visit(...position);
  });
}

describe('the tables', () => {
  it('match what is known about these endings', () => {
    const longest = [queen, rook, rooks].map(({ white }) => white.reduce((a, b) => Math.max(a, b), 0));
    expect(longest).toEqual([10, 16, 7]);
    let wins = 0;
    eachPosition('p', 1, (king, lone, a) => {
      if ((a & 7) > 3) return;
      const i = place(king, lone, a);
      wins += Number(pawn.white[i]! > 0) + Number(pawn.black[i]! > 0);
    });
    expect(wins).toBe(111282);
  });

  it.each(ENDINGS)('agree with chess.js about checks and mates with the $name', ({ kind, count, table }) => {
    const wrong: string[] = [];
    sample(kind, count, (king, lone, a, b) => {
      const i = place(king, lone, a, b);
      const black = onBoard(kind, 'b', king, lone, a, b);
      if (black.inCheck() !== inCheck(kind, king, lone, a, b) || black.isCheckmate() !== (table.black[i] === 1)) wrong.push(black.fen());
      if (kind === 'p' || inCheck(kind, king, lone, a, b)) return;
      const white = onBoard(kind, 'w', king, lone, a, b);
      if (white.moves().some((san) => san.endsWith('#')) !== (table.white[i] === 1)) wrong.push(white.fen());
    });
    expect(wrong).toEqual([]);
  });
});

describe('canForceMate', () => {
  it.each(ENDINGS.filter((e) => e.kind !== 'p'))('is right that the $name always wins with White to move', ({ kind, count, table }) => {
    let drawn = 0;
    eachPosition(kind, count, (king, lone, a, b) => {
      if (!inCheck(kind, king, lone, a, b) && !table.white[place(king, lone, a, b)]) drawn++;
    });
    expect(drawn).toBe(0);
  });

  it('is right about every position with a pawn and White to move', () => {
    let wrong = 0;
    eachPosition('p', 1, (king, lone, a) => {
      if (!inCheck('p', king, lone, a) && pawnWins(king, lone, a) !== pawn.white[place(king, lone, a)]! > 0) wrong++;
    });
    expect(wrong).toBe(0);
  });

  it.each(ENDINGS)('reads the $name off a board, with either side to move, and leaves the board alone', ({ kind, count, table }) => {
    const wrong: string[] = [];
    const seen = new Set<boolean>();
    sample(kind, count, (king, lone, a, b) => {
      for (const turn of ['w', 'b'] as const) {
        if (turn === 'w' && inCheck(kind, king, lone, a, b)) continue;
        const chess = onBoard(kind, turn, king, lone, a, b);
        const fen = chess.fen();
        const won = canForceMate(chess);
        seen.add(won);
        if (won !== table[turn === 'w' ? 'white' : 'black'][place(king, lone, a, b)]! > 0 || chess.fen() !== fen) wrong.push(fen);
      }
    });
    expect(wrong).toEqual([]);
    expect(seen.size).toBe(2);
  });

  it.each([
    ['8/8/8/8/8/2k5/8/K7 w - - 0 1', 'a bare king'],
    ['k7/8/1K6/8/8/8/8/N7 w - - 0 1', 'a pawn that became a knight'],
    ['k7/8/1K6/8/8/8/8/B7 b - - 0 1', 'a pawn that became a bishop'],
  ])('says %s can’t be won (%s)', (fen) => {
    expect(canForceMate(new Chess(fen))).toBe(false);
  });
});
