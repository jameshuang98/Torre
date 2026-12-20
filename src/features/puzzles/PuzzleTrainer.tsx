import { useId, useMemo, type ReactNode } from 'react';
import { Chess } from 'chess.js';
import type { Arrow } from 'react-chessboard';
import { Board } from '../../components/Board';
import { MoveList, type MoveListItem } from '../../components/MoveList';
import { NavControls } from '../../components/NavControls';
import { PromotionPicker } from '../../components/PromotionPicker';
import { checkedKingSquare, colorName } from '../../chess/game';
import { buildSquareStyles, MARK, type SquareMark } from '../../chess/squareStyles';
import { useMoveInput } from '../../chess/useMoveInput';
import type { PuzzleLine, PuzzlePly } from '../../puzzles/line';
import { formatRatingChange } from '../../puzzles/rating';
import type { Attempt } from '../../puzzles/store';
import { lichessUrl } from '../../puzzles/types';
import { usePuzzleSession, type PuzzleResult, type PuzzleSession } from '../../puzzles/usePuzzleSession';
import { themeName } from './themes';

const HINT_RING = 'rgba(212, 162, 76, 0.95)';
const SOLVED_RING = 'rgba(111, 191, 115, 0.95)';
const SOLUTION_ARROW = 'rgba(111, 191, 115, 0.85)';

function plyLabel(ply: PuzzlePly): string {
  return `${ply.moveNumber}${ply.color === 'w' ? '.' : '...'} ${ply.san}`;
}

interface PuzzleTrainerProps {
  line: PuzzleLine;
  /** The saved attempt, once the rated result is in. */
  attempt: Attempt | null;
  onResult: (result: PuzzleResult) => void;
  onNext: () => void;
  /** True while the next puzzle is loading. The board takes no moves meanwhile, so a puzzle you've started is never swapped out. */
  loadingNext: boolean;
  /** You've tried every puzzle near your rating (with this theme) recently, so this one is a repeat. */
  repeat?: boolean;
  /** The filters, given whether the puzzle is under way (then changes wait for the next one). */
  renderControls: (touched: boolean) => ReactNode;
}

/** One puzzle on the board, with its status and actions. Give it a `key` per puzzle. */
export function PuzzleTrainer({ line, attempt, onResult, onNext, loadingNext, repeat = false, renderControls }: PuzzleTrainerProps) {
  const session = usePuzzleSession(line, { onResult });
  const input = useMoveInput({ fen: session.fen, enabled: session.yourTurn && !loadingNext, onMove: session.playMove });
  const checkSquare = useMemo(() => checkedKingSquare(new Chess(session.fen)), [session.fen]);
  const { lastPly, feedback, mode } = session;
  const solution = mode === 'solution';

  const marks: SquareMark[] = [];
  if (lastPly) marks.push({ square: lastPly.move.from, layer: MARK.lastMove }, { square: lastPly.move.to, layer: MARK.lastMove });
  if (checkSquare) marks.push({ square: checkSquare, layer: MARK.check });
  if (feedback?.kind === 'wrong') marks.push({ square: feedback.square, layer: MARK.wrong });
  if (feedback?.kind === 'solved' && lastPly) marks.push({ square: lastPly.move.to, ring: SOLVED_RING });
  if (session.hintSquare) marks.push({ square: session.hintSquare, ring: HINT_RING });
  marks.push(...input.marks);

  const next = session.solutionNext;
  const arrows: Arrow[] = next ? [{ startSquare: next.move.from, endSquare: next.move.to, color: SOLUTION_ARROW }] : [];

  // The result (rating change, puzzle rating, themes) shows once the rated attempt is over,
  // since the themes would give hints. After a hint, that's when you finish or move on.
  const over = session.outcome !== null && (session.ended || mode !== 'rated');

  return (
    <div className={`study puzzle${solution ? ' puzzle--solution' : ''}`}>
      <section className="study__board" aria-label="Chessboard">
        <Board
          id="puzzle"
          fen={session.fen}
          orientation={session.you === 'w' ? 'white' : 'black'}
          arrows={arrows}
          squareStyles={buildSquareStyles(marks)}
          canDragPiece={input.canDragPiece}
          onPieceDrag={input.onPieceDrag}
          onPieceDrop={input.onPieceDrop}
          onSquareClick={input.onSquareClick}
          overlay={
            input.pendingPromotion ? (
              <PromotionPicker color={input.turn} onPick={input.choosePromotion} onCancel={input.cancelPromotion} />
            ) : null
          }
        />
        {solution ? <NavControls cursor={session.cursor} length={session.length} onGoTo={session.goTo} keyboard /> : null}
      </section>

      <aside className="study__panel panel">
        <PuzzleStatus session={session} />
        {repeat && !over ? (
          <p className="hint puzzle__repeat">
            You’ve tried every puzzle near your rating here recently, so this one comes round again.
          </p>
        ) : null}
        {over && attempt ? <PuzzleOutcomeDetails session={session} attempt={attempt} /> : null}
        <PuzzleActions session={session} onNext={onNext} loadingNext={loadingNext} />
        {solution ? (
          <MoveList
            moves={line.plies.map((p): MoveListItem => ({ san: p.san, color: p.color, moveNumber: p.moveNumber }))}
            cursor={session.cursor}
            onSelect={session.goTo}
          />
        ) : null}
        {renderControls(session.touched)}
      </aside>
    </div>
  );
}

