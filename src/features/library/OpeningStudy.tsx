import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { formatMoves } from '../../chess/pgn';
import { markSeen } from '../../drills/store';
import { displayLineName, KIND_LABEL, type Opening, type OpeningLine } from '../../openings/model';
import { LineViewer } from './LineViewer';

const TRAP_PREVIEW_PLIES = 8;

/** An opening's notes: its lines on the board, one tab each, then the plans, the pawn structure and the traps. */
export function OpeningStudy({ opening }: { opening: Opening }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const viewerRef = useRef<HTMLElement | null>(null);

  const lineId = searchParams.get('line');
  const line = opening.lines.find((l) => l.id === lineId) ?? opening.lines[0]!;
  const unknownLine = lineId !== null && line.id !== lineId;

  // A stale or mistyped ?line= falls back to the main line; drop it from the address too.
  useEffect(() => {
    if (unknownLine) setSearchParams({}, { replace: true });
  }, [unknownLine, setSearchParams]);

  useEffect(() => markSeen(opening.slug), [opening.slug]);

  const selectLine = (target: OpeningLine, reveal = false) => {
    setSearchParams(target.id === opening.lines[0]!.id ? {} : { line: target.id }, { replace: true });
    if (reveal) {
      viewerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      viewerRef.current?.focus({ preventScroll: true });
    }
  };
  const traps = opening.lines.filter((l) => l.kind === 'trap');

  return (
    <>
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
    </>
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
