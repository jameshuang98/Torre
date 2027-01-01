import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { SITES, type Account, type Game, type Site } from '../../games/model';
import { useBlunderDay } from '../../games/puzzles';
import { fetchGames, ImportError, LATEST, MONTHS } from '../../games/sites';
import { sameAccount, saveImport, useGamesProgress, type SavedGame } from '../../games/store';
import { countOf } from '../../lib/countOf';
import { DueCard } from '../drills/ReviewCard';
import { RidgeLine } from './Ridge';
import { blunderCount, clockWords, dateWords, resultWord } from './words';

function importText({ site, username }: Account, found: number): string {
  const name = SITES[site].name;
  if (found > 0) return `Your latest ${countOf(found, 'game')} from ${name}.`;
  const where = site === 'chesscom' ? ` in the last ${MONTHS} months they played` : '';
  return `${username} has no blitz, rapid or daily games on ${name}${where}.`;
}

type Import = { kind: 'idle' } | { kind: 'loading' } | { kind: 'done'; text: string } | { kind: 'failed'; text: string };

/** Your games from Lichess or Chess.com, and the puzzles your blunders became. */
export default function GamesPage({ load = fetchGames }: { load?: (account: Account) => Promise<Game[]> }) {
  const { account, games } = useGamesProgress();
  const { puzzles, day } = useBlunderDay();
  const [site, setSite] = useState<Site>(account?.site ?? 'lichess');
  const [username, setUsername] = useState(account?.username ?? '');
  const [status, setStatus] = useState<Import>({ kind: 'idle' });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (status.kind === 'loading') return;
    const asked = { site, username: username.trim() };
    setStatus({ kind: 'loading' });
    load(asked).then(
      (found) => {
        saveImport(asked, found);
        setStatus({ kind: 'done', text: importText(asked, found.length) });
      },
      (error: unknown) => setStatus({ kind: 'failed', text: error instanceof ImportError ? error.message : 'Something went wrong. Try again.' }),
    );
  };

  const shown = account ? games.filter((game) => sameAccount(game, account)) : [];
  return (
    <div className="page games">
      <header className="library__header games__header">
        <div>
          <h1>Your games</h1>
          <p className="muted">Your latest {LATEST} blitz, rapid and daily games.</p>
        </div>
        <form className="library__filters" onSubmit={submit}>
          <div className="segmented" role="group" aria-label="Site">
            {(Object.keys(SITES) as Site[]).map((option) => (
              <button
                key={option}
                type="button"
                className={`segmented__option${option === site ? ' is-active' : ''}`}
                aria-pressed={option === site}
                onClick={() => setSite(option)}
              >
                {SITES[option].name}
              </button>
            ))}
          </div>
          <input
            className="input games__name"
            aria-label={`Your ${SITES[site].name} username`}
            placeholder="Username"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={username}
            onChange={(event) => setUsername(event.target.value)}
          />
          <button type="submit" className="btn" disabled={status.kind === 'loading' || username.trim() === ''}>
            {status.kind === 'loading' ? 'Getting them…' : 'Get games'}
          </button>
        </form>
      </header>

      {/* Always there, so screen readers announce what appears in it. */}
      <div role="status">
        {status.kind === 'done' || status.kind === 'failed' ? (
          <p className={`muted games__status${status.kind === 'failed' ? ' games__status--failed' : ''}`}>{status.text}</p>
        ) : null}
      </div>

      {games.some((game) => game.review) ? (
        <DueCard
          title="Your blunders as puzzles"
          day={day}
          what="puzzle"
          empty={puzzles.length === 0 ? 'A blunder becomes a puzzle here when one move was clearly best. None of yours has yet.' : null}
          link={{ to: '/games/puzzles', text: 'Solve them' }}
        />
      ) : null}

      {shown.length > 0 ? (
        <ul className="games__list">
          {shown.map((game) => (
            <GameRow key={game.id} game={game} />
          ))}
        </ul>
      ) : (
        <section className="card games__empty">
          <p>
            Enter your username, and Torre finds the moves that cost you the most. There’s no login: your name goes only to the site
            you pick, and the games are analyzed here in your browser.
          </p>
        </section>
      )}
    </div>
  );
}

function GameRow({ game }: { game: SavedGame }) {
  const { review, opponent, result } = game;
  const tone = result === 'won' ? ' tag--good' : result === 'lost' ? ' tag--bad' : '';
  return (
    <li className="card games__row">
      <span className={`tag${tone}`}>{resultWord(game)}</span>
      <span className="games__who">
        <strong>{opponent}</strong>
        <span className="muted">
          {clockWords(game)}, {dateWords(game)}
        </span>
      </span>
      <span className="games__ridge">{review ? <RidgeLine chances={review.chances} /> : null}</span>
      <span className={`games__count${review ? '' : ' muted'}`}>{review ? blunderCount(review.blunders.length) : 'Not reviewed yet'}</span>
      <Link to={`/games/${game.id}`} className={`btn${review ? ' btn--primary' : ''}`} aria-label={`${review ? 'Open' : 'Review'} the game against ${opponent}`}>
        {review ? 'Open' : 'Review'}
      </Link>
    </li>
  );
}
