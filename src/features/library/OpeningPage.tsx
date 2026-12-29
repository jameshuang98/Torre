import { Link, useParams } from 'react-router';
import { masteryOf } from '../../drills/mastery';
import { openingPositions } from '../../drills/positions';
import { useDrillProgress } from '../../drills/store';
import { ROLE_LABEL, STYLE_LABEL, THEORY_LABEL } from '../../openings/model';
import { getOpening } from '../../openings/registry';
import { useRepertoire } from '../../openings/repertoire';
import { MasteryTrack } from './MasteryTrack';
import { OpeningStudy } from './OpeningStudy';

export default function OpeningPage() {
  const { slug } = useParams();
  const repertoire = useRepertoire();
  const drills = useDrillProgress();
  const opening = getOpening(slug);

  if (!opening) {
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

  const inRepertoire = repertoire.has(opening.slug);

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

      <OpeningStudy opening={opening} />
    </div>
  );
}
