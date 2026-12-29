import { useEffect, useRef } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { formatMoves } from '../../chess/pgn';
import { masteryOf } from '../../drills/mastery';
import { openingPositions } from '../../drills/positions';
import { markSeen, useDrillProgress } from '../../drills/store';
import { LineViewer } from './LineViewer';
import { MasteryTrack } from './MasteryTrack';
import {
  displayLineName,
  KIND_LABEL,
  ROLE_LABEL,
  STYLE_LABEL,
  THEORY_LABEL,
  type Opening,
  type OpeningLine,
} from '../../openings/model';
import { getOpening } from '../../openings/registry';
import { useRepertoire } from '../../openings/repertoire';

const TRAP_PREVIEW_PLIES = 8;

export default function OpeningPage() {
  const { slug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const repertoire = useRepertoire();
  const drills = useDrillProgress();
  const viewerRef = useRef<HTMLElement | null>(null);
  const opening = getOpening(slug);

  const lineId = searchParams.get('line');
  const line = opening?.lines.find((l) => l.id === lineId) ?? opening?.lines[0];
  const unknownLine = lineId !== null && line?.id !== lineId;

  // A stale or mistyped ?line= falls back to the main line; drop it from the address too.
  useEffect(() => {
    if (unknownLine) setSearchParams({}, { replace: true });
  }, [unknownLine, setSearchParams]);

  const known = opening?.slug;
  useEffect(() => {
    if (known) markSeen(known);
  }, [known]);

  if (!opening || !line) {
    return (
      <div className="page page--narrow">
        <h1>Opening not found</h1>
        <p className="muted">There is no opening called “{slug}” in the Library.</p>
        <Link to="/library" className="btn">
          Back to the Library
        </Link>
      </div>
    );
  }

  const selectLine = (target: OpeningLine, reveal = false) => {
    setSearchParams(target.id === opening.lines[0]!.id ? {} : { line: target.id }, { replace: true });
    if (reveal) {
      viewerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      viewerRef.current?.focus({ preventScroll: true });
    }
  };
  const inRepertoire = repertoire.has(opening.slug);
  const traps = opening.lines.filter((l) => l.kind === 'trap');

  return (
    <div className="page opening">
      <Link to="/library" className="backlink">
        ← Library
      </Link>

      <header className="opening__header">
        <div>
          <h1 className="opening__title">{opening.name}</h1>
          <p className="opening__moves">{opening.keyMoves}</p>
          <div className="tags">
            <span className="tag tag--accent">{ROLE_LABEL[opening.role]}</span>
            <span className="tag">As {opening.side === 'white' ? 'White' : 'Black'}</span>
            {opening.style.map((s) => (
              <span key={s} className="tag">
                {STYLE_LABEL[s]}
              </span>
            ))}
            <span className="tag">{THEORY_LABEL[opening.theory]}</span>
            <span className="tag">ECO {opening.eco}</span>
          </div>
        </div>
        <button
          type="button"
          className={`btn ${inRepertoire ? '' : 'btn--primary'}`}
          aria-pressed={inRepertoire}
          onClick={() => repertoire.toggle(opening.slug)}
        >
          {inRepertoire ? '✓ In your repertoire' : '+ Add to repertoire'}
        </button>
      </header>

      <p className="opening__summary">{opening.summary}</p>

      <MasteryTrack
        mastery={masteryOf(opening.slug, openingPositions(opening.slug), drills, inRepertoire)}
        inRepertoire={inRepertoire}
      />

      <section ref={viewerRef} className="opening__viewer" tabIndex={-1} aria-label={`${displayLineName(line.name)} line`}>
        <nav className="linetabs" aria-label="Lines">
          {opening.lines.map((l) => (
            <button
              key={l.id}
              type="button"
              className={`linetab${l.id === line.id ? ' is-active' : ''}`}
              aria-current={l.id === line.id ? 'true' : undefined}
              onClick={() => selectLine(l)}
            >
              <span className={`linetab__kind linetab__kind--${l.kind}`}>{KIND_LABEL[l.kind]}</span>
              <span className="linetab__name">{displayLineName(l.name)}</span>
            </button>
          ))}
        </nav>

        <LineViewer key={`${opening.slug}/${line.id}`} opening={opening} line={line} />
      </section>

      <OpeningGuide opening={opening} traps={traps} onShowTrap={(t) => selectLine(t, true)} />
    </div>
  );
}

function OpeningGuide({
  opening,
  traps,
  onShowTrap,
}: {
  opening: Opening;
  traps: OpeningLine[];
  onShowTrap: (trap: OpeningLine) => void;
}) {
  const yours = opening.side;
  const theirs = yours === 'white' ? 'black' : 'white';
  const name = (side: 'white' | 'black') => (side === 'white' ? 'White' : 'Black');

  return (
    <section className="guide" aria-label="How to play it">
      <div className="guide__card card">
        <h2 className="guide__title">Your plan as {name(yours)}</h2>
        <ul className="guide__list">
          {opening.ideas[yours].map((idea, i) => (
            <li key={i}>{idea}</li>
          ))}
        </ul>
      </div>
      <div className="guide__card card">
        <h2 className="guide__title">What {name(theirs)} wants</h2>
        <ul className="guide__list">
          {opening.ideas[theirs].map((idea, i) => (
            <li key={i}>{idea}</li>
          ))}
        </ul>
      </div>
      <div className="guide__card card">
        <h2 className="guide__title">Pawn structure</h2>
        <p className="muted">{opening.structure}</p>
      </div>
      {traps.length > 0 ? (
        <div className="guide__card card">
          <h2 className="guide__title">Traps</h2>
          <ul className="traps">
            {traps.map((trap) => {
              const yoursToSet = trap.trapSetBy === yours;
              const preview = trap.parsed.moves.slice(0, TRAP_PREVIEW_PLIES);
              const more = trap.parsed.moves.length > TRAP_PREVIEW_PLIES;
              return (
                <li key={trap.id} className="traps__item">
                  <div>
                    <p className="traps__name">{displayLineName(trap.name)}</p>
                    <p className="traps__meta">
                      <span className={`tag ${yoursToSet ? 'tag--good' : 'tag--bad'}`}>
                        {yoursToSet ? 'You set it' : 'Watch out'}
                      </span>
                      <span className="traps__moves">
                        {formatMoves(preview)}
                        {more ? ' …' : ''}
                      </span>
                    </p>
                  </div>
                  <button type="button" className="btn btn--small" onClick={() => onShowTrap(trap)}>
                    Show me
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
