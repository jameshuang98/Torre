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

/**
 * The core beginner motifs. Each gets a floor in every band (see select.ts),
 * so a rarer one such as skewer or trappedPiece still shows up.
 */
export const CORE_MOTIFS: readonly string[] = [
  'mateIn1',
  'mateIn2',
  'fork',
  'pin',
  'skewer',
  'discoveredAttack',
  'hangingPiece',
  'trappedPiece',
  'capturingDefender',
  'deflection',
  'attraction',
  'promotion',
];

export function primaryMotif(themes: readonly string[]): string {
  return MOTIF_PRIORITY.find((m) => themes.includes(m)) ?? OTHER_MOTIF;
}
