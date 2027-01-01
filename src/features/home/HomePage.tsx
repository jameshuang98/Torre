import { Link } from 'react-router';

const MODES = [
  {
    to: '/ascent',
    name: 'Ascent',
    status: 'Open',
    text: 'Climb the tower one floor at a time. Each floor is a lesson, then puzzles, opening lines or endgames you must pass to open the next one.',
  },
  {
    to: '/puzzles',
    name: 'Puzzles',
    status: 'Open',
    text: 'Rated tactics from the Lichess puzzle database, picked near your level. Your rating sets your rank, from E to S.',
  },
  {
    to: '/library',
    name: 'Library',
    status: 'Open',
    text: 'Browse openings at your own pace. Step through each line with the reason behind every move, then get quizzed on the ones you play.',
  },
  {
    to: '/board',
    name: 'Board',
    status: 'Open',
    text: 'A free board. Play both sides, step through the game, copy the PGN or FEN.',
  },
];

export default function HomePage() {
  return (
    <div className="page home">
      <section className="hero">
        <p className="eyebrow">Chess training</p>
        <h1 className="hero__title">Torre</h1>
        <p className="hero__lede">Climb the tower. Understand your openings.</p>
      </section>

      <section className="cards" aria-label="Modes">
        {MODES.map((mode) => (
          <Link key={mode.to} to={mode.to} className="card card--link">
            <div className="card__head">
              <h2 className="card__title">{mode.name}</h2>
              <span className="tag">{mode.status}</span>
            </div>
            <p className="card__text">{mode.text}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}
