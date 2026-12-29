import { Link } from 'react-router';
import { useDrillDay } from '../../drills/useDrillDay';
import { comingUp } from './text';

/** The way into opening reviews, at the top of the Library. */
export function ReviewCard() {
  const { positions, day } = useDrillDay();
  const { due, fresh } = day;
  const left = due.length + fresh.length > 0;
  return (
    <section className="card review-card" aria-labelledby="review-card-title">
      <div>
        <h2 id="review-card-title" className="review-card__title">
          Opening reviews
        </h2>
        {positions.length === 0 ? (
          <p className="muted">Add an opening to your repertoire, and Torre will quiz you on its moves just before you’d forget them.</p>
        ) : left ? (
          <p className="review-card__counts">
            {due.length > 0 ? (
              <>
                <strong>{due.length}</strong> due
              </>
            ) : null}
            {due.length > 0 && fresh.length > 0 ? ', ' : null}
            {fresh.length > 0 ? (
              <>
                <strong>{fresh.length}</strong> new
              </>
            ) : null}
          </p>
        ) : (
          <p className="muted">Nothing due. {comingUp(day)}</p>
        )}
      </div>
      {left ? (
        <Link to="/library/review" className="btn btn--primary">
          Start review
        </Link>
      ) : null}
    </section>
  );
}
