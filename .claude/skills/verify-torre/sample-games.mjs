// Two sample games, played by weak engines, so no real player's name or games are in here.
// "them_1" is lost with three blunders: a rook left to a pawn, a fork, and a missed mate in 2. "them_2" is a short win.
export const ME = 'torre_sample';
const game = (id, opponent, winner, moves, lastMoveAt) => ({
  id, rated: true, variant: 'standard', speed: 'rapid', perf: 'rapid', createdAt: lastMoveAt - 600000, lastMoveAt, status: 'mate',
  players: { white: { user: { name: ME, id: ME }, rating: 1000 }, black: { user: { name: opponent, id: opponent }, rating: 1010 } },
  winner, moves, clock: { initial: 600, increment: 0, totalTime: 600 },
});
export const LOST = 'd4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c4 cxd4 exd4 Bb4+ Nfd2 dxc4 Be5 b5 a3 Be7 Be2 Qb6 O-O Nc6 a4 b4 Nxc4 Qd8 Ra3 Nxd4 Rd3 Nxe2+ Qxe2 Nd5 Rfd1 Ba6 Nbd2 Bxc4 Nxc4 O-O Bxg7 Kxg7 Qh5 Bg5 Ne5 Nf4 Nxf7 Qf6 Qxg5+ Kxf7 Rd7+ Ke8 Qb5 Nh3+ gxh3 a6 Qf5 Qxf5 a5 Qxh3 R1d6 Rg8+ Rg7 Rxg7+ Kh1 Qf1#';
const WON = 'e4 e5 Qh5 Nc6 Bc4 Nf6 Qxf7#';
export const answer = (now) => [game('sample01', 'them_1', 'black', LOST, now - 3600000), game('sample02', 'them_2', 'white', WON, now - 7200000)].map((g) => JSON.stringify(g)).join('\n');
