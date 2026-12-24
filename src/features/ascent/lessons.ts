import type { Color } from '../../chess/game';
import { parseLine, splitGames, type ParsedLine } from '../../chess/pgn';

/** One position of a lesson: its intro sets the scene, then you find `line`'s moves. */
export interface LessonStep {
  title: string;
  /** The side you play, which moves first. */
  you: Color;
  line: ParsedLine;
}

const FILES = import.meta.glob<string>('../../content/lessons/floor-*.pgn', { eager: true, query: '?raw', import: 'default' });

function parseLesson(path: string, text: string): LessonStep[] {
  return splitGames(text).map((game, i) => {
    const title = game.headers.Step ?? '';
    const line = parseLine(game, { label: `${path}, step ${i + 1}` });
    return { title, you: line.moves[0]?.color ?? 'w', line };
  });
}

const cache = new Map<number, readonly LessonStep[]>();

/** The lesson for a floor (1-based). Empty if the floor has none. */
export function lessonFor(floor: number): readonly LessonStep[] {
  const cached = cache.get(floor);
  if (cached) return cached;
  const path = `../../content/lessons/floor-${String(floor).padStart(2, '0')}.pgn`;
  const steps = FILES[path] === undefined ? [] : parseLesson(path, FILES[path]);
  cache.set(floor, steps);
  return steps;
}
