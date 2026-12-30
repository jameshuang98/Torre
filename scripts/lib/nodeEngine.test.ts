import { afterAll, describe, expect, it } from 'vitest';
import { startNodeEngine } from './nodeEngine.ts';

describe('the real Stockfish build', () => {
  const engine = startNodeEngine();
  afterAll(() => engine.close());

  it('finds a mate in one', async () => {
    const found = await engine.search({ fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', depth: 8 });
    expect(found).toMatchObject({ score: { kind: 'mate', moves: 1 }, moves: ['a1a8'] });
  });

  it('scores the one move you ask about', async () => {
    const found = await engine.search({ fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', depth: 8, only: 'a1a7' });
    expect(found?.moves[0]).toBe('a1a7');
    expect(found?.score.kind).toBe('cp');
  });

  it('refuses to score an illegal move, instead of scoring another one', async () => {
    await expect(engine.search({ fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', depth: 8, only: 'a1b7' })).rejects.toThrow('a1b7 is not a legal move');
  });

  it('has nothing to say once the game is over', async () => {
    const mated = 'rnb1kbnr/pppp1ppp/8/4p3/5PPq/8/PPPPP2P/RNBQKBNR w KQkq - 1 3';
    const stalemated = '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1';
    expect(await engine.search({ fen: mated, depth: 8 })).toBeNull();
    expect(await engine.search({ fen: stalemated, depth: 8 })).toBeNull();
  });

  it('rejects an impossible position instead of hanging', async () => {
    const doomed = startNodeEngine();
    await expect(doomed.search({ fen: '7k/8/5QK1/8/8/8/8/8 w - - 0 1', depth: 8 })).rejects.toThrow('King can be captured');
  });
});
