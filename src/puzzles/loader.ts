import {
  decodePuzzle,
  PUZZLE_DATA_VERSION,
  type Puzzle,
  type PuzzleBand,
  type PuzzleManifest,
  type PuzzleRow,
} from './types';

/** The part of `fetch` the loader uses, so tests can pass a fake. */
export type FetchLike = (url: string) => Promise<Pick<Response, 'ok' | 'status' | 'headers' | 'text'>>;

export type PuzzleDataErrorKind = 'missing' | 'network' | 'invalid';

/** A puzzle file couldn't be loaded. `message` is written for the player. */
export class PuzzleDataError extends Error {
  readonly kind: PuzzleDataErrorKind;
  readonly url: string;

  constructor(kind: PuzzleDataErrorKind, url: string, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'PuzzleDataError';
    this.kind = kind;
    this.url = url;
  }
}

export interface PuzzleLoader {
  /** The manifest (public/puzzles/index.json). */
  manifest(): Promise<PuzzleManifest>;
  /** Every puzzle in one band file. */
  band(band: PuzzleBand): Promise<Puzzle[]>;
  /** Every puzzle in the bands that overlap the rating range [lo, hi), in band order. */
  range(lo: number, hi: number): Promise<Puzzle[]>;
}

export interface PuzzleLoaderOptions {
  /** The folder the files are in, ending in "/", e.g. `${import.meta.env.BASE_URL}puzzles/`. */
  baseUrl: string;
  fetch?: FetchLike;
}

const MANIFEST_FILE = 'index.json';

const missing = (url: string, file: string) =>
  file === MANIFEST_FILE
    ? new PuzzleDataError('missing', url, `The puzzle data hasn't been built yet: ${url} is missing.`)
    : new PuzzleDataError('missing', url, `${url} is missing, so the puzzle data is incomplete. Rebuild it.`);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function isRow(value: unknown): value is PuzzleRow {
  if (!Array.isArray(value) || value.length < 8) return false;
  const [id, fen, moves, rating, popularity, plays, themes, openingTags] = value as unknown[];
  return (
    typeof id === 'string' &&
    id !== '' &&
    typeof fen === 'string' &&
    typeof moves === 'string' &&
    moves.trim().split(/\s+/).length >= 2 &&
    typeof rating === 'number' &&
    Number.isFinite(rating) &&
    typeof popularity === 'number' &&
    typeof plays === 'number' &&
    typeof themes === 'string' &&
    typeof openingTags === 'string'
  );
}

function isBand(value: unknown): value is PuzzleBand {
  return (
    isRecord(value) &&
    typeof value.min === 'number' &&
    typeof value.max === 'number' &&
    value.max > value.min &&
    typeof value.file === 'string' &&
    // Band files live next to the manifest: no paths, so a bad manifest can't point elsewhere.
    /^[\w.-]+\.json$/.test(value.file) &&
    typeof value.count === 'number'
  );
}

/** Bands that hold puzzles rated anywhere in [lo, hi). Bands are [min, max) too. */
export function bandsInRange(manifest: PuzzleManifest, lo: number, hi: number): PuzzleBand[] {
  return manifest.bands.filter((band) => band.min < hi && band.max > lo);
}

/**
 * Loads the puzzle files over HTTP and keeps what it loaded, so each file is
 * fetched once. A failed load isn't kept: the next call tries again.
 */
export function createPuzzleLoader({ baseUrl, fetch: fetchFn = (url) => fetch(url) }: PuzzleLoaderOptions): PuzzleLoader {
  let manifestPromise: Promise<PuzzleManifest> | null = null;
  const bandPromises = new Map<string, Promise<Puzzle[]>>();

  async function getJson(file: string): Promise<unknown> {
    const url = `${baseUrl}${file}`;
    let res: Awaited<ReturnType<FetchLike>>;
    try {
      res = await fetchFn(url);
    } catch (cause) {
      throw new PuzzleDataError('network', url, `Couldn't reach ${url}. Check your connection and try again.`, { cause });
    }
    if (res.status === 404) throw missing(url, file);
    if (!res.ok) throw new PuzzleDataError('network', url, `Loading ${url} failed (HTTP ${res.status}).`);
    // A dev server answers a missing file with the app's own index.html.
    if ((res.headers.get('content-type') ?? '').includes('text/html')) throw missing(url, file);
    let text: string;
    try {
      text = await res.text();
    } catch (cause) {
      throw new PuzzleDataError('network', url, `Loading ${url} was interrupted. Try again.`, { cause });
    }
    try {
      return JSON.parse(text);
    } catch (cause) {
      throw new PuzzleDataError('invalid', url, `${url} isn't valid JSON.`, { cause });
    }
  }

  async function loadManifest(): Promise<PuzzleManifest> {
    const url = `${baseUrl}${MANIFEST_FILE}`;
    const data = await getJson(MANIFEST_FILE);
    if (!isRecord(data)) throw new PuzzleDataError('invalid', url, `${url} isn't a puzzle manifest.`);
    if (data.version !== PUZZLE_DATA_VERSION) {
      throw new PuzzleDataError(
        'invalid',
        url,
        `The puzzle data is format version ${String(data.version)}, but this app reads version ${PUZZLE_DATA_VERSION}. Rebuild the puzzle data.`,
      );
    }
    if (!Array.isArray(data.bands) || !data.bands.every(isBand) || data.bands.length === 0) {
      throw new PuzzleDataError('invalid', url, `${url} lists no valid rating bands.`);
    }
    const themes: Record<string, number> = {};
    if (isRecord(data.themes)) {
      for (const [theme, count] of Object.entries(data.themes)) if (typeof count === 'number') themes[theme] = count;
    }
    const bands = [...data.bands].sort((a, b) => a.min - b.min);
    const total = typeof data.total === 'number' ? data.total : bands.reduce((sum, b) => sum + b.count, 0);
    return { ...(data as unknown as PuzzleManifest), bands, themes, total };
  }

  async function loadBand(band: PuzzleBand): Promise<Puzzle[]> {
    const url = `${baseUrl}${band.file}`;
    const data = await getJson(band.file);
    if (!isRecord(data) || data.version !== PUZZLE_DATA_VERSION || !Array.isArray(data.rows)) {
      throw new PuzzleDataError('invalid', url, `${url} isn't a puzzle file this app can read.`);
    }
    // Skip any malformed row rather than losing the whole band.
    return data.rows.filter(isRow).map(decodePuzzle);
  }

  const cached = <T>(get: () => Promise<T>, store: (p: Promise<T> | null) => void): Promise<T> => {
    const promise = get();
    store(promise);
    promise.catch(() => store(null));
    return promise;
  };

  const loader: PuzzleLoader = {
    manifest() {
      if (manifestPromise) return manifestPromise;
      return cached(loadManifest, (p) => {
        manifestPromise = p;
      });
    },
    band(band) {
      const hit = bandPromises.get(band.file);
      if (hit) return hit;
      return cached(
        () => loadBand(band),
        (p) => {
          if (p) bandPromises.set(band.file, p);
          else bandPromises.delete(band.file);
        },
      );
    },
    async range(lo, hi) {
      const manifest = await loader.manifest();
      const bands = await Promise.all(bandsInRange(manifest, lo, hi).map((band) => loader.band(band)));
      return bands.flat();
    },
  };
  return loader;
}

/** The app's loader, reading from public/puzzles/. */
export const puzzleLoader = createPuzzleLoader({ baseUrl: `${import.meta.env.BASE_URL}puzzles/` });
