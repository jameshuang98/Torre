import type { OpeningSource } from '../../features/library/model';
import pgn from './london-system.pgn?raw';

export default {
  slug: 'london-system',
  name: 'London System',
  eco: 'D02, A46, A48',
  side: 'white',
  role: 'play',
  firstMove: 'd4',
  style: ['solid', 'positional'],
  theory: 'low',
  keyPlies: 3,
  summary:
    'A system rather than a memorized line: White plays the same setup (d4, Bf4, e3, c3, Nf3, Nbd2, Bd3) against almost anything. Little theory, a solid structure and a simple kingside attacking plan.',
  ideas: {
    white: [
      'Develop the dark-squared bishop to f4 before playing e3, so it isn’t locked in.',
      'Build the pyramid: pawns on c3, d4 and e3. It is very hard to break.',
      'Put the other bishop on d3, aimed at Black’s king, then consider Ne5 and a kingside attack.',
      'Keep a retreat for the f4 bishop (g3 or h2) so ...Nh5 or ...Bd6 can’t trade it on Black’s terms.',
    ],
    black: [
      'Hit b2 with ...c5 and ...Qb6, now that the c1 bishop has left the queenside.',
      'Challenge the f4 bishop with ...Bd6 or ...Nh5.',
      'Open the position with ...c5 or ...e5 before White’s attack gets going.',
    ],
  },
  structure:
    'The c3–d4–e3 triangle. Black’s main targets are the b2 pawn, once the bishop has left c1, and the bishop on f4 itself.',
  pgn,
} satisfies OpeningSource;
