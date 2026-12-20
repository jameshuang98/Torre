import type { OpeningSource } from '../../features/library/model';
import pgn from './sicilian-alapin.pgn?raw';

export default {
  slug: 'sicilian-alapin',
  name: 'Sicilian Defense: Alapin',
  eco: 'B22',
  side: 'white',
  role: 'face',
  firstMove: 'e4',
  style: ['positional'],
  theory: 'low',
  keyPlies: 3,
  summary:
    'Black’s most popular answer to 1. e4: ...c5 fights for d4 from the side and leads to sharp, unbalanced games. As White you don’t need the huge Open Sicilian. 2. c3 prepares d4 and gets you a solid center with far less theory.',
  ideas: {
    white: [
      'Play c3, then d4, to build a full pawn center.',
      'Against 2...d5, develop around Black’s early queen. Once the c3 pawn has recaptured on d4, Nc3 hits the queen with tempo.',
      'Against 2...Nf6, push e5 and chase the knight: Black loses time while you take space.',
    ],
    black: [
      'Trade the c-pawn for White’s d-pawn, then use the half-open c-file.',
      'Get active quickly. Sicilian players want sharp, unbalanced games.',
    ],
  },
  structure:
    'After the c- and d-pawns are traded, White often has an isolated pawn on d4: a weakness in the endgame, but a source of space and attacking chances in the middlegame.',
  pgn,
} satisfies OpeningSource;
