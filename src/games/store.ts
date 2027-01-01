import { addResult, parseCards, type Cards, type Review } from '../drills/schedule';
import { isNum, isRecord, isStringArray, parseRecord } from '../lib/guards';
import { createLocalStore } from '../lib/localStore';
import type { Score } from '../engine/uci';
import { SITES, type Account, type Blunder, type Game, type GameReview } from './model';

/** Your imported games, their reviews and how their puzzles went, saved in localStorage. */
export const STORAGE_KEY = 'torre:games:v1';
/** The oldest games are dropped past this many. A reviewed one takes about 2 KB of the browser's 5 MB. */
export const GAMES_CAP = 500;

export interface SavedGame extends Game {
  /** Absent until the whole game has been analyzed. It's never analyzed again. */
  review?: GameReview;
}

export interface GamesProgress {
  /** The account you last imported from. */
  account: Account | null;
  /** Newest first, from every account. */
  games: readonly SavedGame[];
  /** How the puzzles from your blunders went, by position (see puzzles.ts). */
  cards: Cards;
}

export const EMPTY_GAMES: GamesProgress = { account: null, games: [], cards: {} };

const isOneOf = <T extends string>(value: unknown, options: readonly T[]): value is T => options.includes(value as T);

function parseAccount(value: unknown): Account | null {
  if (!isRecord(value) || typeof value.site !== 'string' || !Object.hasOwn(SITES, value.site)) return null;
  return typeof value.username === 'string' ? { site: value.site as Account['site'], username: value.username } : null;
}

function parseScore(value: unknown): Score | null {
  if (!isRecord(value)) return null;
  if (value.kind === 'cp' && isNum(value.cp)) return { kind: 'cp', cp: value.cp };
  return value.kind === 'mate' && isNum(value.moves) ? { kind: 'mate', moves: value.moves } : null;
}

function parseBlunder(value: unknown): Blunder | null {
  if (!isRecord(value)) return null;
  const { ply, fen, before, played, draw, best, reply, from, to, second } = value;
  const [bestScore, playedScore] = [parseScore(value.bestScore), parseScore(value.playedScore)];
  if (!isNum(ply) || typeof fen !== 'string' || typeof played !== 'string' || !isStringArray(best) || !isStringArray(reply)) return null;
  if (!isNum(from) || !isNum(to) || !isNum(second) || !bestScore || !playedScore || best.length === 0) return null;
  const drawn = isOneOf(draw, ['stalemate', 'material', 'repetition', 'fifty']);
  if (!drawn && reply.length === 0) return null;
  const led = isRecord(before) && typeof before.fen === 'string' && typeof before.move === 'string' ? { fen: before.fen, move: before.move } : null;
  return { ply, fen, ...(led && { before: led }), played, ...(drawn && { draw }), best, reply, bestScore, playedScore, from, to, second };
}

/** A review with anything wrong in it is dropped whole, so the game can be analyzed again. */
function parseReview(value: unknown): GameReview | null {
  if (!isRecord(value) || !Array.isArray(value.chances) || !value.chances.every(isNum) || !Array.isArray(value.blunders)) return null;
  const blunders = value.blunders.map(parseBlunder);
  return blunders.every((b) => b !== null) ? { chances: value.chances, blunders } : null;
}

function parseGame(value: unknown): SavedGame | null {
  const account = parseAccount(value);
  if (!account || !isRecord(value)) return null;
  const { id, url, you, opponent, speed, clock, at, result, moves } = value;
  if (typeof id !== 'string' || typeof url !== 'string' || typeof opponent !== 'string' || typeof clock !== 'string') return null;
  if (typeof moves !== 'string' || !isNum(at) || !isOneOf(you, ['w', 'b'])) return null;
  if (!isOneOf(speed, ['blitz', 'rapid', 'daily']) || !isOneOf(result, ['won', 'lost', 'drawn'])) return null;
  const review = parseReview(value.review);
  return { ...account, id, url, you, opponent, speed, clock, at, result, moves, ...(review && { review }) };
}

/** Reads whatever is stored, keeping every part that is still valid. */
export function parseGames(raw: string | null): GamesProgress {
  const data = parseRecord(raw);
  if (!data) return EMPTY_GAMES;
  const games = (Array.isArray(data.games) ? data.games : []).map(parseGame).filter((game): game is SavedGame => game !== null);
  return { account: parseAccount(data.account), games, cards: parseCards(data.cards) };
}

const store = createLocalStore({ key: STORAGE_KEY, parse: parseGames });

export const getGamesProgress = store.get;
export const useGamesProgress = store.use;
/** Test helper: forget the cached value so the next read comes from localStorage. */
export const resetGamesCache = store.resetCache;

export const sameAccount = (a: Account, b: Account): boolean => a.site === b.site && a.username.toLowerCase() === b.username.toLowerCase();

/** Saves an import. Games you've reviewed stay as they are, and this account's older ones go if you never reviewed them. */
export function saveImport(account: Account, imported: readonly Game[]): void {
  const progress = store.get();
  const known = new Map(progress.games.map((game) => [game.id, game]));
  const latest = new Set(imported.map((game) => game.id));
  const kept = progress.games.filter((game) => !latest.has(game.id) && (game.review || !sameAccount(game, account)));
  const games = [...kept, ...imported.map((game) => known.get(game.id) ?? game)].sort((a, b) => b.at - a.at).slice(0, GAMES_CAP);
  store.set({ ...progress, account, games });
}

/** Saves a finished review. The first one stands, even if another tab finishes the same game. */
export function saveReview(id: string, review: GameReview): void {
  const progress = store.get();
  const games = progress.games.map((game) => (game.id === id && !game.review ? { ...game, review } : game));
  store.set({ ...progress, games });
}

/** Saves how a puzzle from one of your blunders went, and returns the result that counts (see addResult). */
export function recordBlunder(key: string, right: boolean, at: number = Date.now()): Review {
  const progress = store.get();
  const cards = addResult(progress.cards, key, right, at);
  if (cards !== progress.cards) store.set({ ...progress, cards });
  return cards[key]!;
}
