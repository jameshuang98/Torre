import type { Chess } from 'chess.js';
import { canForceMate } from '../chess/endings';
import { colorName } from '../chess/game';
import { countOf } from '../lib/countOf';

/** How an endgame against the engine ended. */
export interface Ending {
  won: boolean;
  title: string;
  /** Why, and after a mistake also the moves that still won, if there were only a few. */
  text: string;
}

const PIECES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' } as const;

/**
 * How the game on `chess` has ended for you, or null while it goes on. You play White, and only checkmate wins.
 * A draw ends it. So does a position you can no longer win, even if Black would still have to find the draw.
 */
export function endingOf(chess: Chess): Ending | null {
  const draw = (text: string) => ({ won: false, title: 'Draw', text });
  if (chess.isCheckmate()) return { won: true, title: 'Checkmate', text: `You won in ${countOf(chess.moveNumber(), 'move')}.` };
  if (chess.isStalemate()) {
    const text = `${colorName(chess.turn())} isn’t in check and has no legal move, so it’s a draw.`;
    return { won: false, title: 'Stalemate', text: text + betterMoves(chess) };
  }
  if (chess.isThreefoldRepetition()) return draw('The same position came up three times, so it’s a draw.');
  if (chess.isDrawByFiftyMoves()) return draw('Fifty moves went by without a capture or a pawn move, so it’s a draw.');
  if (canForceMate(chess)) return null;
  return { won: false, title: 'No longer a win', text: whyNot(chess) + betterMoves(chess) };
}

/** Why White can't force checkmate any more. */
function whyNot(chess: Chess): string {
  const [piece, another] = chess.board().flat().filter((p) => p !== null && p.color === 'w' && p.type !== 'k');
  if (!piece || another) return 'You can’t force checkmate any more.';
  const name = PIECES[piece.type];
  if (piece.type === 'n' || piece.type === 'b') return `A king and a ${name} can’t checkmate a king.`;
  if (chess.moves({ verbose: true }).some((m) => m.to === piece.square)) return `Black can take your ${name}, and a king can’t checkmate alone.`;
  return 'Black can now stop your pawn, so with the best defense it’s a draw.';
}

/** The moves that still won instead of the last one. Nothing if there were more than three. */
function betterMoves(chess: Chess): string {
  const played = chess.undo();
  if (!played) return '';
  const better = chess.moves().filter((san) => {
    chess.move(san);
    const won = canForceMate(chess) && !chess.isDraw(); // a repetition, or the 50th move
    chess.undo();
    return won;
  });
  chess.move(played);
  if (better.length === 0 || better.length > 3) return '';
  const last = better.pop();
  return better.length === 0 ? ` Only ${last} still won.` : ` ${better.join(', ')} and ${last} still won.`;
}

/** How many more moves you have before the 50-move rule makes it a draw, when it's your move. */
export const movesLeft = (fen: string): number => Math.ceil((100 - Number(fen.split(' ')[4])) / 2);
