import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js';
import { colorName, moveNumberOf, type Color } from '../chess/game';
import type { Blunder, DrawReason } from './model';
import { playLine } from './review';

/*
 * Says why a move was a blunder, and what the better move does. Everything here is read off the board along
 * Stockfish's own lines, and material is only given as the reason if the better move doesn't lose it too.
 * With nothing to point to, it says what Stockfish would play and leaves it there.
 */

export interface Explanation {
  /** Your move: "22. Ne5". */
  yours: string;
  /** What was wrong with your move. */
  why: string;
  /** The better move: "22. Rg3". */
  better: string;
  /** What it does. */
  betterWhy: string;
}

const NAMES: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
/** Winning or losing this much, in pawns, is worth a sentence. Two pawns, or a rook for a knight. */
const UNEVEN = 2;

export function explain(blunder: Blunder): Explanation {
  const best = playLine(blunder.fen, blunder.best).played;
  const yours = playLine(blunder.fen, [blunder.played, ...blunder.reply]).played;
  const [ifBest, ifYours] = [balance(best), balance(yours)];
  return {
    yours: label(yours[0]!),
    why: whyBad(blunder, yours, ifYours, ifBest),
    better: label(best[0]!),
    betterWhy: whyBetter(blunder, best, ifBest),
  };
}

/** "22... Nf4" */
function label(move: Move): string {
  return `${moveNumberOf(move.before)}${move.color === 'w' ? '.' : '...'} ${move.san}`;
}

/** "28... Kxe7 29. Qd7#": a number before each of White's moves, and before the first one. */
function lineText(moves: readonly Move[]): string {
  return moves.map((move, i) => (i === 0 || move.color === 'w' ? label(move) : move.san)).join(' ');
}

/** What a line wins and loses for the side that starts it, once equal pieces are traded off. */
interface Balance {
  won: PieceSymbol[];
  lost: PieceSymbol[];
  /** In pawns. */
  net: number;
  /** How many moves it took. */
  length: number;
}

const NOTHING: Balance = { won: [], lost: [], net: 0, length: 0 };
const points = (pieces: readonly PieceSymbol[]) => pieces.reduce((sum, p) => sum + VALUE[p], 0);

function count(moves: readonly Move[]): Balance {
  const captures = moves.filter((m) => m.captured);
  const won = captures.filter((m) => m.color === moves[0]!.color).map((m) => m.captured!);
  const lost: PieceSymbol[] = [];
  for (const { captured } of captures.filter((m) => m.color !== moves[0]!.color)) {
    const pair = won.indexOf(captured!);
    if (pair < 0) lost.push(captured!);
    else won.splice(pair, 1);
  }
  return { won, lost, net: points(won) - points(lost), length: moves.length };
}

/**
 * Counts a line's captures at a quiet moment: nobody is in check, and Stockfish's next move isn't a capture, so
 * no trade is half done. It takes the last such moment, or the first one that already had the same result.
 * A line with a promotion before that isn't counted.
 */
function balance(line: readonly Move[]): Balance {
  const quiet = line
    .map((move, i) => ({ move, i }))
    .filter(({ move, i }) => i > 0 && !move.captured && !move.promotion && !new Chess(move.before).inCheck())
    .map(({ i }) => count(line.slice(0, i)));
  const last = quiet.at(-1);
  if (!last || line.slice(0, last.length).some((move) => move.promotion)) return NOTHING;
  const same = quiet.find((_, i) => quiet.slice(i).every((later) => later.net === last.net))!;
  const lastCapture = line.slice(0, same.length).reduce((at, move, i) => (move.captured ? i + 1 : at), 0);
  return { ...same, length: lastCapture };
}

const COUNT = ['', 'a', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];

