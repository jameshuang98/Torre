import type { OpeningSource } from '../../features/library/model';
import pgn from './caro-kann.pgn?raw';

export default {
  slug: 'caro-kann',
  name: 'Caro-Kann Defense',
  eco: 'B12–B19',
  side: 'white',
  role: 'face',
  firstMove: 'e4',
  style: ['solid'],
  theory: 'medium',
  keyPlies: 4,
  summary:
    'Black answers 1. e4 with ...c6 to prepare ...d5 with a pawn ready to recapture. One of the most solid defenses: Black gets the light-squared bishop out before playing ...e6. Here you learn simple ways to meet it as White.',
  ideas: {
    white: [
      'Take space with 3. e5 (the Advance) and play on the kingside.',
      'Or keep it simple with 3. exd5 cxd5 4. Bd3 (the Exchange) and develop naturally.',
      'Target Black’s light-squared bishop: Bd3, Nh4 or g4 can trade or chase it.',
    ],
    black: [
      'Play ...d5 backed by the c6 pawn, so White can’t take over the center.',
      'Develop the c8 bishop to f5 or g4 before ...e6 locks it in.',
      'Aim for a healthy endgame: Black’s pawn structure is usually very sound.',
    ],
  },
  structure:
    'In the Advance, your pawn on e5 cramps Black’s kingside, and Black breaks with ...c5 and ...f6. In the Exchange, the pawns are symmetrical and the game is quiet: development and the c-file matter most.',
  pgn,
} satisfies OpeningSource;
