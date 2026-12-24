import type { LineMove, ParsedLine } from '../chess/pgn';
import { isPracticable, type Opening } from '../openings/model';
import { getOpening } from '../openings/registry';

/** A right move in a position. */
export interface Answer {
  /** With the first note any line gives it. */
  move: LineMove;
  /** The lines that play it. `opening` is the opening's name. */
  lines: { slug: string; opening: string; id: string; name: string }[];
}

/** A position where it's your move, however many of your lines pass through it. */
export interface Position {
  /** The first four FEN fields. The move counters would tell two ways into the same position apart. */
  key: string;
  fen: string;
  /** The moves that led here in the first line that reaches it. The last one is the opponent's. */
  path: readonly LineMove[];
  answers: readonly [Answer, ...Answer[]];
}

const keyOf = (fen: string) => fen.split(' ').slice(0, 4).join(' ');

/** Joins positions that are the same, in the order they first appear. */
function merge(positions: Iterable<Position>): readonly Position[] {
  const byKey = new Map<string, Position>();
  for (const position of positions) {
    const known = byKey.get(position.key);
    byKey.set(position.key, known ? { ...known, answers: mergeAnswers(known.answers, position.answers) } : position);
  }
  return [...byKey.values()];
}

function mergeAnswers(known: Position['answers'], more: Position['answers']): Position['answers'] {
  const answers: [Answer, ...Answer[]] = [...known];
  for (const { move, lines } of more) {
    const at = answers.findIndex((a) => a.move.san === move.san);
    const same = answers[at];
    if (same) {
      const note = same.move.note ?? move.note;
      answers[at] = { move: note ? { ...same.move, note } : same.move, lines: [...same.lines, ...lines] };
    } else {
      answers.push({ move: { ...move, moveNumber: known[0].move.moveNumber }, lines });
    }
  }
  return answers;
}

/** Every position to drill in an opening, in line order. */
export function positionsIn({ slug, name: opening, side, lines }: Opening): readonly Position[] {
  const you = side === 'white' ? 'w' : 'b';
  return merge(
    lines
      .filter((line) => isPracticable(line, side))
      .flatMap(({ id, name, parsed: { moves } }) =>
        moves.flatMap((move, i): Position[] =>
          move.color === you
            ? [
                {
                  key: keyOf(move.fenBefore),
                  fen: move.fenBefore,
                  path: moves.slice(0, i),
                  answers: [{ move, lines: [{ slug, opening, id, name }] }],
                },
              ]
            : [],
        ),
      ),
  );
}

const bySlug = new Map<string, readonly Position[]>();

/** An opening's positions, or none if it's unknown or its PGN is broken: the System reads this outside any error boundary. */
export function openingPositions(slug: string): readonly Position[] {
  let positions = bySlug.get(slug);
  if (!positions) {
    positions = [];
    try {
      const opening = getOpening(slug);
      if (opening) positions = positionsIn(opening);
    } catch (error) {
      console.error(`No drills for opening "${slug}":`, error);
    }
    bySlug.set(slug, positions);
  }
  return positions;
}

/** Every position to drill in these openings, in the order given. */
export function repertoirePositions(slugs: readonly string[]): readonly Position[] {
  return merge(slugs.flatMap(openingPositions));
}

/** The position as a line to practice: the opponent's last move, if there is one, then yours. */
export function reviewLine({ fen, path, answers }: Position): { line: ParsedLine; alternatives: LineMove[] } {
  const asked = path.at(-1);
  const [move, ...alternatives] = answers.map((a): LineMove => ({ ...a.move, ply: asked ? 2 : 1 }));
  return {
    line: {
      headers: {},
      startFen: asked ? asked.fenBefore : fen,
      moves: asked ? [{ ...asked, ply: 1 }, move!] : [move!],
      skippedVariations: 0,
    },
    alternatives,
  };
}
