import { Chess } from 'chess.js';
import { DEFAULT_POSITION, tryMove, type Color } from './game';
import { isEmptyAnnotation, mergeAnnotations, parseAnnotation, type Annotation } from './annotations';

/**
 * A small PGN reader for study content: headers, the main line, comments,
 * move glyphs (! ? !! ?? !? ?!) and NAGs ($1–$6). Variations in parentheses
 * are skipped (and counted): in Torre each variation is written as its own
 * game instead, which keeps every line a simple list of moves.
 *
 * It is strict on purpose. Anything it can't read raises a PgnError naming
 * the problem, instead of being guessed at or silently dropped.
 */

export interface PgnGame {
  headers: Record<string, string>;
  movetext: string;
}

export interface LineMove {
  /** 1-based index of the move in the line. */
  ply: number;
  moveNumber: number;
  color: Color;
  san: string;
  /** Move quality glyph from the PGN, e.g. "?" or "!". */
  glyph?: string;
  from: string;
  to: string;
  promotion?: string;
  fenBefore: string;
  fenAfter: string;
  note?: Annotation;
}

export interface ParsedLine {
  headers: Record<string, string>;
  startFen: string;
  /** A comment placed before the first move. */
  intro?: Annotation;
  moves: LineMove[];
  /** How many (parenthesized) variations were skipped. */
  skippedVariations: number;
}

export class PgnError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PgnError';
  }
}

const HEADER = /^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]\s*$/;

