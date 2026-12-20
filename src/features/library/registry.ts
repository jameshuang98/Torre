import { buildOpening, summarizeOpening, type Opening, type OpeningSource, type OpeningSummary } from './model';

/**
 * Every opening in src/content/openings. Adding a file there is all it takes
 * to add an opening; `npm test` checks each one in full.
 *
 * The catalog only reads headers and the first few moves. Each opening's lines
 * are replayed when its page is opened, so the cost doesn't grow with the size
 * of the Library, and a broken file can only break its own page.
 */
const modules = import.meta.glob<{ default: OpeningSource }>('../../content/openings/*.ts', { eager: true });

export const SOURCES: readonly { file: string; source: OpeningSource }[] = Object.entries(modules).map(
  ([path, m]) => ({ file: path.slice(path.lastIndexOf('/') + 1).replace(/\.ts$/, ''), source: m.default }),
);

const ROLE_ORDER = { play: 0, face: 1 } as const;
const SIDE_ORDER = { white: 0, black: 1 } as const;

function summarizeSafely(source: OpeningSource): OpeningSummary[] {
  try {
    return [summarizeOpening(source)];
  } catch (error) {
    // Keep the rest of the Library usable; `npm test` reports the problem.
    console.error(`Skipping opening "${source.slug}":`, error);
    return [];
  }
}

export const OPENINGS: readonly OpeningSummary[] = SOURCES.flatMap(({ source }) => summarizeSafely(source)).sort(
  (a, b) =>
    ROLE_ORDER[a.role] - ROLE_ORDER[b.role] ||
    SIDE_ORDER[a.side] - SIDE_ORDER[b.side] ||
    a.name.localeCompare(b.name),
);

const SOURCE_BY_SLUG = new Map(SOURCES.map(({ source }) => [source.slug, source]));
const built = new Map<string, Opening>();

/** The full opening with every line parsed. Throws if its PGN is broken (the page's error boundary shows it). */
export function getOpening(slug: string | undefined): Opening | undefined {
  if (!slug) return undefined;
  const cached = built.get(slug);
  if (cached) return cached;
  const source = SOURCE_BY_SLUG.get(slug);
  if (!source) return undefined;
  const opening = buildOpening(source);
  built.set(slug, opening);
  return opening;
}
