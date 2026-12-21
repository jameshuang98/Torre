/**
 * The primary motif of a puzzle: the one tag used to keep a band varied.
 *
 * Lichess tags a puzzle with several themes (a phase, a length, an evaluation
 * and zero or more tactics). The primary motif is the first tag of
 * MOTIF_PRIORITY the puzzle carries, or OTHER_MOTIF when it carries none
 * (plain "advantage" or "crushing" puzzles). Mates come first, because mating
 * is the point of those puzzles whatever tactic gets there. Then the more
 * specific tactics come before the broad ones, so "pin fork" counts as a pin
 * and "fork hangingPiece" as a fork.
 */

export const MOTIF_PRIORITY: readonly string[] = [
  'mateIn1',
  'mateIn2',
  'mateIn3',
  'mateIn4',
  'mateIn5',
  'mate',
  'doubleCheck',
  'discoveredCheck',
  'discoveredAttack',
  'skewer',
  'xRayAttack',
  'pin',
  'fork',
  'trappedPiece',
  'capturingDefender',
  'interference',
  'clearance',
  'deflection',
  'attraction',
  'intermezzo',
  'zugzwang',
  'enPassant',
  'underPromotion',
  'promotion',
  'castling',
  'quietMove',
  'defensiveMove',
  'advancedPawn',
  'hangingPiece',
  'sacrifice',
  'attackingF2F7',
  'exposedKing',
  'kingsideAttack',
  'queensideAttack',
];

export const OTHER_MOTIF = 'other';

/** The mate motifs. Together they share one cap (see select.ts). */
export const MATE_MOTIFS: readonly string[] = ['mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'mateIn5', 'mate'];

/**
 * Material-winning tactics, which decide most games at 800-1200. They get the
 * higher floor in every band (see select.ts).
 */
export const MATERIAL_TACTICS: readonly string[] = [
  'hangingPiece',
  'pin',
  'skewer',
  'discoveredAttack',
  'trappedPiece',
  'fork',
];

/** The other core beginner motifs, with the lower floor. */
export const OTHER_CORE_MOTIFS: readonly string[] = [
  'mateIn1',
  'mateIn2',
  'capturingDefender',
  'deflection',
  'attraction',
  'promotion',
];

export function primaryMotif(themes: readonly string[]): string {
  return MOTIF_PRIORITY.find((m) => themes.includes(m)) ?? OTHER_MOTIF;
}

/** A cap of `percent` of `size` puzzles: rounded down, but at least 1. */
export function shareCap(size: number, percent: number): number {
  return Math.max(1, Math.floor((size * percent) / 100));
}

/**
 * The caps a band breaks, as messages: no primary motif above motifCapPercent
 * of the band, and all mate motifs together no higher than mateCapPercent.
 * `counts` holds the band's puzzles per primary motif.
 */
export function capProblems(
  counts: ReadonlyMap<string, number>,
  motifCapPercent: number,
  mateCapPercent: number,
): string[] {
  const size = [...counts.values()].reduce((sum, n) => sum + n, 0);
  const problems: string[] = [];
  const cap = shareCap(size, motifCapPercent);
  for (const [motif, n] of [...counts].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    if (n > cap) problems.push(`${n} puzzles have primary motif ${motif}, over the cap of ${cap}`);
  }
  const mates = MATE_MOTIFS.reduce((sum, m) => sum + (counts.get(m) ?? 0), 0);
  const mateCap = shareCap(size, mateCapPercent);
  if (mates > mateCap) problems.push(`${mates} mate puzzles, over the shared mate cap of ${mateCap}`);
  return problems;
}
