import { useMemo, useRef, useState, type RefObject } from 'react';
import { Link, useParams } from 'react-router';
import { DEFAULT_POSITION } from '../../chess/game';
import { MARK_COLORS } from '../../chess/annotations';
import { moveLabel, type LineMove } from '../../chess/pgn';
import { buildSquareStyles, MARK } from '../../chess/squareStyles';
import { Board } from '../../components/Board';
import { Meter } from '../../components/Meter';
import { BLUNDER, isPuzzle } from '../../games/chances';
import { explain } from '../../games/explain';
import { gameMoves, SITES, type Blunder, type GameReview } from '../../games/model';
import { useGamesProgress, type SavedGame } from '../../games/store';
import { useReview } from '../../games/useReview';
import { useArrivalFocus } from '../../lib/useArrivalFocus';
import { Reasons } from './Reasons';
import { Ridge } from './Ridge';
import { blunderCount, clockWords, dateWords, headline } from './words';

/** One of your games: analyzed the first time you open it, and its blunders after that. */
export default function GamePage() {
  const { id } = useParams();
  const { games } = useGamesProgress();
  const game = games.find((g) => g.id === id);
  if (!game) {
    return (
      <div className="page page--narrow">
        <h1>No such game</h1>
        <p className="muted">It isn’t among the games saved in this browser.</p>
        <Link to="/games" className="btn">
          Your games
        </Link>
      </div>
    );
  }
  return <OneGame key={game.id} game={game} />;
}

function OneGame({ game }: { game: SavedGame }) {
  const [watched] = useState(!game.review);
  return (
    <div className="page game">
      {game.review ? <Reviewed game={game} review={game.review} arrived={watched} /> : <Reviewing game={game} />}
      <p className="hint puzzles__credit">Winning chances are an estimate: Stockfish’s score, turned into a percentage the way Lichess does it.</p>
    </div>
  );
}

/** The moves, and a name for each position: "Start", "1. e4", "1... e5". */
function useMoves(game: SavedGame): { moves: readonly LineMove[]; names: string[] } {
  return useMemo(() => {
    const moves = gameMoves(game);
    return { moves, names: ['Start', ...moves.map(moveLabel)] };
  }, [game]);
}

function Header({ game }: { game: SavedGame }) {
  return (
    <div className="trail__head">
      <h1 className="trail__title">{headline(game)}</h1>
      <p className="muted">
        {clockWords(game)}, {dateWords(game)}
      </p>
    </div>
  );
}

const orientation = ({ you }: SavedGame) => (you === 'w' ? 'white' : 'black');

/** The board follows the engine through the game while the ridge grows. */
function Reviewing({ game }: { game: SavedGame }) {
  const { moves, names } = useMoves(game);
  const { chances, total, failure, retry } = useReview(game);
  const at = Math.max(0, chances.length - 1);
  const closer = total > 0 && chances.length === total;
  return (
    <>
      <section className="card trail" aria-label="The game">
        <Header game={game} />
        <Ridge chances={chances} total={moves.length + 1} names={names} />
      </section>
      <div className="study">
        <section className="study__board game__board" aria-label="Chessboard">
          <Board id="game" fen={at === 0 ? DEFAULT_POSITION : moves[at - 1]!.fenAfter} orientation={orientation(game)} />
        </section>
        <aside className="study__panel panel">
          {failure ? (
            <div className="panel__header" role="alert">
              <p className="eyebrow">Review stopped</p>
              <h2 className="panel__subtitle">Stockfish couldn’t finish</h2>
              <p className="practice-detail practice-detail--bad">{failure}</p>
            </div>
          ) : (
            <div className="panel__header">
              <p className="eyebrow">Reviewing</p>
              <h2 className="panel__subtitle" role="status">
                {closer ? 'A closer look at your mistakes' : 'Stockfish is reading your game'}
              </h2>
              <p className="practice-detail">{total === 0 ? 'Starting the engine…' : closer ? 'Nearly done.' : names[at]}</p>
            </div>
          )}
          {failure ? null : <Meter value={total === 0 ? 0 : chances.length / total} />}
          <div className="panel__actions">
            {failure ? (
              <button type="button" className="btn btn--primary" onClick={retry}>
                Try again
              </button>
            ) : null}
            <Link to="/games" className="btn">
              Back to your games
            </Link>
          </div>
          {failure ? null : <p className="hint">This happens once per game. If you leave before it’s done, it starts over next time.</p>}
        </aside>
      </div>
    </>
  );
}

interface ReviewedProps {
  game: SavedGame;
  review: GameReview;
  /** You watched the review being made, so its result takes the focus. */
  arrived: boolean;
}

