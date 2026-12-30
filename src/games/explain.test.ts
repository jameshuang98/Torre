import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import type { Score } from '../engine/uci';
import { winningChances } from './chances';
import { explain } from './explain';
import type { Blunder } from './model';

const cp = (value: number): Score => ({ kind: 'cp', cp: value });
const mate = (moves: number): Score => ({ kind: 'mate', moves });

/** SAN moves from a position, as Stockfish writes them. */
function uci(fen: string, sans: string): string[] {
  const chess = new Chess(fen);
  return sans.split(' ').filter(Boolean).map((san) => chess.move(san)).map((m) => m.from + m.to + (m.promotion ?? ''));
}

/** A blunder from a position, your move and the reply to it, and the better line. */
function told(fen: string, yours: string, best: string, bestScore: Score, playedScore: Score, more: Partial<Blunder> = {}) {
  const [played, ...reply] = uci(fen, yours);
  const [from, to] = [winningChances(bestScore), winningChances(playedScore)];
  const blunder: Blunder = { ply: 0, fen, played: played!, best: uci(fen, best), reply, bestScore, playedScore, from, to, second: to, ...more };
  return explain(blunder);
}

describe('why a move was a blunder', () => {
  it('names a piece left where it can be taken for nothing', () => {
    const { why } = told('r3kr2/3R3p/p3pq2/1Q6/Pp6/7P/1P3P1P/3R2K1 w - - 0 28', 'Qf5 Qxf5 R7d2 Rc8', 'Re7+ Kxe7 Qd7#', mate(2), cp(-1020));
    expect(why).toBe('28... Qxf5 takes your queen, and nothing can take back.');
  });

  it('names a piece taken by a cheaper one, even if you can take back', () => {
    const { why } = told('r1bqk2r/p3bppp/2n1pn2/4B3/PpNP4/8/1P2BPPP/RN1Q1RK1 w kq - 1 14', 'Ra3 bxa3 Bf3 Nxe5', 'a5 O-O a6 Nd5', cp(3), cp(-585));
    expect(why).toBe('14... bxa3 takes your rook with a pawn, which is worth less.');
  });

  it('names a fork that wins something, with both targets', () => {
    const { why } = told('r2q1r2/p4pkp/4p3/3n2bQ/PpN5/3R4/1P3PPP/3R2K1 w - - 2 22', 'Ne5 Nf4 Rxd8 Nxh5 Rxa8 Rxa8 g3', 'Rg3 h6 h4 Nf4', cp(-11), cp(-497));
    expect(why).toBe('22... Nf4 is a fork: it attacks your queen on h5 and your rook on d3.');
  });

  it('says a checkmate it allowed, and shows it only if the line really ends in mate', () => {
    const fen = 'r3k2r/2p2pp1/R6p/1p2p3/2B4q/2PP1P1P/8/1NBQK2n w kq - 1 19';
    expect(told(fen, 'Kf1 Qf2#', 'Kd2 bxc4', cp(-240), mate(-1)).why).toBe('It allows 19... Qf2#, checkmate.');
    const two = 'r3kr2/p2R3p/4pq2/1Q6/Pp6/7P/1P3P1P/3R2K1 b - - 0 27';
    expect(told(two, 'a6 Re7+ Kxe7 Qd7#', 'Qxf2+ Kh1', cp(0), mate(-2)).why).toBe('It lets White force checkmate in 2: 28. Re7+ Kxe7 29. Qd7#.');
    expect(told(two, 'a6 Re7+', 'Qxf2+ Kh1', cp(0), mate(-2)).why).toBe('It lets White force checkmate in 2, starting with 28. Re7+.');
  });

  it('counts what a longer line costs, once its trades are over', () => {
    // Queens come off too, but the bishop is what's missing at the end.
    const { why } = told('rn2kb1r/pp3ppp/1q3n2/8/3Q1Bb1/N7/PP2NPPP/R3KB1R w KQkq - 6 11', 'Bd6 Bxd6 Qxb6 axb6 Nb5 Bb4+', 'Qxb6 axb6 Nb5 Bb4+', cp(5), cp(-600));
    expect(why).toBe('After 11... Bxd6 12. Qxb6 axb6, you have lost a bishop.');
  });

  it('doesn’t blame a loss that the better move has too', () => {
    const fen = '3q2k1/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1';
    const { why } = told(fen, 'h3 Qxd5 g3 h6', 'g3 Qxd5 h3 h6', cp(-300), cp(-700));
    expect(why).toBe('Black’s best reply is 1... Qxd5, and Stockfish goes on 2. g3 h6.');
  });

  it('doesn’t call a piece lost if the line wins it back', () => {
    // 35. Qxe5 takes the queen, but 35... Nd7+ forks king and queen. What Black really loses is the rook.
    const { why } = told('r5k1/2Q2ppp/1K3n2/2p1N3/2P1q3/BP6/P5P1/8 b - - 6 34', 'Qxe5 Qxe5 Nd7+ Kc7 Nxe5 Bxc5 h6', 'Rxa3 Nf3 h6', cp(700), cp(150));
    expect(why).not.toContain('takes your queen');
  });

  it('calls a missed recapture what it is, not a chance to win something', () => {
    const fen = 'rnbqk2r/ppp1bppp/4pB2/3p4/2PP4/2N5/PP2PPPP/R2QKBNR b KQkq - 0 5';
    const before = { fen: 'rnbqk2r/ppp1bppp/4pn2/3p2B1/2PP4/2N5/PP2PPPP/R2QKBNR w KQkq - 4 5', move: 'g5f6' };
    const { why, betterWhy } = told(fen, 'O-O Bxe7 Qxe7 e3', 'Bxf6 e3 O-O Nf3', cp(-20), cp(-420), { before });
    expect(`${why} ${betterWhy}`).not.toMatch(/chance to win|It wins/);
    expect(betterWhy).toBe('It takes back on f6. The game would be about even.');
    expect(told(fen, 'dxc4 e3 h6 Nf3', 'Bxf6 e3 O-O Nf3', cp(-20), cp(-420), { before }).why).toBe('It doesn’t take back on f6, where White had just taken your knight.');
  });

  it('says which kind of draw it was', () => {
    const stalemate = told('7k/8/6K1/8/8/8/5Q2/8 w - - 0 1', 'Qf7', 'Qf8#', mate(1), cp(0), { draw: 'stalemate' });
    expect(stalemate).toEqual({ yours: '1. Qf7', why: 'It is stalemate: Black has no legal move and isn’t in check, so the game is a draw.', better: '1. Qf8#', betterWhy: 'It is checkmate.' });
    const repeated = told('7k/8/6K1/8/8/8/5Q2/8 w - - 0 1', 'Qf3', 'Qf8#', mate(1), cp(0), { draw: 'repetition' });
    expect(repeated.why).toBe('It repeats the position once too often, so the game is a draw.');
  });

  it('gives Stockfish’s reply when there’s no simple reason', () => {
    const { why } = told('r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3', 'a6 O-O Nf6 d4', 'Nf6 d3 Be7', cp(0), cp(-160));
    expect(why).toBe('White’s best reply is 4. O-O, and Stockfish goes on 4... Nf6 5. d4.');
  });

  it('says when a mate or a win was missed', () => {
    const fen = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1';
    expect(told(fen, 'Kf1 h6 Ra8+ Kh7', 'Ra8#', mate(1), cp(420)).why).toBe('It misses checkmate in 1.');
    const loose = 'r5k1/5ppp/8/3n4/8/8/2B2PPP/3R2K1 w - - 0 1';
    expect(told(loose, 'h3 Ne7 Bb3 Nc6', 'Rxd5 h6 h3 g6', cp(700), cp(150)).why).toBe('It misses a chance to win a knight.');
  });
});

