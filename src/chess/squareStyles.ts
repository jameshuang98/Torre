import type { CSSProperties } from 'react';

/**
 * A visual mark on one square. Marks stack: a square can show a last-move tint,
 * a legal-move dot and an annotation ring at the same time.
 *
 * Layers are CSS background images drawn over the square's own color, so the
 * board's light/dark squares always show through.
 */
export interface SquareMark {
  square: string;
  /** A CSS image (gradient). Later marks draw on top of earlier ones. */
  layer?: string;
  /** A ring color, drawn as an inset outline. */
  ring?: string;
}

const tint = (color: string) => `linear-gradient(${color}, ${color})`;

export const MARK = {
  lastMove: tint('rgba(212, 162, 76, 0.42)'),
  selected: tint('rgba(212, 162, 76, 0.62)'),
  wrong: tint('rgba(214, 69, 65, 0.55)'),
  legalDot: 'radial-gradient(circle, rgba(18, 19, 22, 0.32) 18%, transparent 19%)',
  legalCapture: 'radial-gradient(circle, transparent 60%, rgba(18, 19, 22, 0.32) 61%)',
  check: 'radial-gradient(circle, rgba(235, 64, 52, 0.95) 0%, rgba(235, 64, 52, 0.5) 38%, transparent 72%)',
} as const;

export function buildSquareStyles(marks: readonly SquareMark[]): Record<string, CSSProperties> {
  const bySquare = new Map<string, { layers: string[]; rings: string[] }>();
  for (const mark of marks) {
    let entry = bySquare.get(mark.square);
    if (!entry) {
      entry = { layers: [], rings: [] };
      bySquare.set(mark.square, entry);
    }
    // CSS paints the first background image on top, so newer marks go first.
    if (mark.layer) entry.layers.unshift(mark.layer);
    if (mark.ring) entry.rings.push(`inset 0 0 0 4px ${mark.ring}`);
  }

  const styles: Record<string, CSSProperties> = {};
  for (const [square, { layers, rings }] of bySquare) {
    const style: CSSProperties = {};
    if (layers.length) style.backgroundImage = layers.join(', ');
    if (rings.length) style.boxShadow = rings.join(', ');
    styles[square] = style;
  }
  return styles;
}
