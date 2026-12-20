import { formatMoves, parseLine, PgnError, splitGames, type PgnGame, type ParsedLine } from '../../chess/pgn';

export type Side = 'white' | 'black';
/** "play": part of your repertoire. "face": an opening you meet and need an answer to. */
export type Role = 'play' | 'face';
export type FirstMove = 'e4' | 'd4' | 'other';
export type Style = 'aggressive' | 'solid' | 'positional' | 'tactical';
export type Theory = 'low' | 'medium' | 'high';
export type LineKind = 'main' | 'variation' | 'trap';

/**
 * One opening as written in src/content/openings/<slug>.ts (+ <slug>.pgn).
 *
 * `pgn` holds one or more games; each game is one line. Headers:
 *   [Line "Name shown in the app"]   falls back to ChapterName, then the part
 *                                     of Event after ":" (Lichess Study exports)
 *   [Kind "main" | "variation" | "trap"]   default: first line "main", others "variation"
 *   [TrapSetBy "white" | "black"]   required when Kind is "trap"
 *   [LineId "stable-id"]   optional; keeps URLs and progress stable if you rename a line
 * Comments may use Lichess arrows and highlights: [%cal Gc4f7] [%csl Rf7].
 */
export interface OpeningSource {
  slug: string;
  name: string;
  eco: string;
  /** The side you study it from; the board is oriented this way. */
  side: Side;
  role: Role;
  firstMove: FirstMove;
  style: Style[];
  theory: Theory;
  /** How many plies of the main line define the opening (shown on its card). */
  keyPlies: number;
  summary: string;
  ideas: { white: string[]; black: string[] };
  structure: string;
  pgn: string;
}

export interface LineInfo {
  id: string;
  name: string;
  kind: LineKind;
  trapSetBy?: Side;
}

export interface OpeningLine extends LineInfo {
  parsed: ParsedLine;
}

/** What the catalog needs: metadata and line names, without replaying every line. */
export interface OpeningSummary extends Omit<OpeningSource, 'pgn'> {
  lineInfo: LineInfo[];
  /** The defining moves, e.g. "1. e4 e5 2. Nf3 Nc6 3. Bc4". */
  keyMoves: string;
}

export interface Opening extends OpeningSummary {
  lines: OpeningLine[];
}

const KINDS: readonly LineKind[] = ['main', 'variation', 'trap'];

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function failer(slug: string) {
  return (message: string): never => {
    throw new PgnError(`[${slug}] ${message}`);
  };
}

/** Reads one game's headers into line info, with Lichess Study fallbacks. */
function readLineInfo(game: PgnGame, index: number, fail: (m: string) => never): LineInfo {
  const h = game.headers;
  const fromEvent = h.Event?.includes(':') ? h.Event.slice(h.Event.indexOf(':') + 1) : undefined;
  const name = (h.Line ?? h.ChapterName ?? fromEvent)?.trim();
  if (!name) return fail(`line ${index + 1} needs a [Line "..."] header`);

  const kind = (h.Kind ?? (index === 0 ? 'main' : 'variation')) as LineKind;
  if (!KINDS.includes(kind)) fail(`line "${name}" has unknown Kind "${kind}"`);

  const id = h.LineId?.trim() || slugify(name);
  const info: LineInfo = { id, name, kind };
  if (kind === 'trap') {
    if (h.TrapSetBy !== 'white' && h.TrapSetBy !== 'black') fail(`trap "${name}" needs [TrapSetBy "white" | "black"]`);
    info.trapSetBy = h.TrapSetBy as Side;
  }
  return info;
}

function readGames(source: OpeningSource) {
  const fail = failer(source.slug);
  const games = splitGames(source.pgn);
  if (games.length === 0) fail('has no lines');

  const ids = new Set<string>();
  const infos = games.map((game, index) => {
    const info = readLineInfo(game, index, fail);
    if (ids.has(info.id)) fail(`two lines have the id "${info.id}"`);
    ids.add(info.id);
    return info;
  });
  if (infos[0]!.kind !== 'main') fail('the first line must be the main line');
  return { games, infos, fail };
}

function parseOrFail(game: PgnGame, info: LineInfo, fail: (m: string) => never, maxPlies?: number): ParsedLine {
  try {
    return parseLine(game, { label: info.name, maxPlies });
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error));
  }
}

/** Cheap: checks headers and replays only the first `keyPlies` moves of the main line. */
export function summarizeOpening(source: OpeningSource): OpeningSummary {
  const { pgn: _pgn, ...meta } = source;
  const { games, infos, fail } = readGames(source);
  if (meta.keyPlies < 1) fail('keyPlies is out of range');
  const key = parseOrFail(games[0]!, infos[0]!, fail, meta.keyPlies);
  if (key.moves.length < meta.keyPlies) fail('keyPlies is out of range');
  return { ...meta, lineInfo: infos, keyMoves: formatMoves(key.moves) };
}

/** Full parse: replays and validates every line. Throws with the opening and line named. */
export function buildOpening(source: OpeningSource): Opening {
  const { pgn: _pgn, ...meta } = source;
  const { games, infos, fail } = readGames(source);
  const lines = games.map((game, i): OpeningLine => {
    const info = infos[i]!;
    const parsed = parseOrFail(game, info, fail);
    if (parsed.moves.length === 0) fail(`line "${info.name}" has no moves`);
    return { ...info, parsed };
  });
  const mainMoves = lines[0]!.parsed.moves;
  if (meta.keyPlies < 1 || meta.keyPlies > mainMoves.length) fail('keyPlies is out of range');
  return { ...meta, lineInfo: infos, keyMoves: formatMoves(mainMoves.slice(0, meta.keyPlies)), lines };
}

export const STYLE_LABEL: Record<Style, string> = {
  aggressive: 'Aggressive',
  solid: 'Solid',
  positional: 'Positional',
  tactical: 'Tactical',
};

export const THEORY_LABEL: Record<Theory, string> = {
  low: 'Low theory',
  medium: 'Some theory',
  high: 'Heavy theory',
};

export const ROLE_LABEL: Record<Role, string> = {
  play: 'Play it',
  face: 'Face it',
};

export const KIND_LABEL: Record<LineKind, string> = {
  main: 'Main line',
  variation: 'Variation',
  trap: 'Trap',
};

/** "Trap: Elephant Trap" → "Elephant Trap": tabs and lists already show the kind. */
export function displayLineName(name: string): string {
  const stripped = name.replace(/^(main line|trap|variation):\s*/i, '');
  return stripped.charAt(0).toUpperCase() + stripped.slice(1);
}

/**
 * Can you practice this line from your side? Not a trap the opponent sets:
 * practicing it would drill you to play the losing moves.
 */
export function isPracticable(line: LineInfo, side: Side): boolean {
  return !(line.kind === 'trap' && line.trapSetBy !== side);
}
