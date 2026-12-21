import { Link } from 'react-router';

const RANKS = ['E', 'D', 'C', 'B', 'A', 'S'] as const;

/** Placeholder until the floors exist (Phase 3 in ROADMAP.md). */
export default function AscentPage() {
  return (
    <div className="page page--narrow">
      <p className="eyebrow">Ascent</p>
      <h1>The tower is under construction</h1>
      <p className="muted">
        The floors come next. Each floor will be a lesson plus a puzzle gate, every tenth floor a boss, and your rank
        will climb from E to S with your puzzle rating.
      </p>
      <p className="muted">The puzzle trainer is already open, and the rating you earn there sets your rank.</p>
      <Link to="/puzzles" className="btn btn--primary">
        Train puzzles
      </Link>
      <ol className="ranks" aria-label="Ranks">
        {RANKS.map((rank) => (
          <li key={rank} className="ranks__rank">
            {rank}
          </li>
        ))}
      </ol>
    </div>
  );
}
