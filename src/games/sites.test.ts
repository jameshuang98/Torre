import { describe, expect, it } from 'vitest';
import { fetchGames, type FetchLike } from './sites';

const lichess = (patch: Record<string, unknown> = {}) => ({
  id: 'abc12345', rated: true, variant: 'standard', speed: 'rapid', perf: 'rapid', createdAt: 1000, lastMoveAt: 2000, status: 'resign',
  players: { white: { user: { name: 'Me_1', id: 'me_1' }, rating: 1000 }, black: { user: { name: 'Them', id: 'them' }, rating: 1010 } },
  winner: 'black', moves: 'e4 e5 Nf3', clock: { initial: 600, increment: 5, totalTime: 800 }, ...patch,
});

const chessCom = (patch: Record<string, unknown> = {}) => ({
  url: 'https://www.chess.com/game/live/111', time_control: '180+2', end_time: 5, time_class: 'blitz', rules: 'chess',
  pgn: '[Event "Live Chess"]\n[White "Them"]\n[Black "Me_1"]\n\n1. e4 {[%clk 0:03:00]} 1... e5 {[%clk 0:02:59.9]} 2. Nf3 {[%clk 0:02:58]} 0-1\n',
  white: { username: 'Them', result: 'resigned' }, black: { username: 'me_1', result: 'win' }, ...patch,
});

/** A site that answers these addresses, and a record of what it was asked. */
function site(pages: Record<string, unknown>, status = 200) {
  const asked: { url: string; init?: RequestInit }[] = [];
  const fetchFn: FetchLike = (url, init) => {
    asked.push({ url, init });
    const page = pages[url.split('?')[0]!];
    if (page === undefined) return Promise.resolve(new Response('{}', { status: 404 }));
    return Promise.resolve(new Response(typeof page === 'string' ? page : JSON.stringify(page), { status }));
  };
  return { fetchFn, asked };
}

const LICHESS = 'https://lichess.org/api/games/user/Me_1';
const CHESSCOM = 'https://api.chess.com/pub/player/me_1/games/';
const lines = (...games: unknown[]) => `${games.map((g) => JSON.stringify(g)).join('\n')}\n`;

describe('importing from Lichess', () => {
  const me = { site: 'lichess', username: ' Me_1 ' } as const;
  const load = (...games: unknown[]) => fetchGames(me, site({ [LICHESS]: lines(...games) }).fetchFn);

  it('asks only for your latest 20 blitz, rapid and correspondence games, and sends nothing else', async () => {
    const { fetchFn, asked } = site({ [LICHESS]: '' });
    expect(await fetchGames(me, fetchFn)).toEqual([]);
    expect(asked.map((a) => a.url)).toEqual([`${LICHESS}?max=20&perfType=blitz,rapid,correspondence`]);
    expect(asked[0]!.init).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' });
  });

  it('reads a game from your side', async () => {
    expect(await load(lichess())).toEqual([
      { id: 'lichess-abc12345-w', site: 'lichess', username: 'Me_1', url: 'https://lichess.org/abc12345', you: 'w', opponent: 'Them', speed: 'rapid', clock: '10+5', at: 2000, result: 'lost', moves: 'e4 e5 Nf3' },
    ]);
    const asBlack = lichess({ players: { white: {}, black: { user: { name: 'me_1' } } }, winner: undefined, speed: 'correspondence', clock: undefined, daysPerTurn: 3 });
    expect(await load(asBlack)).toMatchObject([{ you: 'b', opponent: 'Anonymous', result: 'drawn', speed: 'daily', clock: '3 days a move', url: 'https://lichess.org/abc12345/black' }]);
  });

  it('names the computer, and keeps the two sides of one game apart', async () => {
    expect(await load(lichess({ players: { white: { user: { name: 'Me_1' } }, black: { aiLevel: 3 } } }))).toMatchObject([{ opponent: 'Stockfish level 3' }]);
    const them = await fetchGames({ site: 'lichess', username: 'Them' }, site({ [LICHESS.replace('Me_1', 'Them')]: lines(lichess()) }).fetchFn);
    expect(them).toMatchObject([{ id: 'lichess-abc12345-b', you: 'b', opponent: 'Me_1', result: 'won' }]);
  });

  it('leaves out bullet, variants and games without moves', async () => {
    expect(await load(lichess({ speed: 'bullet' }), lichess({ variant: 'chess960' }), lichess({ variant: 'fromPosition' }), lichess({ moves: '' }))).toEqual([]);
  });
});