/** Splits a PGN file that may hold several games. */
export function splitGames(text: string): PgnGame[] {
  const games: PgnGame[] = [];
  let headers: Record<string, string> = {};
  let movetext: string[] = [];
  let hasContent = false;

  const flush = () => {
    if (hasContent) games.push({ headers, movetext: movetext.join('\n').trim() });
    headers = {};
    movetext = [];
    hasContent = false;
  };

  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const header = HEADER.exec(line);
    if (header) {
      if (movetext.some((l) => l.trim() !== '')) flush();
      headers[header[1]!] = header[2]!.replace(/\\(["\\])/g, '$1');
      hasContent = true;
    } else {
      movetext.push(line);
      if (line.trim() !== '') hasContent = true;
    }
  }
  flush();
  return games;
}

type Token =
  | { type: 'move'; san: string; glyph?: string }
  | { type: 'comment'; text: string }
  | { type: 'glyph'; glyph: string }
  | { type: 'variation' };

const NAG_GLYPHS: Record<string, string> = { '1': '!', '2': '?', '3': '!!', '4': '??', '5': '!?', '6': '?!' };
const RESULT = /^(1-0|0-1|1\/2-1\/2|\*)$/;
/** "12." or "12..." (also the single-character ellipsis some editors produce). */
const MOVE_NUMBER = /^\d+(?:\.+|…)/;
const GLYPH_SUFFIX = /([!?]{1,2})$/;
const GLYPH_ONLY = /^[!?]{1,2}$/;
const WORD_END = /[\s{}();$]/;

function tokenize(movetext: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const n = movetext.length;

  while (i < n) {
    const ch = movetext[i]!;
    if (/\s/.test(ch)) {
      i++;
    } else if (ch === '{') {
      const end = movetext.indexOf('}', i + 1);
      if (end === -1) throw new PgnError('Unclosed { comment');
      tokens.push({ type: 'comment', text: movetext.slice(i + 1, end) });
      i = end + 1;
    } else if (ch === '}') {
      throw new PgnError(`Unmatched } near "${context(movetext, i)}"`);
    } else if (ch === ';') {
      const end = movetext.indexOf('\n', i);
      tokens.push({ type: 'comment', text: movetext.slice(i + 1, end === -1 ? n : end) });
      i = end === -1 ? n : end + 1;
    } else if (ch === '(') {
      i = skipVariation(movetext, i);
      tokens.push({ type: 'variation' });
    } else if (ch === ')') {
      throw new PgnError(`Unmatched ) near "${context(movetext, i)}"`);
    } else if (ch === '$') {
      const m = /^\$(\d+)/.exec(movetext.slice(i));
      if (!m) throw new PgnError(`Bad NAG near "${context(movetext, i)}"`);
      const glyph = NAG_GLYPHS[m[1]!];
      if (glyph) tokens.push({ type: 'glyph', glyph });
      i += m[0].length;
    } else {
      let j = i;
      while (j < n && !WORD_END.test(movetext[j]!)) j++;
      const raw = movetext.slice(i, j);
      i = j;
      if (RESULT.test(raw)) {
        if (movetext.slice(i).trim() !== '') {
          throw new PgnError(`Result "${raw}" in the middle of the moves, before "${context(movetext, i)}"`);
        }
        break;
      }
      const word = raw.replace(MOVE_NUMBER, '');
      if (word === '') continue; // a bare move number
      if (GLYPH_ONLY.test(word)) {
        tokens.push({ type: 'glyph', glyph: word }); // a glyph written apart from its move: "e4 !"
        continue;
      }
      if (word === '--' || word === 'Z0') throw new PgnError('Null moves ("--") are not supported');
      const glyph = GLYPH_SUFFIX.exec(word)?.[1];
      const san = glyph ? word.slice(0, -glyph.length) : word;
      tokens.push(glyph ? { type: 'move', san, glyph } : { type: 'move', san });
    }
  }
  return tokens;
}

function context(text: string, at: number): string {
  return text.slice(Math.max(0, at - 12), at + 12).replace(/\s+/g, ' ').trim();
}

/** Returns the index just past the variation that starts at `start` (which must be "("). */
function skipVariation(text: string, start: number): number {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{') {
      const end = text.indexOf('}', i + 1);
      if (end === -1) throw new PgnError('Unclosed { comment inside a variation');
      i = end;
    } else if (ch === ';') {
      const end = text.indexOf('\n', i);
      if (end === -1) break;
      i = end;
    } else if (ch === '(') {
      depth++;
    } else if (ch === ')') {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  throw new PgnError('Unclosed ( variation');
}

export interface ParseOptions {
  /** Used in error messages. */
  label?: string;
  /** Stop after this many moves (e.g. to show just an opening's first moves). */
  maxPlies?: number;
}

/** Plays through one game's main line, validating every move. Throws PgnError on anything it can't read. */
export function parseLine(game: PgnGame, options: ParseOptions = {}): ParsedLine {
  const label = options.label ?? game.headers.Line ?? game.headers.Event ?? 'untitled line';
  const maxPlies = options.maxPlies ?? Infinity;
  const startFen = game.headers.FEN ?? DEFAULT_POSITION;
  let chess: Chess;
  try {
    chess = new Chess(startFen);
  } catch {
    throw new PgnError(`Invalid FEN header in "${label}": ${startFen}`);
  }

  const moves: LineMove[] = [];
  let intro: Annotation | undefined;
  let skippedVariations = 0;

  for (const token of tokenize(game.movetext)) {
    const last = moves[moves.length - 1];
    if (token.type === 'variation') {
      skippedVariations++;
    } else if (token.type === 'comment') {
      const note = parseAnnotation(token.text);
      if (isEmptyAnnotation(note)) continue;
      if (last) last.note = mergeAnnotations(last.note, note);
      else intro = mergeAnnotations(intro, note);
    } else if (token.type === 'glyph') {
      if (!last) throw new PgnError(`Glyph "${token.glyph}" before the first move in "${label}"`);
      if (!last.glyph) last.glyph = token.glyph;
    } else {
      if (moves.length >= maxPlies) break;
      const fenBefore = chess.fen();
      const moveNumber = Number(fenBefore.split(' ')[5]);
      const played = tryMove(chess, token.san);
      if (!played) {
        throw new PgnError(`Illegal move "${token.san}" at move ${moveNumber} in "${label}"`);
      }
      const move: LineMove = {
        ply: moves.length + 1,
        moveNumber,
        color: played.color,
        san: played.san,
        from: played.from,
        to: played.to,
        fenBefore,
        fenAfter: played.after,
      };
      if (played.promotion) move.promotion = played.promotion;
      if (token.glyph) move.glyph = token.glyph;
      moves.push(move);
    }
  }

  const line: ParsedLine = { headers: game.headers, startFen, moves, skippedVariations };
  if (intro) line.intro = intro;
  return line;
}

/** "2... d5", with its glyph. */
export function moveLabel(move: LineMove): string {
  return `${move.moveNumber}${move.color === 'w' ? '.' : '...'} ${move.san}${move.glyph ?? ''}`;
}

/** "1. e4 e5 2. Nf3", optionally with glyphs. Handles lines that start with Black to move. */
export function formatMoves(moves: readonly Pick<LineMove, 'moveNumber' | 'color' | 'san' | 'glyph'>[], { glyphs = false } = {}): string {
  return moves
    .map((m, i) => {
      const san = glyphs && m.glyph ? m.san + m.glyph : m.san;
      if (m.color === 'w') return `${m.moveNumber}. ${san}`;
      return i === 0 ? `${m.moveNumber}... ${san}` : san;
    })
    .join(' ');
}
