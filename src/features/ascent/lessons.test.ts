import { describe, expect, it } from 'vitest';
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { FLOORS } from '../../ascent/floors';
import { canForceMate } from '../../chess/endings';
import { lessonFor, type LessonStep } from './lessons';

/*
 * Checks what the lessons say about chess. Each step states its facts in [Claims<n> "..."] headers, about the
 * position after n moves of its line (Claims0 is the start), and this file proves them with chess.js:
 *
 *   attackers e4 w 2    two white pieces attack e4 (pinned ones included)
 *   defenders e4 b 0    no black piece could legally take back on e4 if White captured there
 *   forks c7 e8 a8      the piece on c7 attacks both e8 and a8
 *   pinned c6 e8        the piece on c6 may not legally leave its line to its own king on e8
 *   shields d7 d8       taking the piece on d7 off the board exposes d8 to an attack it isn't under now
 *   frozen d5           the piece on d5 has no legal move at all
 *   flights g8 0        the king on g8 has no legal move
 *   replies 1           the side to move has exactly one legal move
 *   blunder Rxd5 Re1#   if you play Rxd5 here, Re1# is legal and mates you
 *   check, mate, no-mate
 *   gained 3            you are 3 points up on the start of the step, and nothing takes back at once
 *
 * And for the endgames, where White plays against a lone king:
 *
 *   won                 White can force mate, whatever Black does
 *   only Kd4            Kd4 is the one move that still does
 *   draws Qg6+ Qh4+     these moves give up the win
 *   stalemates Qc7      Qc7 is stalemate
 *   retreats 6          every legal move takes the king to the sixth rank
 *   room e6 16          the king on e6 can walk over 16 squares, its own included, while White's pieces stay put
 */

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');

function material(chess: Chess, side: Color): number {
  return chess.board().flat().reduce((sum, p) => sum + (p ? VALUE[p.type] * (p.color === side ? 1 : -1) : 0), 0);
}

/** The same position with `side` to move. Null if that isn't a legal position (the other king would be in check). */
function withTurn(chess: Chess, side: Color): Chess | null {
  const fields = chess.fen().split(' ');
  if (fields[1] !== side) fields[3] = '-';
  fields[1] = side;
  const turned = new Chess(fields.join(' '), { skipValidation: true });
  const theirKing = turned.findPiece({ type: 'k', color: other(side) })[0];
  return theirKing && turned.isAttacked(theirKing, side) ? null : turned;
}

/** How many `side` pieces could legally take back after the other side captures on `square`. */
function defenders(chess: Chess, square: Square, side: Color): number {
  const takers = chess.attackers(square, other(side));
  const counts = takers.map((from) => {
    const taken = withTurn(chess, other(side));
    const move = taken?.moves({ verbose: true }).find((m) => m.from === from && m.to === square);
    if (!taken || !move) return null;
    taken.move(move);
    return new Set(taken.moves({ verbose: true }).filter((m) => m.to === square).map((m) => m.from)).size;
  });
  const legal = counts.filter((n): n is number => n !== null);
  if (legal.length > 0) return Math.max(...legal);
  return chess.attackers(square, side).length;
}

/** The position after `san`, for a question about it. */
function after(chess: Chess, san: string): Chess {
  const next = new Chess(chess.fen());
  next.move(san);
  return next;
}

/** How many squares the king on `from` can walk to, one step at a time, while the other side's pieces stay where they are. */
function room(chess: Chess, from: Square): number {
  const king = chess.get(from);
  if (king?.type !== 'k') return 0;
  const without = new Chess(chess.fen(), { skipValidation: true });
  without.remove(from); // it can't hide behind itself
  const reached = new Set([from]);
  for (const square of reached) {
    for (const [df, dr] of [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]] as const) {
      const next = `${String.fromCharCode(square.charCodeAt(0) + df)}${Number(square[1]) + dr}`;
      if (/^[a-h][1-8]$/.test(next) && !without.isAttacked(next as Square, other(king.color))) reached.add(next as Square);
    }
  }
  return reached.size;
}