describe('importing from Chess.com', () => {
  const me = { site: 'chesscom', username: 'Me_1' } as const;
  const months = (...list: string[]) => ({ [`${CHESSCOM}archives`]: { archives: list.map((m) => CHESSCOM + m) } });

  it('reads a game from your side, without its clock times', async () => {
    const { fetchFn } = site({ ...months('2026/12'), [`${CHESSCOM}2026/12`]: { games: [chessCom()] } });
    expect(await fetchGames(me, fetchFn)).toEqual([
      { id: 'chesscom-111-b', site: 'chesscom', username: 'Me_1', url: 'https://www.chess.com/game/live/111', you: 'b', opponent: 'Them', speed: 'blitz', clock: '3+2', at: 5000, result: 'won', moves: 'e4 e5 Nf3' },
    ]);
  });

  it('goes back month by month until it has 20, newest first', async () => {
    const many = (n: number, from: number) => Array.from({ length: n }, (_, i) => chessCom({ url: `https://www.chess.com/game/live/${from + i}`, end_time: from + i }));
    const { fetchFn, asked } = site({ ...months('2026/09', '2026/11', '2026/12'), [`${CHESSCOM}2026/12`]: { games: many(5, 300) }, [`${CHESSCOM}2026/11`]: { games: many(18, 200) } });
    const games = await fetchGames(me, fetchFn);
    expect(games).toHaveLength(20);
    expect(games.map((g) => g.at / 1000)).toEqual([304, 303, 302, 301, 300, 217, 216, 215, 214, 213, 212, 211, 210, 209, 208, 207, 206, 205, 204, 203]);
    expect(asked.map((a) => a.url.slice(CHESSCOM.length))).toEqual(['archives', '2026/12', '2026/11']);
  });

  it('gives up after the last 12 months played', async () => {
    const list = Array.from({ length: 15 }, (_, i) => `20${10 + i}/01`);
    const { fetchFn, asked } = site({ ...months(...list), ...Object.fromEntries(list.map((m) => [CHESSCOM + m, { games: [] }])) });
    expect(await fetchGames(me, fetchFn)).toEqual([]);
    expect(asked).toHaveLength(13); // the list of months, then 12 of them
    expect(asked.at(-1)!.url).toBe(`${CHESSCOM}2013/01`);
  });

  it('leaves out bullet, variants and set-up positions, and reads daily clocks and draws', async () => {
    const setUp = chessCom({ pgn: '[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e4 1-0\n' });
    const daily = chessCom({ time_class: 'daily', time_control: '1/259200', url: 'https://www.chess.com/game/daily/9', white: { username: 'Them', result: 'agreed' }, black: { username: 'Me_1', result: 'agreed' } });
    const games = [chessCom({ time_class: 'bullet' }), chessCom({ rules: 'chess960' }), setUp, chessCom({ pgn: '' }), daily];
    const { fetchFn } = site({ ...months('2026/12'), [`${CHESSCOM}2026/12`]: { games } });
    expect(await fetchGames(me, fetchFn)).toMatchObject([{ id: 'chesscom-9-b', speed: 'daily', clock: '3 days a move', result: 'drawn' }]);
  });
});

describe('when an import fails', () => {
  const me = { site: 'lichess', username: 'Me_1' } as const;

  it('says what went wrong in plain words', async () => {
    await expect(fetchGames(me, site({}).fetchFn)).rejects.toThrow('Lichess has no player called Me_1.');
    await expect(fetchGames({ ...me, site: 'chesscom' }, site({}).fetchFn)).rejects.toThrow('Chess.com has no player called Me_1.');
    await expect(fetchGames(me, site({ [LICHESS]: '' }, 429).fetchFn)).rejects.toThrow('busy');
    await expect(fetchGames(me, site({ [LICHESS]: '<!DOCTYPE html>' }).fetchFn)).rejects.toThrow('can’t read');
    await expect(fetchGames(me, () => Promise.reject(new TypeError('Failed to fetch')))).rejects.toThrow('Couldn’t reach Lichess');
  });

  it('never sends a name that could change the address', async () => {
    const { fetchFn, asked } = site({});
    for (const username of ['', 'a', 'me/../x', 'me?max=1', 'https://x.y']) await expect(fetchGames({ ...me, username }, fetchFn)).rejects.toThrow('isn’t a username');
    expect(asked).toEqual([]);
  });
});
