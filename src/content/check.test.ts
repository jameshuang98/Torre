import { describe, expect, it } from 'vitest';
import { parseLine, splitGames } from '../chess/pgn';
import type { Engine, Score } from '../engine/uci';
import { SOURCES } from '../openings/registry';
import { judgeAll, report, taughtMoves, type TaughtMove } from './check';

const cp = (value: number): Score => ({ kind: 'cp', cp: value });
const mate = (moves: number): Score => ({ kind: 'mate', moves });
const DEPTHS = { quick: 1, deep: 2 };

/** Answers from a table: the score of the best move, and of the taught move when that is another one. */
function scriptedEngine(best: { move: string; score: Score }, taught: Score): Engine {
  return {
    search: ({ only }) => Promise.resolve(only ? { score: taught, moves: [...only] } : { score: best.score, moves: [best.move] }),
    newGame: () => {},
    close: () => {},
  };
}

function firstMove(pgn: string): TaughtMove {
  return { move: parseLine(splitGames(pgn)[0]!).moves[0]!, places: ['Test line'] };
}

/** The report on 1. e4, when the engine prefers 1. d4. */
async function reportOn(best: Score, taught: Score, pgn = '1. e4 *'): Promise<string> {
  return report(await judgeAll([firstMove(pgn)], [scriptedEngine({ move: 'd2d4', score: best }, taught)], DEPTHS));
}

describe('the content check', () => {
  it('reports a move more than 1 pawn worse than the best one, with both moves', async () => {
    const text = await reportOn(cp(40), cp(-61));
    expect(text).toContain('1 unmarked move is more than 1 pawn worse');
    expect(text).toContain('1. e4 (White), 1.01 pawns worse');
    expect(text).toContain('Test line');
    expect(text).toMatch(/taught -0\.61\s+1\. e4/);
    expect(text).toMatch(/best {3}\+0\.40\s+1\. d4/);
  });

  it('accepts a move exactly 1 pawn worse, and the best move itself', async () => {
    expect(await reportOn(cp(40), cp(-60))).toContain('No unmarked move');
    expect(await reportOn(cp(214), cp(114))).toContain('No unmarked move');
    const same = await judgeAll([firstMove('1. e4 *')], [scriptedEngine({ move: 'e2e4', score: cp(30) }, cp(-900))], DEPTHS);
    expect(report(same)).toContain('No unmarked move');
  });

  it('reports a move that misses a mate or allows one, however good the score looks', async () => {
    expect(await reportOn(mate(2), cp(900))).toContain('1 unmarked move is');
    expect(await reportOn(cp(-900), mate(-1))).toContain('gets mated in 1');
    expect(await reportOn(mate(2), mate(5))).toContain('No unmarked move');
    expect(await reportOn(mate(-5), mate(-1))).toContain('No unmarked move');
  });

  it('lists a move the line marks as a mistake apart, but not one marked as interesting', async () => {
    for (const glyph of ['?', '??', '?!']) {
      const text = await reportOn(cp(0), cp(-300), `1. e4${glyph} *`);
      expect(text).toContain('No unmarked move');
      expect(text).toContain('Already marked as mistakes');
    }
    for (const glyph of ['!?', '!']) expect(await reportOn(cp(0), cp(-300), `1. e4${glyph} *`)).toContain('1 unmarked move is');
  });

  it('starts afresh for every move, and lists the worst first', async () => {
    const asked: string[] = [];
    const engine: Engine = {
      newGame: () => void asked.push('new game'),
      search: ({ fen, only }) => {
        if (!only) asked.push(fen.split(' ')[0]!);
        return Promise.resolve({ score: cp(only?.[0] === 'e2e4' ? -200 : only ? -500 : 0), moves: [only?.[0] ?? 'd2d4'] });
      },
      close: () => {},
    };
    const text = report(await judgeAll([firstMove('1. e4 *'), firstMove('1. g4 *')], [engine], { quick: 1, deep: 1 }));
    expect(text.indexOf('1. g4')).toBeLessThan(text.indexOf('1. e4'));
    const fens = asked.filter((line) => line !== 'new game');
    expect(asked).toEqual(fens.flatMap((fen) => ['new game', fen]));
  });

  it('looks deeper at a move that seems half a pawn worse, and believes the deep look', async () => {
    const lossAt = (losses: Record<number, number>): Engine => ({
      ...scriptedEngine({ move: 'd2d4', score: cp(0) }, cp(0)),
      search: ({ depth, only }) => Promise.resolve({ score: cp(only ? -losses[depth]! : 0), moves: [only?.[0] ?? 'd2d4'] }),
    });
    const judged = async (losses: Record<number, number>) => (await judgeAll([firstMove('1. e4 *')], [lossAt(losses)], DEPTHS))[0]!.loss;
    expect(await judged({ 1: 50, 2: 120 })).toBe(1.2);
    expect(await judged({ 1: 300, 2: 10 })).toBe(0.1);
    expect(await judged({ 1: 40, 2: 999 })).toBe(0.4);
  });

  it('judges every move once, whichever engine is free', async () => {
    const { moves } = taughtMoves();
    const best = { move: 'a1a1', score: cp(0) };
    let progress = 0;
    const verdicts = await judgeAll(moves, [scriptedEngine(best, cp(0)), scriptedEngine(best, cp(0))], DEPTHS, () => progress++);
    expect(verdicts.map((v) => v.move)).toEqual(moves.map((m) => m.move));
    expect(progress).toBe(moves.length);
  });

  it('covers every Library line for both sides, and only your moves in the lessons', () => {
    const { moves, lines } = taughtMoves();
    expect(lines).toBe(SOURCES.flatMap(({ source }) => splitGames(source.pgn)).length);
    const taught = (place: string) => moves.filter((m) => m.places.some((p) => p.startsWith(place))).map((m) => m.move.san);
    expect(taught('Caro-Kann Defense: Smothered mate')).toEqual(['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nd7', 'Qe2', 'Ngf6', 'Nd6#']);
    expect(taught('Floor 3 lesson: The knight fork')).toEqual(['Ne7+', 'Nxc8']);
    for (let floor = 1; floor <= 10; floor++) expect(taught(`Floor ${floor} lesson`).length).toBeGreaterThan(0);
  });
});