/** "a rook", or "a knight and two pawns", from the most valuable down. */
function pieceList(pieces: readonly PieceSymbol[]): string {
  const kinds = [...new Set(pieces)].sort((a, b) => VALUE[b] - VALUE[a]);
  const words = kinds.map((kind) => {
    const n = pieces.filter((p) => p === kind).length;
    return `${COUNT[n]} ${NAMES[kind]}${n > 1 ? 's' : ''}`;
  });
  return words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0]!;
}

/** "a rook for a bishop" */
const swap = (gained: readonly PieceSymbol[], paid: readonly PieceSymbol[]) => `${pieceList(gained)}${paid.length > 0 ? ` for ${pieceList(paid)}` : ''}`;

const DRAWS: Record<DrawReason, (them: string) => string> = {
  stalemate: (them) => `It is stalemate: ${them} has no legal move and isn’t in check, so the game is a draw.`,
  material: () => 'It leaves too few pieces to checkmate with, so the game is a draw.',
  repetition: () => 'It repeats the position for the third time, so the game is a draw.',
  fifty: () => 'It is the fiftieth move for each side without a capture or a pawn move, so the game is a draw.',
};

function whyBad({ draw, playedScore, bestScore }: Blunder, line: readonly Move[], ifYours: Balance, ifBest: Balance): string {
  const mine = line[0]!;
  const them = colorName(mine.color === 'w' ? 'b' : 'w');
  if (draw) return DRAWS[draw](them);

  const replies = line.slice(1);
  const reply = replies[0]!;
  if (playedScore.kind === 'mate') {
    const n = -playedScore.moves;
    const mated = replies.length === 2 * n - 1 && new Chess(replies.at(-1)!.after).isCheckmate();
    if (n === 1 && mated) return `It allows ${label(reply)}, checkmate.`;
    return `It lets ${them} force checkmate in ${n}${mated ? `: ${lineText(replies)}` : `, starting with ${label(reply)}`}.`;
  }

  // Counted only as far as the better move wouldn't have lost as much.
  const paid = mine.captured ? VALUE[mine.captured] : 0;
  const taken = reply.captured && VALUE[reply.captured] - paid + ifBest.net >= UNEVEN ? captureText(reply, 'your', paid) : null;
  if (taken) return taken;
  const loses = ifYours.net <= -UNEVEN && ifBest.net - ifYours.net >= UNEVEN;
  const fork = forkText(reply, replies[2], 'your');
  if (fork && ifBest.net > -UNEVEN) return fork;
  if (loses) return `After ${lineText(line.slice(1, ifYours.length))}, you have lost ${swap(ifYours.lost, ifYours.won)}.`;
  if (bestScore.kind === 'mate') return `It misses checkmate in ${bestScore.moves}.`;
  if (ifBest.net >= UNEVEN && ifBest.net - ifYours.net >= UNEVEN) return `It misses a chance to win ${swap(ifBest.won, ifBest.lost)}.`;
  return `${them}’s best reply is ${label(reply)}${replies.length > 2 ? `, and Stockfish goes on ${lineText(replies.slice(1, 4))}` : ''}.`;
}

function whyBetter(blunder: Blunder, line: readonly Move[], ifBest: Balance): string {
  const move = line[0]!;
  const { bestScore, from } = blunder;
  if (bestScore.kind === 'mate') {
    if (new Chess(move.after).isCheckmate()) return 'It is checkmate.';
    const mates = line.length === 2 * bestScore.moves - 1 && new Chess(line.at(-1)!.after).isCheckmate();
    return `It forces checkmate in ${bestScore.moves}${mates ? `: ${lineText(line)}` : ''}.`;
  }
  const wins = ifBest.net >= UNEVEN ? `It wins ${swap(ifBest.won, ifBest.lost)}${ifBest.length > 1 ? `: ${lineText(line.slice(0, ifBest.length))}` : ''}.` : null;
  const fact = captureText(move, 'the', 0) ?? forkText(move, line[2], 'the') ?? wins ?? rescueText(blunder, move) ?? pinText(move);
  return fact ? `${fact} ${standing(from)}` : standing(from);
}

