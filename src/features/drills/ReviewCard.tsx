import { useId } from 'react';
import { Link } from 'react-router';
import type { DrillDay } from '../../drills/today';
import { useDrillDay } from '../../drills/useDrillDay';
import { comingUp } from './text';

/** The way into opening reviews, at the top of the Library. */
export function ReviewCard() {
  const { positions, day } = useDrillDay();
  return (
    <DueCard
      title="Opening reviews"
      day={day}
      what="position"
      empty={
        positions.length === 0
          ? 'Add an opening to your repertoire, and Torre will quiz you on its moves just before you’d forget them.'
          : null
      }
      link={{ to: '/library/review', text: 'Start review' }}
    />
  );
}

interface DueCardProps<T extends { key: string }> {
  title: string;
  day: DrillDay<T>;
  what: 'position' | 'puzzle';
  /** What to say when there's nothing to review at all yet. */
  empty: string | null;
  link: { to: string; text: string };
}

/** How many reviews wait today, and the button that starts them. */
export function DueCard<T extends { key: string }>({ title, day, what, empty, link }: DueCardProps<T>) {
  const titleId = useId();
  const { due, fresh } = day;
  const left = due.length + fresh.length > 0;
  return (
    <section className="card review-card" aria-labelledby={titleId}>
      <div>
        <h2 id={titleId} className="review-card__title">
          {title}
        </h2>
        {empty ? (
          <p className="muted">{empty}</p>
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
          <p className="muted">Nothing due. {comingUp(day, what)}</p>
        )}
      </div>
      {left ? (
        <Link to={link.to} className="btn btn--primary">
          {link.text}
        </Link>
      ) : null}
    </section>
  );
}