describe('what the better move does', () => {
  it('gives the mating line, or says what the move takes, saves or pins', () => {
    expect(told('r3kr2/3R3p/p3pq2/1Q6/Pp6/7P/1P3P1P/3R2K1 w - - 0 28', 'Qf5 Qxf5', 'Re7+ Kxe7 Qd7#', mate(2), cp(-1020))).toMatchObject({
      better: '28. Re7+',
      betterWhy: 'It forces checkmate in 2: 28. Re7+ Kxe7 29. Qd7#.',
    });
    expect(told('r5k1/5ppp/8/3n4/8/8/2B2PPP/3R2K1 w - - 0 1', 'h3 Ne7', 'Rxd5 h6 h3 g6', cp(700), cp(150)).betterWhy).toBe(
      'It takes the knight on d5, and nothing can take back. You would be winning.',
    );
    expect(told('r1b1k2r/1p3ppp/pq2pn2/2ppP3/8/NPPBP3/P4PPP/R2QK2R b KQkq - 0 11', 'Qa5 exf6 Qxc3+', 'Nd7 O-O Nxe5', cp(120), cp(-190)).betterWhy).toBe(
      'It moves your knight to safety. You would be better.',
    );
    expect(told('r2q1r2/p4pkp/4p3/3n2bQ/PpN5/3R4/1P3PPP/3R2K1 w - - 2 22', 'Ne5 Nf4', 'Rg3 h6 h4 Nf4', cp(-11), cp(-497)).betterWhy).toBe(
      'It pins the bishop on g5 to the king. The game would be about even.',
    );
  });

  it('doesn’t call a promotion safety, or a pin new when it was there already', () => {
    const promotes = told('6k1/3P1r2/8/8/8/7P/8/2R3K1 w - - 0 1', 'h4 Rxd7', 'd8=Q+ Rf8 Qd5+', cp(1500), cp(20));
    expect(promotes.betterWhy).toBe('You would be winning.');
    const pinned = told('6k1/1bp1q1n1/np1p1rQ1/p2P3P/4P3/P1PN4/6B1/R3R1K1 w - - 0 1', 'Kh1 Rxg6', 'Qg4 Rf8 e5', cp(300), cp(-600));
    expect(pinned.betterWhy).not.toContain('pins');
  });
});
