import { DEFAULT_POSITION, type Color } from '../chess/game';
import { parseLine, splitGames } from '../chess/pgn';
import { isNum, isRecord } from '../lib/guards';
import { SITES, type Account, type Game, type GameResult, type Speed } from './model';

/** How many of your latest games an import brings. */
export const LATEST = 20;
/** Chess.com serves games by month. An import looks back over this many of the months you played in. */
export const MONTHS = 12;

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/** Something to tell the user, in words they can act on. */
export class ImportError extends Error {}

/** A game as the site sent it, before the parts that don't depend on the site are filled in. */
type Raw = Pick<Game, 'id' | 'url' | 'you' | 'opponent' | 'speed' | 'clock' | 'at' | 'result' | 'moves'>;

/**
 * Your latest blitz, rapid and daily games, newest first. No bullet, and no variants. Only the site you pick
 * gets your username, and nothing else is sent.
 */
export async function fetchGames({ site, username }: Account, fetchFn: FetchLike = fetch): Promise<Game[]> {
  const name = username.trim();
  if (!/^[\w-]{2,30}$/.test(name)) throw new ImportError('That isn’t a username. Use the name in your profile’s address.');
  const raw = await (site === 'lichess' ? fromLichess(name, fetchFn) : fromChessCom(name, fetchFn)).catch((error: unknown) => {
    if (error instanceof SyntaxError) throw new ImportError(`${SITES[site].name} sent something Torre can’t read. Try again later.`);
    throw error;
  });
  // With your color, because both players of a game may import it.
  return raw.map((game) => ({ ...game, id: `${site}-${game.id}-${game.you}`, site, username: name }));
}

