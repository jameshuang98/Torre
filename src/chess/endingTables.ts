/*
 * Works out every position of an ending backwards from checkmate, the way endgame tablebases are made. Only tests use
 * it, to prove endings.ts, so it imports nothing from there and has its own code for how the pieces move.
 * White has the pieces, and Black only a king. Squares are 0 for a1, 7 for h1, 63 for h8.
 */

export type Kind = 'q' | 'r' | 'p';

/** 0 where White has no forced win. Otherwise how far it is. For a pawn that's only to its promotion, and else to mate. */
export interface Table {
  /** With White to move, the moves White still needs. */
  white: Uint8Array;
  /** With Black to move, 1 more than that, so 1 is mate already. */
  black: Uint8Array;
}

/** Where the second piece would be when there's only one. */
export const NONE = -1;

const file = (s: number) => s & 7;
const rank = (s: number) => s >> 3;
export const near = (a: number, b: number) => Math.abs(file(a) - file(b)) <= 1 && Math.abs(rank(a) - rank(b)) <= 1;

const SQUARES = Array.from({ length: 64 }, (_, s) => s);
const KING_MOVES = SQUARES.map((s) => SQUARES.filter((t) => t !== s && near(s, t)));
/** The squares in each direction from each square, nearest first. */
const rays = (steps: readonly (readonly [number, number])[]) =>
  SQUARES.map((s) =>
    steps.map(([df, dr]) => {
      const ray: number[] = [];
      for (let f = file(s) + df, r = rank(s) + dr; f >= 0 && f < 8 && r >= 0 && r < 8; f += df, r += dr) ray.push(r * 8 + f);
      return ray;
    }),
  );
const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const RAYS = { r: rays(STRAIGHT), q: rays([...STRAIGHT, [1, 1], [1, -1], [-1, 1], [-1, -1]]) };

/** Where a position is in a table. With two pieces, either order gives the same place. */
export function place(king: number, lone: number, a: number, b = NONE): number {
  const pieces = b === NONE ? a : a < b ? (a << 6) | b : (b << 6) | a;
  return (king << 18) | (lone << 12) | pieces;
}

/** Does the piece on `from` attack `to`? Only White's king and the other piece can be in its way. */
export function attacks(kind: Kind, from: number, to: number, king: number, other = NONE): boolean {
  const [df, dr] = [file(to) - file(from), rank(to) - rank(from)];
  if (kind === 'p') return dr === 1 && Math.abs(df) === 1;
  if (from === to || !(df === 0 || dr === 0 || (kind === 'q' && Math.abs(df) === Math.abs(dr)))) return false;
  const step = Math.sign(dr) * 8 + Math.sign(df);
  for (let s = from + step; s !== to; s += step) if (s === king || s === other) return false;
  return true;
}

/** Calls `visit` for every way to set up the pieces, whoever is to move. */
export function eachPosition(kind: Kind, count: 1 | 2, visit: (king: number, lone: number, a: number, b: number) => void): void {
  const on = kind === 'p' ? SQUARES.slice(8, 56) : SQUARES;
  for (const king of SQUARES) {
    for (const lone of SQUARES) {
      if (near(king, lone)) continue;
      const free = on.filter((s) => s !== king && s !== lone);
      for (const [i, a] of free.entries()) {
        if (count === 1) visit(king, lone, a, NONE);
        else for (const b of free.slice(i + 1)) visit(king, lone, a, b);
      }
    }
  }
}

/** True if Black's king is attacked. Then it can't be White's move. */
export const inCheck = (kind: Kind, king: number, lone: number, a: number, b = NONE) =>
  attacks(kind, a, lone, king, b) || (b !== NONE && attacks(kind, b, lone, king, a));

/** With a rook or a queen, no win takes longer than this. Two rooks can be this far from mate too, once one is taken. */
const LONGEST = 16;

/** Solves an ending. `next` is what it can turn into: the queen or rook a pawn becomes, or the rook left of two. */
export function solve(kind: Kind, count: 1 | 2, next?: Partial<Record<Kind, Table>>): Table {
  const white = new Uint8Array(1 << 24);
  const black = new Uint8Array(1 << 24);

  /** Does White have a move to a position where Black, to move, is lost? */
  const whiteWins = (king: number, lone: number, a: number, b: number): boolean => {
    for (const to of KING_MOVES[king]!) {
      if (to !== a && to !== b && !near(to, lone) && black[place(to, lone, a, b)]) return true;
    }
    if (kind === 'p') {
      const one = a + 8;
      if (one === king || one === lone) return false;
      // A bishop or a knight can't mate, so there are only two pieces to become.
      if (rank(one) === 7) return (['q', 'r'] as const).some((into) => next![into]!.black[place(king, lone, one)]);
      const two = one + 8;
      return black[place(king, lone, one)]! > 0 || (rank(a) === 1 && two !== king && two !== lone && black[place(king, lone, two)]! > 0);
    }
    return [[a, b], [b, a]].some(([piece, other]) => {
      if (piece === NONE) return false;
      for (const ray of RAYS[kind][piece!]!) {
        for (const to of ray) {
          if (to === king || to === lone || to === other) break;
          if (black[place(king, lone, to, other)]) return true;
        }
      }
      return false;
    });
  };

  /** Is Black, to move, checkmated, or left with only moves that lose in fewer than `n`? */
  const blackLoses = (king: number, lone: number, a: number, b: number, n: number): boolean => {
    let moves = 0;
    for (const to of KING_MOVES[lone]!) {
      if (near(to, king)) continue;
      // A piece the king takes guards nothing.
      const [left, other] = to === a ? [b, NONE] : to === b ? [a, NONE] : [a, b];
      if (left !== NONE && inCheck(kind, king, to, left, other)) continue;
      moves++;
      const wins = to !== a && to !== b ? white[place(king, to, a, b)]! : left === NONE ? 0 : next![kind]!.white[place(king, to, left)]!;
      if (wins === 0 || wins >= n) return false;
    }
    return moves > 0 || inCheck(kind, king, lone, a, b);
  };

  for (let n = 1, found = true; found || n <= LONGEST + 1; n++) {
    found = false;
    const lost: number[] = [];
    eachPosition(kind, count, (king, lone, a, b) => {
      const i = place(king, lone, a, b);
      if (!black[i] && blackLoses(king, lone, a, b, n)) lost.push(i);
    });
    for (const i of lost) black[i] = n;
    eachPosition(kind, count, (king, lone, a, b) => {
      const i = place(king, lone, a, b);
      if (white[i] || inCheck(kind, king, lone, a, b) || !whiteWins(king, lone, a, b)) return;
      white[i] = n;
      found = true;
    });
  }
  return { white, black };
}