function PuzzleStatus({ session }: { session: PuzzleSession }) {
  const { you, mode, feedback, lastPly, outcome } = session;
  const them = you === 'w' ? 'b' : 'w';
  const find = `Find the best move for ${colorName(you)}`;
  let title = find;
  let detail: string | null = null;
  let tone: 'neutral' | 'good' | 'bad' = 'neutral';

  if (mode === 'solution') {
    const next = session.solutionNext;
    title = next ? `Next: ${plyLabel(next)}` : 'End of the solution';
    detail = next ? 'The arrow shows it. Step through with the buttons or ← →.' : 'That’s the whole line.';
  } else if (session.ended && feedback?.kind === 'wrong') {
    title = 'Not the move';
    detail = `${feedback.san} isn’t the solution. Retry it, or view the solution.`;
    tone = 'bad';
  } else if (session.ended) {
    if (mode === 'practice') {
      title = 'Solved';
      detail = 'Practice run, so your rating is unchanged.';
      tone = 'good';
    } else if (outcome?.solved) {
      title = 'Solved!';
      detail =
        feedback?.kind === 'solved' && feedback.alternative
          ? 'Checkmate. Not the stored solution, but mate is mate.'
          : 'Well found.';
      tone = 'good';
    } else {
      title = 'Solved, with a hint';
      detail = 'A hint counts as a miss, so this one is rated as failed.';
    }
  } else if (feedback?.kind === 'correct') {
    title = 'Correct!';
    detail = 'Keep going.';
    tone = 'good';
  } else if (session.opponentToMove) {
    detail = `${colorName(them)} moves first…`;
  } else if (feedback?.kind === 'wrong') {
    detail = `${feedback.san} isn’t it. Try again.`;
    tone = 'bad';
  } else if (session.hintSquare) {
    detail = `Hint: move the highlighted piece.${mode === 'rated' ? ' This puzzle now counts as a miss.' : ''}`;
  } else if (lastPly && lastPly.color === them) {
    detail = `${colorName(them)} played ${plyLabel(lastPly)}.`;
  }

  const eyebrow = mode === 'rated' ? 'Rated puzzle' : mode === 'practice' ? 'Practice (unrated)' : 'Solution';
  return (
    <div className="panel__header" role="status">
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="panel__subtitle">{title}</h2>
      {detail ? <p className={`practice-detail practice-detail--${tone}`}>{detail}</p> : null}
    </div>
  );
}

function PuzzleOutcomeDetails({ session, attempt }: { session: PuzzleSession; attempt: Attempt }) {
  const change = formatRatingChange(attempt.ratingBefore, attempt.ratingAfter);
  const direction = change.startsWith('+') ? 'up' : change.startsWith('±') ? 'same' : 'down';
  const { puzzle } = session.line;
  return (
    <div className="puzzle-outcome">
      <dl className="puzzle-outcome__numbers">
        <div>
          <dt>Your rating</dt>
          <dd>
            {Math.round(attempt.ratingAfter)}{' '}
            <span className={`rating-change rating-change--${direction}`}>{change}</span>
          </dd>
        </div>
        <div>
          <dt>Puzzle rating</dt>
          <dd>{puzzle.rating}</dd>
        </div>
      </dl>
      {puzzle.themes.length > 0 ? (
        <ul className="tags puzzle-outcome__themes" aria-label="Themes">
          {puzzle.themes.map((t) => (
            <li key={t} className="tag">
              {themeName(t)}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

interface PuzzleActionsProps {
  session: PuzzleSession;
  onNext: () => void;
  loadingNext: boolean;
}

function PuzzleActions({ session, onNext, loadingNext }: PuzzleActionsProps) {
  const { mode, ended, outcome } = session;
  const settled = outcome !== null;
  const running = !ended && mode !== 'solution';
  const hintId = useId();
  const warnHint = running && mode === 'rated' && !settled;
  return (
    <>
      <div className="panel__actions">
        {settled ? (
          <button type="button" className="btn btn--primary" onClick={onNext} disabled={loadingNext}>
            {loadingNext ? 'Loading…' : 'Next puzzle'}
          </button>
        ) : null}
        {running ? (
          <button
            type="button"
            className="btn"
            onClick={session.showHint}
            disabled={!session.yourTurn || session.hintSquare !== null || loadingNext}
            aria-describedby={warnHint ? hintId : undefined}
          >
            Hint
          </button>
        ) : null}
        {settled && !running ? (
          <button type="button" className="btn" onClick={session.retry}>
            Retry
          </button>
        ) : null}
        {settled && mode !== 'solution' ? (
          <button type="button" className="btn" onClick={session.viewSolution}>
            View solution
          </button>
        ) : null}
        {settled && !running ? (
          <a className="btn btn--ghost" href={lichessUrl(session.line.puzzle.id)} target="_blank" rel="noreferrer">
            View on Lichess ↗
          </a>
        ) : null}
      </div>
      {warnHint ? (
        <p id={hintId} className="hint puzzle__hint-note">
          A hint shows which piece to move, but the puzzle then counts as a miss.
        </p>
      ) : null}
    </>
  );
}
