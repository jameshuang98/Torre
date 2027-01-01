import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import type { Score, SearchRequest, SearchResult } from '../engine/uci';
import { isPuzzle, winningChances } from './chances';
import type { Game } from './model';
import { reviewGame, type Searcher } from './review';

const game = (moves: string, patch: Partial<Game> = {}): Game => ({
  id: 'lichess-x', site: 'lichess', username: 'me', url: 'https://lichess.org/x', you: 'w', opponent: 'them',
  speed: 'rapid', clock: '10+0', at: 0, result: 'lost', moves, ...patch,
});

/** What White's side is worth after these moves (as "e4 e5"), and what White should play there. */
type Script = Record<string, { white: number; best?: string }>;

/** An engine that knows the scripted positions of a game, and thinks every other one is level. */
function scripted(script: Script): Searcher & { asked: SearchRequest[] } {
  const known = new Map(
    Object.entries(script).map(([sans, answer]) => {
      const chess = new Chess();
      for (const san of sans.split(' ').filter(Boolean)) chess.move(san);
      return [chess.fen(), answer];
    }),
  );
  const asked: SearchRequest[] = [];
  return {
    asked,
    search: (request): Promise<SearchResult | null> => {
      asked.push(request);
      const chess = new Chess(request.fen);
      const legal = chess.moves({ verbose: true });
      if (legal.length === 0) return Promise.resolve(null);
      const { white, best } = known.get(request.fen) ?? { white: 0 };
      const cp = chess.turn() === 'w' ? white : -white;
      const top = request.only?.[0] ?? (best ? legal.find((m) => m.san === best)! : legal[0]!).lan;
      // Any other move than the best is 2 pawns worse.
      const score: Score = { kind: 'cp', cp: request.only ? cp - 200 : cp };
      return Promise.resolve({ score, moves: [top] });
    },
  };
}

describe('winning chances', () => {
  it('follow the curve, and only a mate is certain', () => {
    expect([0, 100, 300, 900, -900, 5000].map((cp) => winningChances({ kind: 'cp', cp }))).toEqual([50, 59, 75, 96, 4, 99]);
    expect(winningChances({ kind: 'mate', moves: 3 })).toBe(100);
    expect(winningChances({ kind: 'mate', moves: -1 })).toBe(0);
  });
});

