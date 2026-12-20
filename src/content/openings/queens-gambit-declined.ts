import type { OpeningSource } from '../../features/library/model';
import pgn from './queens-gambit-declined.pgn?raw';

export default {
  slug: 'queens-gambit-declined',
  name: 'Queen’s Gambit Declined',
  eco: 'D30–D69',
  side: 'black',
  role: 'play',
  firstMove: 'd4',
  style: ['solid', 'positional'],
  theory: 'medium',
  keyPlies: 4,
  summary:
    'Against 1. d4, Black answers the Queen’s Gambit by holding the center with ...e6 instead of taking on c4. Rock-solid for over a century: you get a safe king, a sturdy pawn on d5 and clear plans.',
  ideas: {
    white: [
      'Pressure d5 with c4, Nc3 and often Bg5, pinning the f6 knight.',
      'In the Exchange Variation, push the b-pawn (the minority attack) to create a weak c-pawn.',
      'Keep Black’s c8 bishop locked in behind the e6 pawn.',
    ],
    black: [
      'Hold d5 with ...e6. Don’t take on c4 early unless you can keep developing with tempo.',
      'Develop in a fixed order: ...Nf6, ...Be7, ...O-O, then ...Nbd7.',
      'Free your position with trades (...dxc4 and ...Nd5), then break with ...e5 or ...c5.',
      'Your problem piece is the c8 bishop. Plan for it: ...b6 and ...Bb7, or open the position with ...e5.',
    ],
  },
  structure:
    'Pawns on d5 and e6 make a solid wall. After cxd5 exd5 you get the Carlsbad structure: White pushes the b-pawn to create a weakness on c6, and Black looks for play on the kingside.',
  pgn,
} satisfies OpeningSource;
