import { Link, useSearchParams } from 'react-router';
import { LEVEL_LABEL, masteryOf, type Level } from '../../drills/mastery';
import { openingPositions } from '../../drills/positions';
import { useDrillProgress, type DrillProgress } from '../../drills/store';
import { displayLineName, ROLE_LABEL, STYLE_LABEL, THEORY_LABEL, type OpeningSummary, type Role, type Side } from '../../openings/model';
import { OPENINGS } from '../../openings/registry';
import { useRepertoire } from '../../openings/repertoire';
import { ReviewCard } from '../drills/ReviewCard';

type SideFilter = 'all' | Side;

const GROUPS: { role: Role; title: string; text: string }[] = [
  { role: 'play', title: 'Openings to play', text: 'Learn these in depth: the moves, the plans and the traps.' },
  { role: 'face', title: 'Openings you’ll face', text: 'What opponents throw at you, and a simple answer to each.' },
];

const SIDE_FILTERS: { value: SideFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'white', label: 'As White' },
  { value: 'black', label: 'As Black' },
];

/**
 * Lowercase, with apostrophes, dots, hyphens and spaces removed, so
 * "queens gambit", "Queen's Gambit" and "Queen’s Gambit" all match,
 * as do "caro kann" / "Caro-Kann" and "1.e4" / "1. e4".
 */
export function normalizeSearch(text: string): string {
  return text.toLowerCase().replace(/[’'`.\-\s]/g, '');
}

/** Only openings you've opened are replayed, so the page stays quick as the Library grows. */
function levelOf(slug: string, drills: DrillProgress, inRepertoire: boolean): Level | null {
  if (!inRepertoire && !drills.openings[slug]) return null;
  return masteryOf(slug, openingPositions(slug), drills, inRepertoire).level;
}

function matches(opening: OpeningSummary, query: string): boolean {
  const q = normalizeSearch(query);
  if (!q) return true;
  return [opening.name, opening.eco, opening.keyMoves, ...opening.lineInfo.map((l) => l.name)].some((text) =>
    normalizeSearch(text).includes(q),
  );
}

export default function LibraryPage() {
  // Filters live in the address, so they're still there when you come back from an opening.
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const sideParam = params.get('side');
  const side: SideFilter = sideParam === 'white' || sideParam === 'black' ? sideParam : 'all';
  const repertoire = useRepertoire();
  const drills = useDrillProgress();

  const update = (key: 'q' | 'side', value: string) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value && value !== 'all') next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  };

  const visible = OPENINGS.filter((o) => (side === 'all' || o.side === side) && matches(o, query));

  return (
    <div className="page">
      <header className="library__header">
        <div>
          <p className="eyebrow">Library</p>
          <h1>Openings</h1>
          <p className="muted">
            Browse freely. Every opening has its main line, variations and traps, with the reason behind each move.
          </p>
        </div>
        <div className="library__filters">
          <input
            type="search"
            className="input"
            placeholder="Search by name, ECO or moves"
            aria-label="Search openings"
            value={query}
            onChange={(e) => update('q', e.target.value)}
          />
          <div className="segmented" role="group" aria-label="Filter by side">
            {SIDE_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                className={`segmented__option${side === f.value ? ' is-active' : ''}`}
                aria-pressed={side === f.value}
                onClick={() => update('side', f.value)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <ReviewCard />

      {visible.length === 0 ? <p className="muted">No openings match that search.</p> : null}

      {GROUPS.map((group) => {
        const openings = visible.filter((o) => o.role === group.role);
        if (openings.length === 0) return null;
        return (
          <section key={group.role} className="library__group" aria-labelledby={`group-${group.role}`}>
            <h2 id={`group-${group.role}`} className="library__group-title">
              {group.title}
            </h2>
            <p className="muted">{group.text}</p>
            <div className="cards">
              {openings.map((opening) => {
                const inRepertoire = repertoire.has(opening.slug);
                const level = levelOf(opening.slug, drills, inRepertoire);
                return <OpeningCard key={opening.slug} opening={opening} inRepertoire={inRepertoire} level={level} />;
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

interface OpeningCardProps {
  opening: OpeningSummary;
  inRepertoire: boolean;
  level: Level | null;
}

function OpeningCard({ opening, inRepertoire, level }: OpeningCardProps) {
  const traps = opening.lineInfo.filter((l) => l.kind === 'trap');
  const lines = opening.lineInfo.length - traps.length;
  return (
    <Link to={`/library/${opening.slug}`} className="card card--link opening-card">
      <div className="card__head">
        <h3 className="card__title">{opening.name}</h3>
        {inRepertoire ? <span className="tag tag--accent">In repertoire</span> : null}
      </div>
      <p className="opening-card__moves">{opening.keyMoves}</p>
      <p className="card__text opening-card__summary">{opening.summary}</p>
      <div className="tags">
        {level ? <span className="tag tag--good">{LEVEL_LABEL[level]}</span> : null}
        <span className="tag">{ROLE_LABEL[opening.role]}</span>
        <span className="tag">As {opening.side === 'white' ? 'White' : 'Black'}</span>
        {opening.style.map((s) => (
          <span key={s} className="tag">
            {STYLE_LABEL[s]}
          </span>
        ))}
        <span className="tag">{THEORY_LABEL[opening.theory]}</span>
      </div>
      <p className="opening-card__count">
        {lines} {lines === 1 ? 'line' : 'lines'}
        {traps.length > 0 ? ` · ${traps.map((t) => displayLineName(t.name)).join(', ')}` : ''}
      </p>
    </Link>
  );
}