describe('reviewGame', () => {
  const opening = 'e4 e5 Nf3 Nc6';

  it('finds the move that threw away winning chances, and keeps what the engine found', async () => {
    const engine = scripted({ [opening]: { white: 30, best: 'Bb5' }, [`${opening} Ba6`]: { white: -300 } });
    const { chances, blunders } = await reviewGame(game(`${opening} Ba6 bxa6`), engine);
    expect(chances).toEqual([50, 50, 50, 50, 53, 25, 50]);
    expect(blunders).toHaveLength(1);
    expect(blunders[0]).toMatchObject({ ply: 4, played: 'f1a6', best: ['f1b5'], from: 53, to: 25, bestScore: { kind: 'cp', cp: 30 }, playedScore: { kind: 'cp', cp: -300 } });
    expect(blunders[0]!.before).toEqual({ fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', move: 'b8c6' });
  });

  it('doesn’t count going from +9 to +6, however many points that is', async () => {
    const engine = scripted({ [opening]: { white: 900, best: 'Bb5' }, [`${opening} Ba6`]: { white: 600 } });
    expect((await reviewGame(game(`${opening} Ba6`), engine)).blunders).toEqual([]);
  });

  it('only looks for your own blunders, from your side of the board', async () => {
    const script = { [opening]: { white: 30, best: 'Bb5' }, [`${opening} Ba6`]: { white: -300 } };
    const { chances, blunders } = await reviewGame(game(`${opening} Ba6`, { you: 'b' }), scripted(script));
    expect(blunders).toEqual([]);
    expect(chances.slice(-2)).toEqual([47, 75]);
  });

  it('makes a puzzle only of a blunder where one move is clearly best', async () => {
    const after = { [`${opening} Ba6`]: { white: -300 } };
    const review = async (white: number) => (await reviewGame(game(`${opening} Ba6`), scripted({ [opening]: { white, best: 'Bb5' }, ...after }))).blunders[0]!;
    const clear = await review(30); // the second-best move is 2 pawns worse: 53% against 35%
    expect(clear.second).toBe(35);
    expect(isPuzzle(clear)).toBe(true);
    expect(isPuzzle({ ...clear, second: 39 })).toBe(false);
    expect(isPuzzle({ ...clear, before: undefined })).toBe(false);
    // A forced mate is clearly best, unless another move forces one too.
    expect(isPuzzle({ ...clear, from: 100, second: 97 })).toBe(true);
    expect(isPuzzle({ ...clear, from: 100, second: 100 })).toBe(false);
  });

  it('counts a stalemate as the draw it is', async () => {
    // The quickest known stalemate, with White winning easily before the last move.
    const quick = 'e3 a5 Qh5 Ra6 Qxa5 h5 h4 Rah6 Qxc7 f6 Qxd7+ Kf7 Qxb7 Qd3 Qxb8 Qh7 Qxc8 Kg6';
    const engine = scripted({ [quick]: { white: 1500, best: 'Qb8' }, });
    const { chances, blunders } = await reviewGame(game(`${quick} Qe6`, { result: 'drawn' }), engine);
    expect(chances.at(-1)).toBe(50);
    expect(blunders).toHaveLength(1);
    expect(blunders[0]).toMatchObject({ draw: 'stalemate', to: 50, reply: [] });
  });

  it('draws the ridge from the deep look, also when that clears the move', async () => {
    const [position, after] = [opening, `${opening} Ba6`].map((sans) => {
      const chess = new Chess();
      for (const san of sans.split(' ')) chess.move(san);
      return chess.fen();
    });
    // The quick look sees 53% fall to 25%. The deep one sees 53% fall to 45%.
    const engine: Searcher = {
      search: ({ fen, depth, only }) => {
        const cp = fen === position ? 30 : fen === after ? (depth > 15 ? 50 : 300) : 0;
        return Promise.resolve({ score: { kind: 'cp', cp }, moves: [only?.[0] ?? 'f1b5'] });
      },
    };
    const { chances, blunders } = await reviewGame(game(`${opening} Ba6 bxa6`), engine);
    expect(blunders).toEqual([]);
    expect(chances.slice(4, 6)).toEqual([53, 45]);
  });

  it('sees a draw by repetition even where Stockfish likes the move that repeats', async () => {
    const shuffle = 'Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1';
    const engine = scripted({ [shuffle]: { white: -900, best: 'Ng8' }, [`${shuffle} Ng8`]: { white: -900 } });
    // Asked without the repeating move, the scripted engine gives 2 pawns less: still winning for Black.
    const { blunders } = await reviewGame(game(`${shuffle} Ng8`, { you: 'b', result: 'drawn' }), engine);
    expect(blunders[0]).toMatchObject({ draw: 'repetition', to: 50 });
    expect(blunders[0]!.best[0]).not.toBe('f6g8');
    expect(blunders[0]!.second).toBeGreaterThanOrEqual(50);
  });

  it('counts a third repetition only if it ended the game', async () => {
    const shuffle = 'Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1';
    const winning = { [shuffle]: { white: -900 }, [`${shuffle} Ng8`]: { white: -900 } };
    const drawn = await reviewGame(game(`${shuffle} Ng8`, { you: 'b', result: 'drawn' }), scripted(winning));
    expect(drawn.blunders[0]).toMatchObject({ draw: 'repetition', to: 50 });
    const played = await reviewGame(game(`${shuffle} Ng8`, { you: 'b', result: 'won' }), scripted(winning));
    expect(played.blunders).toEqual([]);
  });

  it('knows a checkmate without asking for a move', async () => {
    const mated = await reviewGame(game('f3 e5 g4 Qh4#'), scripted({}));
    expect(mated.chances.at(-1)).toBe(0);
    const mating = await reviewGame(game('f3 e5 g4 Qh4#', { you: 'b', result: 'won' }), scripted({}));
    expect(mating.chances.at(-1)).toBe(100);
  });

  it('reports every position as it goes, and rejects if the engine stops halfway', async () => {
    const seen: string[] = [];
    await reviewGame(game('e4 e5'), scripted({}), (chances, total) => seen.push(`${chances.length}/${total}`));
    expect(seen).toEqual(['1/3', '2/3', '3/3']);
    let left = 2;
    const failing: Searcher = { search: (r) => (left-- > 0 ? scripted({}).search(r) : Promise.reject(new Error('The engine was closed'))) };
    await expect(reviewGame(game('e4 e5'), failing)).rejects.toThrow('closed');
  });
});