async function get(site: string, name: string, url: string, fetchFn: FetchLike, accept: string): Promise<Response> {
  let response;
  try {
    response = await fetchFn(url, { headers: { Accept: accept }, credentials: 'omit', referrerPolicy: 'no-referrer' });
  } catch {
    throw new ImportError(`Couldn’t reach ${site}. Check your connection and try again.`);
  }
  if (response.status === 404) throw new ImportError(`${site} has no player called ${name}.`);
  if (response.status === 429) throw new ImportError(`${site} is busy. Wait a minute and try again.`);
  if (!response.ok) throw new ImportError(`${site} couldn’t send your games (error ${response.status}). Try again later.`);
  return response;
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const field = (value: unknown, key: string): unknown => (isRecord(value) ? value[key] : undefined);
const isMe = (name: string, other: string) => name.toLowerCase() === other.toLowerCase();

const LICHESS_SPEEDS: Readonly<Record<string, Speed>> = { blitz: 'blitz', rapid: 'rapid', correspondence: 'daily' };

async function fromLichess(name: string, fetchFn: FetchLike): Promise<Raw[]> {
  const url = `https://lichess.org/api/games/user/${name}?max=${LATEST}&perfType=${Object.keys(LICHESS_SPEEDS).join(',')}`;
  const body = await (await get('Lichess', name, url, fetchFn, 'application/x-ndjson')).text();
  return body.split('\n').flatMap((line) => {
    if (!line.trim()) return [];
    const game = readLichess(JSON.parse(line), name);
    return game ? [game] : [];
  });
}

/** One Lichess game, or null for one we can't use: a variant, an unfinished one, or one without moves. */
function readLichess(data: unknown, name: string): Raw | null {
  if (!isRecord(data) || data.variant !== 'standard') return null;
  const speed = LICHESS_SPEEDS[text(data.speed)];
  const id = text(data.id);
  const moves = text(data.moves);
  const user = (side: string) => text(field(field(field(data.players, side), 'user'), 'name'));
  const you: Color | null = isMe(name, user('white')) ? 'w' : isMe(name, user('black')) ? 'b' : null;
  if (!speed || !id || !moves || !you || !isNum(data.lastMoveAt)) return null;
  const them = you === 'w' ? 'black' : 'white';
  const level = field(field(data.players, them), 'aiLevel');
  const initial = field(data.clock, 'initial');
  const winner = text(data.winner);
  return {
    id,
    url: `https://lichess.org/${id}${you === 'b' ? '/black' : ''}`,
    you,
    opponent: user(them) || (isNum(level) ? `Stockfish level ${level}` : 'Anonymous'),
    speed,
    clock: isNum(initial) ? clockText(initial, Number(field(data.clock, 'increment'))) : daysText(Number(data.daysPerTurn)),
    at: data.lastMoveAt,
    result: winner === '' ? 'drawn' : (winner === 'white') === (you === 'w') ? 'won' : 'lost',
    moves,
  };
}

const CHESSCOM_SPEEDS: Readonly<Record<string, Speed>> = { blitz: 'blitz', rapid: 'rapid', daily: 'daily' };

async function fromChessCom(name: string, fetchFn: FetchLike): Promise<Raw[]> {
  const load = async (url: string): Promise<unknown> => (await get('Chess.com', name, url, fetchFn, 'application/json')).json();
  const base = `https://api.chess.com/pub/player/${name.toLowerCase()}/games/`;
  const archives = field(await load(`${base}archives`), 'archives');
  // Each month's address is built here from its year and month, not followed as sent.
  const months = (Array.isArray(archives) ? archives : []).flatMap((url) => /\/(\d{4}\/\d{2})$/.exec(text(url))?.[1] ?? []);
  const games: Raw[] = [];
  for (const month of months.reverse().slice(0, MONTHS)) {
    if (games.length >= LATEST) break;
    const sent = field(await load(base + month), 'games'); // one at a time, as Chess.com asks
    const usable = (Array.isArray(sent) ? sent : []).flatMap((data) => readChessCom(data, name) ?? []);
    games.push(...usable.sort((a, b) => b.at - a.at));
  }
  return games.slice(0, LATEST);
}

/** One Chess.com game, or null for one we can't use. */
function readChessCom(data: unknown, name: string): Raw | null {
  if (!isRecord(data) || data.rules !== 'chess') return null;
  const speed = CHESSCOM_SPEEDS[text(data.time_class)];
  const url = text(data.url);
  const id = /^https:\/\/www\.chess\.com\/game\/\w+\/(\d+)$/.exec(url)?.[1];
  const player = (side: string) => text(field(data[side], 'username'));
  const you: Color | null = isMe(name, player('white')) ? 'w' : isMe(name, player('black')) ? 'b' : null;
  if (!speed || !id || !you || !isNum(data.end_time)) return null;
  const moves = readPgn(text(data.pgn));
  if (!moves) return null;
  const won = (side: string) => field(data[side], 'result') === 'win';
  const [mine, theirs] = you === 'w' ? ['white', 'black'] : ['black', 'white'];
  const result: GameResult = won(mine!) ? 'won' : won(theirs!) ? 'lost' : 'drawn';
  // "600", "180+2", or "1/86400" for a day a move.
  const [initial, increment = '0'] = text(data.time_control).split('+');
  const clock = speed === 'daily' ? daysText(Number(initial!.split('/')[1]) / 86400) : clockText(Number(initial), Number(increment));
  return { id, url, you, opponent: player(theirs!) || 'Anonymous', speed, clock, at: data.end_time * 1000, result, moves };
}

/** The moves of a PGN with clock times in its comments. Null if it's empty, unreadable or starts from a set-up position. */
function readPgn(pgn: string): string | null {
  const game = splitGames(pgn)[0];
  if (!game || (game.headers.FEN ?? DEFAULT_POSITION) !== DEFAULT_POSITION) return null;
  try {
    return parseLine(game).moves.map((move) => move.san).join(' ') || null;
  } catch {
    return null;
  }
}

/** "10+0", from seconds. */
const clockText = (initial: number, increment: number) => `${Number((initial / 60).toFixed(2))}+${increment}`;

const daysText = (days: number) => (days >= 1 ? `${days} ${days === 1 ? 'day' : 'days'} a move` : 'no clock');
