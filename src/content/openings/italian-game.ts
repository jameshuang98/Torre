import type { OpeningSource } from '../../features/library/model';
import pgn from './italian-game.pgn?raw';

export default {
  slug: 'italian-game',
  name: 'Italian Game',
  eco: 'C50–C59',
  side: 'white',
  role: 'play',
  firstMove: 'e4',
  style: ['tactical', 'positional'],
  theory: 'medium',
  keyPlies: 5,
  summary:
    'White develops the bishop to c4, aiming at f7, the weakest square in Black’s camp. It teaches every opening principle: control the center, develop quickly, castle early. You can play it slow and strategic (with d3) or sharp and tactical (against the Two Knights).',
  ideas: {
    white: [
      'Point the c4 bishop at f7, the square only Black’s king defends.',
      'Build the center slowly with c3 and d3, and push d4 only when it is well prepared.',
      'Castle early, then bring the b1 knight to the kingside: Nbd2, Nf1, Ng3.',
      'Play a4 or Bb3 in time, so ...b5 and ...Na5 can’t chase or trade your bishop for free.',
    ],
    black: [
      'Mirror White: develop the knights and bishop, castle, and aim at f2.',
      'Prepare ...d5 to open the center when it is safe.',
      'Against an early Ng5, don’t panic: ...d5 followed by ...Na5 is the main defense.',
    ],
  },
  structure:
    'Usually a slow center, with pawns on e4 and d3 against e5 and d6. The game is decided by piece play and a later kingside attack. If White gets a big center with d4, Black must strike back quickly.',
  pgn,
} satisfies OpeningSource;
