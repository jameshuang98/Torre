import { describe, expect, it } from 'vitest';
import { createEngine, parseInfo, type UciPort } from './uci';

/** An engine you play by hand: what was sent to it, and `say` to answer. */
function fakePort() {
  const sent: string[] = [];
  let line: (text: string) => void = () => {};
  let failure: (error: Error) => void = () => {};
  const port: UciPort = {
    send: (command) => void sent.push(command),
    close: () => void sent.push('(closed)'),
    listen(onLine, onFailure) {
      line = onLine;
      failure = onFailure;
    },
  };
  return { port, sent, say: (...lines: string[]) => lines.forEach((l) => line(l)), breakDown: (e: Error) => failure(e) };
}

/** Lets the engine's queue move on. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('parseInfo', () => {
  it('reads the score and the best line', () => {
    expect(parseInfo('info depth 9 seldepth 18 multipv 1 score cp -38 nodes 14252 nps 195232 hashfull 5 time 73 pv d2d4 e5d4')).toEqual({
      score: { kind: 'cp', cp: -38 },
      moves: ['d2d4', 'e5d4'],
    });
    expect(parseInfo('info depth 3 seldepth 2 multipv 1 score mate 1 nodes 51 time 11 pv e7e8q')).toEqual({
      score: { kind: 'mate', moves: 1 },
      moves: ['e7e8q'],
    });
  });

  it('skips scores that are only a bound, and lines without a score', () => {
    expect(parseInfo('info depth 20 multipv 1 score cp 51 lowerbound nodes 9 time 2 pv d2d4')).toBeNull();
    expect(parseInfo('info depth 20 multipv 1 score cp 10 upperbound nodes 9 time 2 pv d2d4')).toBeNull();
    expect(parseInfo('info depth 20 currmove d2d4 currmovenumber 1')).toBeNull();
    expect(parseInfo('info string Network replica 1: Local memory.')).toBeNull();
  });
});

describe('createEngine', () => {
  it('resolves to the last full score once the engine has decided', async () => {
    const { port, sent, say } = fakePort();
    const found = createEngine(port).search({ fen: 'FEN', depth: 12, only: ['e2e4', 'd2d4'] });
    await settle();
    expect(sent).toEqual(['position fen FEN', expect.stringMatching(/^go depth 12 nodes \d+ searchmoves e2e4 d2d4$/)]);
    say('info depth 11 score cp 20 nodes 1 pv e2e4', 'info depth 12 score cp 34 nodes 2 pv e2e4 e7e5', 'info depth 12 score cp 60 lowerbound nodes 3 pv e2e4');
    say('bestmove e2e4 ponder e7e5');
    await expect(found).resolves.toEqual({ score: { kind: 'cp', cp: 34 }, moves: ['e2e4', 'e7e5'] });
  });

  it('asks one thing at a time, because a new position would upset a running search', async () => {
    const { port, sent, say } = fakePort();
    const engine = createEngine(port);
    const first = engine.search({ fen: 'A', depth: 1 });
    engine.newGame();
    const second = engine.search({ fen: 'B', depth: 1 });
    await settle();
    expect(sent).toEqual(['position fen A', expect.stringMatching(/^go depth 1 /)]);
    say('bestmove (none)');
    await expect(first).resolves.toBeNull();
    await settle();
    expect(sent.slice(2)).toEqual(['ucinewgame', 'position fen B', expect.stringMatching(/^go depth 1 /)]);
    say('info depth 1 score cp 5 nodes 1 pv a2a3', 'bestmove a2a3');
    await expect(second).resolves.toMatchObject({ moves: ['a2a3'] });
  });

  it('rejects the running search and every later one when the engine breaks down', async () => {
    const { port, say } = fakePort();
    const engine = createEngine(port);
    const running = engine.search({ fen: 'A', depth: 1 });
    const queued = engine.search({ fen: 'B', depth: 1 });
    await settle();
    say('info string CRITICAL ERROR: Unsupported position.');
    await expect(running).rejects.toThrow('Unsupported position');
    await expect(queued).rejects.toThrow('Unsupported position');
    await expect(engine.search({ fen: 'C', depth: 1 })).rejects.toThrow('Unsupported position');
  });

  it('rejects the running search when it is closed or cannot start', async () => {
    const closed = fakePort();
    const engine = createEngine(closed.port);
    const running = engine.search({ fen: 'A', depth: 1 });
    await settle();
    engine.close();
    await expect(running).rejects.toThrow('closed');
    expect(closed.sent.at(-1)).toBe('(closed)');

    const broken = fakePort();
    const search = createEngine(broken.port).search({ fen: 'A', depth: 1 });
    await settle();
    broken.breakDown(new Error('404'));
    await expect(search).rejects.toThrow('404');
  });
});
