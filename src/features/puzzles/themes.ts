/** Friendly names for Lichess puzzle theme tags. */
const NAMES: Record<string, string> = {
  advancedPawn: 'Advanced pawn',
  advantage: 'Advantage',
  anastasiaMate: 'Anastasia’s mate',
  arabianMate: 'Arabian mate',
  attackingF2F7: 'Attacking f2 or f7',
  attraction: 'Attraction',
  backRankMate: 'Back-rank mate',
  balestraMate: 'Balestra mate',
  bishopEndgame: 'Bishop endgame',
  blindSwineMate: 'Blind swine mate',
  bodenMate: 'Boden’s mate',
  capturingDefender: 'Capture the defender',
  castling: 'Castling',
  clearance: 'Clearance',
  cornerMate: 'Corner mate',
  crushing: 'Crushing',
  defensiveMove: 'Defensive move',
  deflection: 'Deflection',
  discoveredAttack: 'Discovered attack',
  discoveredCheck: 'Discovered check',
  doubleBishopMate: 'Double bishop mate',
  doubleCheck: 'Double check',
  dovetailMate: 'Dovetail mate',
  endgame: 'Endgame',
  enPassant: 'En passant',
  equality: 'Equality',
  exposedKing: 'Exposed king',
  fork: 'Fork',
  hangingPiece: 'Hanging piece',
  hookMate: 'Hook mate',
  interference: 'Interference',
  intermezzo: 'Intermezzo',
  killBoxMate: 'Kill box mate',
  kingsideAttack: 'Kingside attack',
  knightEndgame: 'Knight endgame',
  long: 'Long puzzle',
  master: 'Master game',
  masterVsMaster: 'Master vs master',
  mate: 'Checkmate',
  mateIn1: 'Mate in 1',
  mateIn2: 'Mate in 2',
  mateIn3: 'Mate in 3',
  mateIn4: 'Mate in 4',
  mateIn5: 'Mate in 5 or more',
  middlegame: 'Middlegame',
  morphysMate: 'Morphy’s mate',
  oneMove: 'One move',
  opening: 'Opening',
  operaMate: 'Opera mate',
  pawnEndgame: 'Pawn endgame',
  pillsburysMate: 'Pillsbury’s mate',
  pin: 'Pin',
  promotion: 'Promotion',
  queenEndgame: 'Queen endgame',
  queenRookEndgame: 'Queen and rook endgame',
  queensideAttack: 'Queenside attack',
  quietMove: 'Quiet move',
  rookEndgame: 'Rook endgame',
  sacrifice: 'Sacrifice',
  short: 'Short puzzle',
  skewer: 'Skewer',
  smotheredMate: 'Smothered mate',
  superGM: 'Super GM game',
  swallowstailMate: 'Swallow’s tail mate',
  trappedPiece: 'Trapped piece',
  triangleMate: 'Triangle mate',
  underPromotion: 'Underpromotion',
  veryLong: 'Very long puzzle',
  vukovicMate: 'Vuković mate',
  xRayAttack: 'X-ray attack',
  zugzwang: 'Zugzwang',
};

/** "fork" → "Fork". Unknown tags are split at capitals: "someNewTheme" → "Some new theme". */
export function themeName(tag: string): string {
  const known = NAMES[tag];
  if (known) return known;
  const words = tag.replace(/([a-z])([A-Z0-9])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The themes offered in the filter, grouped. Only those with puzzles in the data are shown. */
export const THEME_GROUPS: readonly { label: string; themes: readonly string[] }[] = [
  {
    label: 'Tactics',
    themes: [
      'fork',
      'pin',
      'skewer',
      'hangingPiece',
      'discoveredAttack',
      'trappedPiece',
      'deflection',
      'attraction',
      'capturingDefender',
      'sacrifice',
      'doubleCheck',
      'clearance',
      'interference',
      'intermezzo',
      'xRayAttack',
      'quietMove',
      'defensiveMove',
      'zugzwang',
      'promotion',
      'advancedPawn',
      'exposedKing',
      'kingsideAttack',
      'attackingF2F7',
    ],
  },
  {
    label: 'Checkmates',
    themes: [
      'mate',
      'mateIn1',
      'mateIn2',
      'mateIn3',
      'backRankMate',
      'smotheredMate',
      'anastasiaMate',
      'arabianMate',
      'hookMate',
      'bodenMate',
      'doubleBishopMate',
      'dovetailMate',
    ],
  },
  {
    label: 'Game phase',
    themes: ['opening', 'middlegame', 'endgame', 'rookEndgame', 'pawnEndgame', 'bishopEndgame', 'knightEndgame', 'queenEndgame'],
  },
  { label: 'Length', themes: ['oneMove', 'short', 'long', 'veryLong'] },
];

export interface ThemeOption {
  tag: string;
  name: string;
  count: number;
}

/** The filter's groups, keeping only themes the manifest has puzzles for. */
export function themeOptions(counts: Readonly<Record<string, number>>): { label: string; options: ThemeOption[] }[] {
  return THEME_GROUPS.map((group) => ({
    label: group.label,
    options: group.themes
      .filter((tag) => (counts[tag] ?? 0) > 0)
      .map((tag) => ({ tag, name: themeName(tag), count: counts[tag] ?? 0 })),
  })).filter((group) => group.options.length > 0);
}