function Reviewed({ game, review, arrived }: ReviewedProps) {
  const { moves, names } = useMoves(game);
  const { chances, blunders } = review;
  const [active, setActive] = useState(0);
  const [moved, setMoved] = useState(arrived);
  const boardRef = useRef<HTMLElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const blunder = blunders[active];

  const show = (n: number) => {
    setActive(n);
    setMoved(true);
  };

  return (
    <>
      <section className="card trail" aria-label="The game">
        <Header game={game} />
        <Ridge chances={chances} names={names} flags={blunders.map(({ ply }) => ({ at: ply, label: names[ply + 1]! }))} active={active} onPick={show} />
      </section>
      <div className="study">
        <section className="study__board game__board" aria-label="Chessboard" ref={boardRef}>
          {blunder ? (
            <BlunderBoard game={game} blunder={blunder} moves={moves} />
          ) : (
            <Board id="game" fen={moves.at(-1)?.fenAfter ?? DEFAULT_POSITION} orientation={orientation(game)} />
          )}
        </section>
        <aside className="study__panel panel">
          {blunder ? (
            <BlunderPanel
              key={active}
              game={game}
              blunder={blunder}
              place={`Blunder ${active + 1} of ${blunders.length}`}
              onNext={active + 1 < blunders.length ? () => show(active + 1) : null}
              arrived={moved}
              headingRef={headingRef}
              boardRef={boardRef}
            />
          ) : (
            <CleanPanel game={game} arrived={arrived} headingRef={headingRef} boardRef={boardRef} />
          )}
        </aside>
      </div>
    </>
  );
}

interface PanelProps {
  game: SavedGame;
  /** You were on this page before what the panel shows. */
  arrived: boolean;
  headingRef: RefObject<HTMLHeadingElement | null>;
  boardRef: RefObject<HTMLElement | null>;
}

function CleanPanel({ game, arrived, headingRef, boardRef }: PanelProps) {
  useArrivalFocus(arrived, headingRef, boardRef);
  return (
    <>
      <div className="panel__header">
        <p className="eyebrow">{blunderCount(0)}</p>
        <h2 className="panel__subtitle game__move" ref={headingRef} tabIndex={-1}>
          You kept your head
        </h2>
        <p className="practice-detail practice-detail--good">No move of yours cost {BLUNDER} points of winning chances or more.</p>
      </div>
      <div className="panel__actions">
        <Link to="/games" className="btn btn--primary">
          Back to your games
        </Link>
        <SiteLink game={game} />
      </div>
    </>
  );
}

function SiteLink({ game }: { game: SavedGame }) {
  return (
    <a className="btn btn--ghost" href={game.url} target="_blank" rel="noreferrer">
      View on {SITES[game.site].name} ↗
    </a>
  );
}

/** The position before your move, with your move in red and the better one in green. */
function BlunderBoard({ game, blunder, moves }: { game: SavedGame; blunder: Blunder; moves: readonly LineMove[] }) {
  const { fen, played, best, ply } = blunder;
  const before = moves[ply - 1];
  const arrow = (uci: string, color: string) => ({ startSquare: uci.slice(0, 2), endSquare: uci.slice(2, 4), color });
  const marks = before ? [before.from, before.to].map((square) => ({ square, layer: MARK.lastMove })) : [];
  return (
    <Board
      id="game"
      fen={fen}
      orientation={orientation(game)}
      arrows={[arrow(played, MARK_COLORS.R.arrow), arrow(best[0]!, MARK_COLORS.G.arrow)]}
      squareStyles={buildSquareStyles(marks)}
    />
  );
}

interface BlunderPanelProps extends PanelProps {
  blunder: Blunder;
  /** "Blunder 2 of 3" */
  place: string;
  /** Null at the last one. */
  onNext: (() => void) | null;
}

function BlunderPanel({ game, blunder, place, onNext, arrived, headingRef, boardRef }: BlunderPanelProps) {
  const reasons = useMemo(() => explain(blunder), [blunder]);
  useArrivalFocus(arrived, headingRef, boardRef);
  return (
    <>
      <div className="panel__header">
        <p className="eyebrow">{place}</p>
        <h2 className="panel__subtitle game__move" ref={headingRef} tabIndex={-1}>
          You played {reasons.yours}
        </h2>
        <p className="practice-detail practice-detail--bad">
          Your winning chances fell from {blunder.from}% to {blunder.to}%.
        </p>
      </div>
      <div className="panel__actions">
        {onNext ? (
          <button type="button" className="btn btn--primary" onClick={onNext}>
            Next blunder
          </button>
        ) : (
          <Link to="/games" className="btn btn--primary">
            Back to your games
          </Link>
        )}
        <SiteLink game={game} />
      </div>
      <Reasons {...reasons} />
      <p className="hint">
        Your move is the red arrow, and the better one is green.{' '}
        {isPuzzle(blunder) ? 'It’s one of your puzzles.' : 'It isn’t a puzzle, because another move was nearly as good.'}
      </p>
    </>
  );
}