/** Where the better move leaves you, from the same winning chances the page shows. */
function standing(chances: number): string {
  if (chances >= 90) return 'You would be winning.';
  if (chances >= 60) return 'You would be better.';
  if (chances >= 40) return 'The game would be about even.';
  return 'You would be worse, but still in the game.';
}

const legalCaptures = (fen: string, square: string): Move[] => new Chess(fen).moves({ verbose: true }).filter((m) => m.captured && m.to === square);

/**
 * "28... Qxf5 takes your queen, and nothing can take back." Null unless the capture itself wins something:
 * `paid` is the value of what the other side had just taken.
 */
function captureText(move: Move, whose: 'your' | 'the', paid: number): string | null {
  if (!move.captured || move.isEnPassant()) return null;
  const gain = VALUE[move.captured] - paid;
  const taken = whose === 'your' ? `your ${NAMES[move.captured]}` : `the ${NAMES[move.captured]} on ${move.to}`;
  const subject = whose === 'your' ? label(move) : 'It';
  if (gain >= UNEVEN && legalCaptures(move.after, move.to).length === 0) return `${subject} takes ${taken}, and nothing can take back.`;
  if (gain - VALUE[move.piece] >= UNEVEN) return `${subject} takes ${taken} with a ${NAMES[move.piece]}, which is worth less.`;
  return null;
}

/** What the piece on `square` attacks and could win: the king, anything worth more, and any piece nothing guards. */
function targets(fen: string, square: Square, side: Color): Square[] {
  const chess = new Chess(fen);
  const attacker = chess.get(square)!;
  return chess
    .board()
    .flat()
    .filter((p) => p !== null)
    .filter((p) => p.color === side && p.type !== 'p' && chess.attackers(p.square, attacker.color).includes(square))
    .filter((p) => VALUE[p.type] > VALUE[attacker.type] || chess.attackers(p.square, side).length === 0)
    .map((p) => p.square);
}

/** A fork that works: it attacks two pieces, can't be captured, and Stockfish's line goes on to take one of them. */
function forkText(move: Move, next: Move | undefined, whose: 'your' | 'the'): string | null {
  const hit = targets(move.after, move.to, move.color === 'w' ? 'b' : 'w');
  if (hit.length < 2 || next?.from !== move.to || !next.captured || !hit.includes(next.to)) return null;
  if (legalCaptures(move.after, move.to).length > 0) return null;
  const chess = new Chess(move.after);
  const names = hit.map((square) => `${whose} ${NAMES[chess.get(square)!.type]} on ${square}`);
  const subject = whose === 'your' ? `${label(move)} is a fork` : 'It is a fork';
  return `${subject}: it attacks ${names.slice(0, -1).join(', ')} and ${names.at(-1)}.`;
}

/** The better move saves the piece your move left to be taken. */
function rescueText({ fen, played, reply }: Blunder, move: Move): string | null {
  const taken = playLine(fen, [played, ...reply.slice(0, 1)]).played[1];
  if (!taken?.captured || taken.to !== move.from) return null;
  if (legalCaptures(move.after, move.to).length > 0) return null;
  return `It moves your ${NAMES[move.piece]} to safety.`;
}

/** "It pins the bishop on g5 to the king." */
function pinText(move: Move): string | null {
  const chess = new Chess(move.after);
  if (chess.inCheck() || legalCaptures(move.after, move.to).length > 0) return null;
  const them = chess.turn();
  const king = chess.findPiece({ type: 'k', color: them })[0]!;
  for (const piece of chess.board().flat()) {
    if (piece?.color !== them || piece.type === 'k' || piece.type === 'p') continue;
    const lifted = new Chess(move.after);
    lifted.remove(piece.square);
    if (lifted.attackers(king, move.color).includes(move.to)) return `It pins the ${NAMES[piece.type]} on ${piece.square} to the king.`;
  }
  return null;
}
