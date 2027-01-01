import { Chess } from 'chess.js';
import { formatMoves, moveLabel, type LineMove } from '../chess/pgn';
import { tryMove } from '../chess/game';
import { FLOORS } from '../ascent/floors';
import type { Engine, Score } from '../engine/uci';
import { lessonFor } from '../features/ascent/lessons';
import { buildOpening, displayLineName } from '../openings/model';
import { SOURCES } from '../openings/registry';

/*
 * Checks the moves Torre teaches with Stockfish, for scripts/check-content.ts
 * (npm run content:check). The app never loads this file.
 */

/** A move Torre teaches, and everywhere it does: lines often share their first moves. */
export interface TaughtMove {
  move: LineMove;
  places: string[];
}

export interface Verdict extends TaughtMove {
  /** The best move and what follows, e.g. "7. Qe2 Nxe2 8. Bxe2". */
  best: string;
  bestScore: Score;
  playedScore: Score;
  /** What follows the taught move. */
  playedLine: string;
  /** How much worse the move is than the best one, in pawns. Infinite if it misses or allows a mate. */
  loss: number;
}

/** Does its line say this move is a mistake (?, ?? or ?!)? */
const isMarked = (move: LineMove) => move.glyph?.startsWith('?') ?? false;

/** A move is reported when it is more than this many pawns worse than the best one. */
const TOO_MUCH = 1;

/**
 * Every move gets a quick look, and one that seems this many pawns worse gets
 * a deep one, which decides. A deep look at every move takes over 5 minutes.
 */
const SUSPICIOUS = 0.5;

export interface Depths {
  quick: number;
  deep: number;
}

/** Every move of the Library's lines, for both sides, and the moves the tower's lessons ask you to find. */
export function taughtMoves(): { moves: TaughtMove[]; lines: number; steps: number } {
  const byMove = new Map<string, TaughtMove>();
  const add = (place: string, move: LineMove) => {
    const key = `${move.fenBefore} ${move.san} ${isMarked(move)}`;
    const known = byMove.get(key);
    if (known) known.places.push(place);
    else byMove.set(key, { move, places: [place] });
  };

  const lines = SOURCES.flatMap(({ source }) => {
    const opening = buildOpening(source);
    return opening.lines.map((line) => ({ place: `${opening.name}: ${displayLineName(line.name)}`, moves: line.parsed.moves }));
  });
  for (const { place, moves } of lines) for (const move of moves) add(place, move);

  const steps = FLOORS.flatMap(({ number: floor }) => lessonFor(floor).map((step) => ({ floor, step })));
  for (const { floor, step } of steps) {
    for (const move of step.line.moves) if (move.color === step.you) add(`Floor ${floor} lesson: ${step.title}`, move);
  }
  return { moves: [...byMove.values()], lines: lines.length, steps: steps.length };
}

/** Any mate is worth more than any material. */
function centipawns(score: Score): number {
  return score.kind === 'cp' ? score.cp : score.moves > 0 ? Infinity : -Infinity;
}

function lossInPawns(best: Score, played: Score): number {
  const [from, to] = [centipawns(best), centipawns(played)];
  return from === to ? 0 : Math.max(0, from - to) / 100;
}

/** The first moves of an engine line, as you'd read them in a book. */
function inWords(fen: string, uciMoves: readonly string[], most = 5): string {
  const chess = new Chess(fen);
  const moves = uciMoves.slice(0, most).flatMap((uci) => {
    const moveNumber = chess.moveNumber();
    const played = tryMove(chess, uci);
    return played ? [{ moveNumber, color: played.color, san: played.san }] : [];
  });
  return formatMoves(moves);
}

async function judge(taught: TaughtMove, engine: Engine, depth: number): Promise<Verdict> {
  const { fenBefore: fen, from, to, promotion = '' } = taught.move;
  const uci = `${from}${to}${promotion}`;
  engine.newGame(); // the same answer whichever moves this engine judged before
  const best = await engine.search({ fen, depth });
  const played = best?.moves[0] === uci ? best : await engine.search({ fen, depth, only: [uci] });
  if (!best || !played) throw new Error(`No score for ${moveLabel(taught.move)} in ${taught.places[0]}`);
  return {
    ...taught,
    best: inWords(fen, best.moves),
    bestScore: best.score,
    playedScore: played.score,
    playedLine: inWords(fen, played.moves),
    loss: lossInPawns(best.score, played.score),
  };
}

/** Judges every move, sharing the work between the engines. */
export async function judgeAll(
  moves: readonly TaughtMove[],
  engines: readonly Engine[],
  { quick, deep }: Depths,
  onProgress: (done: number, total: number) => void = () => {},
): Promise<Verdict[]> {
  const verdicts: Verdict[] = [];
  const todo = moves.entries();
  let done = 0;
  await Promise.all(
    engines.map(async (engine) => {
      for (const [i, taught] of todo) {
        const first = await judge(taught, engine, quick);
        verdicts[i] = first.loss < SUSPICIOUS ? first : await judge(taught, engine, deep);
        onProgress(++done, moves.length);
      }
    }),
  );
  return verdicts;
}

function scoreInWords(score: Score): string {
  if (score.kind === 'mate') return score.moves > 0 ? `mates in ${score.moves}` : `gets mated in ${-score.moves}`;
  return `${score.cp > 0 ? '+' : ''}${(score.cp / 100).toFixed(2)}`;
}

function describe({ move, places, best, bestScore, playedLine, playedScore, loss }: Verdict): string {
  const side = move.color === 'w' ? 'White' : 'Black';
  return [
    `${moveLabel(move)} (${side})${Number.isFinite(loss) ? `, ${loss.toFixed(2)} pawns worse` : ''}`,
    ...places.map((place) => `  in    ${place}`),
    `  taught ${scoreInWords(playedScore).padEnd(16)} ${playedLine}`,
    `  best   ${scoreInWords(bestScore).padEnd(16)} ${best}`,
  ].join('\n');
}

/** What to tell the user: the moves that are too much worse than the best one, worst first. */
export function report(verdicts: readonly Verdict[]): string {
  const bad = verdicts.filter((v) => v.loss > TOO_MUCH && !isMarked(v.move)).sort((a, b) => b.loss - a.loss);
  const marked = verdicts.filter((v) => isMarked(v.move));
  const sections = [
    bad.length === 0
      ? `No unmarked move is more than ${TOO_MUCH} pawn worse than the best one.`
      : [`${bad.length} unmarked ${bad.length === 1 ? 'move is' : 'moves are'} more than ${TOO_MUCH} pawn worse than the best one:`, ...bad.map(describe)].join('\n\n'),
  ];
  if (marked.length > 0) sections.push(['Already marked as mistakes, so not counted:', ...marked.map(describe)].join('\n\n'));
  sections.push('Scores are in pawns, for the side that plays the move.');
  return sections.join('\n\n');
}

/** The whole check: what the script calls. */
export async function checkContent(engines: readonly Engine[], depths: Depths, onProgress: (done: number, total: number) => void): Promise<string> {
  const { moves, lines, steps } = taughtMoves();
  const verdicts = await judgeAll(moves, engines, depths, onProgress);
  return `Checked ${moves.length} moves, from ${lines} Library lines and ${steps} lesson steps.\n\n${report(verdicts)}`;
}
