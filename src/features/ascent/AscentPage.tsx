const RANKS = ['E', 'D', 'C', 'B', 'A', 'S'] as const;

/** Placeholder until the puzzle trainer and floors exist (see ROADMAP.md). */
export default function AscentPage() {
  return (
    <div className="page page--narrow">
      <p className="eyebrow">Ascent</p>
      <h1>The tower is under construction</h1>
      <p className="muted">
        Floor 1 opens once the puzzle trainer is built. Each floor will be a lesson plus a puzzle gate, every tenth floor
        a boss, and your rank will climb from E to S with your puzzle rating.
      </p>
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