/** Returns what is wrong with a claim, or null when it holds. */
function disprove(claim: string, chess: Chess, start: Chess, you: Color): string | null {
  const [verb, ...args] = claim.split(/\s+/);
  const square = args[0] as Square;
  const is = (actual: unknown, wanted: unknown) => (actual === wanted ? null : `"${claim}" is false: it is ${String(actual)}`);
  switch (verb) {
    case 'attackers':
      return is(chess.attackers(square, args[1] as Color).length, Number(args[2]));
    case 'defenders':
      return is(defenders(chess, square, args[1] as Color), Number(args[2]));
    case 'forks': {
      const piece = chess.get(square);
      if (!piece) return `"${claim}": ${square} is empty`;
      const missed = args.slice(1).filter((target) => {
        const victim = chess.get(target as Square);
        return victim?.color !== other(piece.color) || !chess.attackers(target as Square, piece.color).includes(square);
      });
      return args.length < 3 || missed.length > 0 ? `"${claim}" is false for ${missed.join(', ') || 'fewer than two targets'}` : null;
    }
    case 'pinned': {
      const piece = chess.get(square);
      const king = args[1] as Square;
      if (!piece || chess.get(king)?.type !== 'k' || chess.get(king)?.color !== piece.color) return `"${claim}": no such pin`;
      const lifted = new Chess(chess.fen(), { skipValidation: true });
      lifted.remove(square);
      return is(!chess.isAttacked(king, other(piece.color)) && lifted.isAttacked(king, other(piece.color)), true);
    }
    case 'shields': {
      const piece = chess.get(square);
      if (!piece) return `"${claim}": ${square} is empty`;
      const lifted = new Chess(chess.fen(), { skipValidation: true });
      lifted.remove(square);
      const behind = args[1] as Square;
      const more = lifted.attackers(behind, other(piece.color)).length > chess.attackers(behind, other(piece.color)).length;
      return is(more, true);
    }
    case 'flights': {
      const king = chess.get(square);
      const turned = king?.type === 'k' ? withTurn(chess, king.color) : null;
      return turned ? is(turned.moves({ verbose: true }).filter((m) => m.from === square).length, Number(args[1])) : `"${claim}": no king to check`;
    }
    case 'frozen': {
      const piece = chess.get(square);
      const turned = piece ? withTurn(chess, piece.color) : null;
      return turned ? is(turned.moves({ verbose: true }).filter((m) => m.from === square).length, 0) : `"${claim}": no piece to check`;
    }
    case 'replies':
      return is(chess.moves().length, Number(args[0]));
    case 'blunder': {
      const tried = new Chess(chess.fen());
      tried.move(args[0]!);
      tried.move(args[1]!);
      return is(tried.isCheckmate(), true);
    }
    case 'check':
      return is(chess.inCheck(), true);
    case 'mate':
      return is(chess.isCheckmate(), true);
    case 'no-mate':
      return is(chess.isCheckmate(), false);
    case 'gained': {
      const last = chess.history({ verbose: true }).at(-1);
      const gain = material(chess, you) - material(start, you);
      if (gain !== Number(args[0])) return `"${claim}" is false: it is ${gain}`;
      const back = last && chess.moves({ verbose: true }).find((m) => m.captured && m.to === last.to);
      return back ? `"${claim}": ${back.san} takes back` : null;
    }
    case 'won':
      return is(canForceMate(chess), true);
    case 'only':
      return is(chess.moves().filter((san) => canForceMate(after(chess, san))).join(' '), args[0]);
    case 'draws':
      return is(args.length > 0 && canForceMate(chess) && args.every((san) => !canForceMate(after(chess, san))), true);
    case 'stalemates':
      return is(after(chess, args[0]!).isStalemate(), true);
    case 'retreats': {
      const moves = chess.moves({ verbose: true });
      return is(moves.length > 0 && moves.every((m) => m.piece === 'k' && m.to[1] === args[0]), true);
    }
    case 'room':
      return is(room(chess, square), Number(args[1]));
    default:
      return `unknown claim "${claim}"`;
  }
}

/** Every claim in a step, with the position it is about. */
function claims(step: LessonStep): { claim: string; chess: Chess }[] {
  return Object.entries(step.line.headers).flatMap(([name, text]) => {
    const ply = /^Claims(\d+)$/.exec(name)?.[1];
    if (ply === undefined) return [];
    if (Number(ply) > step.line.moves.length) throw new Error(`${step.title}: ${name} is past the last move`);
    const chess = new Chess(step.line.startFen);
    for (const m of step.line.moves.slice(0, Number(ply))) chess.move(m.san);
    return text.split(';').map((claim) => ({ claim: claim.trim(), chess }));
  });
}

describe.each(FLOORS.filter((f) => f.kind !== 'opening'))('the lesson on floor $number', ({ number }) => {
  const steps = lessonFor(number);

  it('is short, and every step is titled, explained and yours to solve', () => {
    expect(steps.length).toBeGreaterThanOrEqual(2);
    expect(steps.length).toBeLessThanOrEqual(4);
    for (const { title, line } of steps) {
      expect(title).not.toBe('');
      expect(line.intro?.text, title).toBeTruthy();
      expect(line.moves.length % 2, `${title}: ends on your move`).toBe(1);
      expect(line.moves.at(-1)?.note?.text, title).toBeTruthy();
      expect([line.intro, ...line.moves.map((m) => m.note)].flatMap((n) => n?.invalid ?? []), title).toEqual([]);
      expect(line.skippedVariations, title).toBe(0);
    }
  });

  it('states facts that are true on the board', () => {
    for (const step of steps) {
      const start = new Chess(step.line.startFen);
      const found = claims(step);
      expect(found.some(({ claim }) => /^(gained|mate|won)/.test(claim)), `${step.title}: says what you won`).toBe(true);
      const problems = found.map(({ claim, chess }) => disprove(claim, chess, start, step.you)).filter((p) => p !== null);
      expect(problems, step.title).toEqual([]);
    }
  });

  it('never has a second mate, which the lesson would wrongly turn down', () => {
    for (const { title, line } of steps) {
      for (const move of line.moves.filter((m) => m.san.endsWith('#'))) {
        const mates = new Chess(move.fenBefore).moves().filter((san) => san.endsWith('#'));
        expect(mates, title).toEqual([move.san]);
      }
    }
  });

  it('draws arrows only from a piece to a square it attacks or moves to', () => {
    for (const { title, line } of steps) {
      const notes = [
        { note: line.intro, fen: line.startFen, moved: null },
        ...line.moves.map((m) => ({ note: m.note, fen: m.fenAfter, moved: m })),
      ];
      for (const { note, fen, moved } of notes) {
        const chess = new Chess(fen);
        for (const { from, to } of note?.arrows ?? []) {
          if (moved?.from === from && moved.to === to) continue;
          const piece = chess.get(from as Square);
          const reaches = piece && (chess.attackers(to as Square, piece.color).includes(from as Square) || withTurn(chess, piece.color)?.moves({ verbose: true }).some((m) => m.from === from && m.to === to));
          expect(reaches, `${title}: arrow ${from}${to}`).toBe(true);
        }
      }
    }
  });
});
