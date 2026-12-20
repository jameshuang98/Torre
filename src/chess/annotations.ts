/**
 * Lichess-style comment commands, as exported by Lichess Studies:
 *   [%cal Ge2e4,Rd8h4]  arrows (color letter + from + to)
 *   [%csl Gd5,Rf7]      highlighted squares (color letter + square)
 * Other commands such as [%clk 0:05:00] or [%eval 0.3] are removed from the text.
 */

export type MarkColor = 'G' | 'R' | 'Y' | 'B';

export interface ArrowMark {
  from: string;
  to: string;
  color: MarkColor;
}

export interface SquareHighlight {
  square: string;
  color: MarkColor;
}

export interface Annotation {
  text: string;
  arrows: ArrowMark[];
  highlights: SquareHighlight[];
  /** [%cal]/[%csl] items that couldn't be read (e.g. "Ge2-e4"). Content tests require this to be empty. */
  invalid: string[];
}

/** Display colors per Lichess color letter: arrows are solid, rings are translucent. */
export const MARK_COLORS: Record<MarkColor, { arrow: string; ring: string }> = {
  G: { arrow: '#3f9b47', ring: 'rgba(63, 155, 71, 0.85)' },
  R: { arrow: '#c8463f', ring: 'rgba(200, 70, 63, 0.85)' },
  Y: { arrow: '#e3a72f', ring: 'rgba(227, 167, 47, 0.9)' },
  B: { arrow: '#4a7fd1', ring: 'rgba(74, 127, 209, 0.85)' },
};

const COMMAND = /\[%(\w+)\s+([^\]]*)\]/g;
const ARROW = /^([GRYB])([a-h][1-8])([a-h][1-8])$/;
const SQUARE = /^([GRYB])([a-h][1-8])$/;

export function parseAnnotation(comment: string): Annotation {
  const arrows: ArrowMark[] = [];
  const highlights: SquareHighlight[] = [];
  const invalid: string[] = [];

  const text = comment
    .replace(COMMAND, (_match, name: string, body: string) => {
      const items = body.split(',').map((s) => s.trim()).filter(Boolean);
      if (name === 'cal') {
        for (const item of items) {
          const m = ARROW.exec(item);
          if (m) arrows.push({ color: m[1] as MarkColor, from: m[2]!, to: m[3]! });
          else invalid.push(`%cal ${item}`);
        }
      } else if (name === 'csl') {
        for (const item of items) {
          const m = SQUARE.exec(item);
          if (m) highlights.push({ color: m[1] as MarkColor, square: m[2]! });
          else invalid.push(`%csl ${item}`);
        }
      }
      return ' ';
    })
    .replace(/\s+/g, ' ')
    .trim();

  return { text, arrows, highlights, invalid };
}

/** Joins two annotations, e.g. when a move has two comments in a row. */
export function mergeAnnotations(a: Annotation | undefined, b: Annotation): Annotation {
  if (!a) return b;
  return {
    text: [a.text, b.text].filter(Boolean).join(' '),
    arrows: [...a.arrows, ...b.arrows],
    highlights: [...a.highlights, ...b.highlights],
    invalid: [...a.invalid, ...b.invalid],
  };
}

export function isEmptyAnnotation(a: Annotation | undefined): boolean {
  return !a || (a.text === '' && a.arrows.length === 0 && a.highlights.length === 0 && a.invalid.length === 0);
}
