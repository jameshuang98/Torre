import { useMemo, useRef } from 'react';
import { Chess } from 'chess.js';
import { checkedKingSquare, colorName, type MoveInput } from '../../chess/game';
import { moveLabel, type LineMove } from '../../chess/pgn';
import { buildSquareStyles, MARK, noteArrows, noteMarks, type SquareMark } from '../../chess/squareStyles';
import { useMoveInput } from '../../chess/useMoveInput';
import { Board } from '../../components/Board';
import { MoveList } from '../../components/MoveList';
import { PromotionPicker } from '../../components/PromotionPicker';
import { reviewLine, type Answer, type Position } from '../../drills/positions';
import type { Review } from '../../drills/schedule';
import { useArrivalFocus } from '../../lib/useArrivalFocus';
import { useReady } from '../../lib/useReady';
import { useLineSession } from '../../openings/useLineSession';
import { inDays } from './text';

interface ReviewBoardProps {
  position: Position;
  /** The saved result, once you've had one. */
  review: Review | null;
  /** Called for every move, right or wrong, and for a hint. Only the first one counts. */
  onResult: (right: boolean) => void;
  onNext: () => void;
  /** Move focus here when the position appears (after "Next position"). */
  autoFocus: boolean;
}

/** One position from your repertoire: the question, then the move with its note. Give it a `key` per position. */
export function ReviewBoard({ position, review, onResult, onNext, autoFocus }: ReviewBoardProps) {
  const { path, answers } = position;
  const you = answers[0].move.color;
  const { line, alternatives } = useMemo(() => reviewLine(position), [position]);
  const session = useLineSession(line, you, { mode: 'practice', alternatives });
  const boardRef = useRef<HTMLElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  useArrivalFocus(autoFocus, headingRef, boardRef);
  const ready = useReady();
  /** For a button that goes away when you press it. */
  const focusHeading = () => headingRef.current?.focus({ preventScroll: true });

  const play = (move: MoveInput) => {
    const right = session.playMove(move);
    onResult(right);
    return right;
  };
  const input = useMoveInput({ fen: session.fen, enabled: session.yourTurn, onMove: play });
  const checkSquare = useMemo(() => checkedKingSquare(new Chess(session.fen)), [session.fen]);
  const { finished, last, next, feedback, note } = session;

  const marks: SquareMark[] = [];
  if (last) marks.push({ square: last.from, layer: MARK.lastMove }, { square: last.to, layer: MARK.lastMove });
  if (checkSquare) marks.push({ square: checkSquare, layer: MARK.check });
  if (finished && note) marks.push(...noteMarks(note));
  if (session.hint && next) marks.push({ square: next.from, ring: MARK.hintRing });
  if (feedback?.kind === 'wrong') marks.push({ square: feedback.square, layer: MARK.wrong });
  marks.push(...input.marks);

  const moves = [line.moves.at(-1)!, ...alternatives];
  const shown = answers[moves.findIndex((move) => move === last)] ?? answers[0];
  const asked = path.at(-1);
  /** On this board. The saved result can be a pass from another tab. */
  const missed = session.score.firstTry < session.score.total;

  let detail = asked ? `${colorName(asked.color)} played ${moveLabel({ ...asked, glyph: undefined })}.` : null;
  let tone: 'neutral' | 'good' | 'bad' = 'neutral';
  if (finished && review) {
    const verdict = !review.right ? 'Now you know it.' : missed ? 'You had it right earlier today.' : 'Right first time.';
    detail = `${verdict} It comes back ${inDays(review.interval)}.`;
    if (review.right) tone = 'good';
  } else if (feedback?.kind === 'wrong') {
    detail = 'That isn’t a move in your repertoire. Try again.';
    tone = 'bad';
  } else if (session.hint) {
    detail = 'Move the highlighted piece.';
  }

  return (
    <div className="study review__study">
      <section className="study__board review__board" aria-label="Chessboard" ref={boardRef}>
        <Board
          id="review"
          fen={session.fen}
          orientation={you === 'w' ? 'white' : 'black'}
          arrows={finished && note ? noteArrows(note) : []}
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
      </section>

      <aside className="study__panel panel">
        <div className="panel__header" role="status">
          <p className="eyebrow">{finished ? joinNames(shown.lines.map((l) => l.opening)) : 'Opening review'}</p>
          <h2 className="panel__subtitle review__title" ref={headingRef} tabIndex={-1}>
            {finished && last ? moveLabel(last) : `Your move as ${colorName(you)}`}
          </h2>
          {detail ? <p className={`practice-detail practice-detail--${tone}`}>{detail}</p> : null}
        </div>

        <div className="panel__actions">
          {finished ? (
            <button type="button" className="btn btn--primary" onClick={onNext}>
              Next position
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn"
                disabled={!session.yourTurn || session.hint || !ready}
                onClick={() => {
                  session.showHint();
                  onResult(false);
                }}
              >
                Hint
              </button>
              {review ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    session.showMove();
                    focusHeading();
                  }}
                >
                  Show move
                </button>
              ) : null}
            </>
          )}
        </div>

        {finished ? (
          <>
            <div className="note">
              <p className={`note__text${note?.text ? '' : ' note__text--empty'}`}>{note?.text || 'No note on this move.'}</p>
            </div>
            <OtherAnswers
              answers={answers}
              shown={shown}
              onShow={(answer) => {
                session.showInstead(moves[answers.indexOf(answer)]!);
                focusHeading();
              }}
            />
          </>
        ) : (
          <>
            <p className="hint">
              {!review
                ? 'A wrong move or a hint counts as a miss.'
                : review.right
                  ? 'You already had this one right today.'
                  : 'This one counts as a miss.'}
            </p>
            <MoveList
              moves={path.map(({ san, color, moveNumber }: LineMove) => ({ san, color, moveNumber }))}
              cursor={path.length}
              onSelect={() => {}}
              interactive={false}
              emptyText="The game starts here."
            />
          </>
        )}
      </aside>
    </div>
  );
}

/** "Italian Game", or "Italian Game and 2 more". */
function joinNames(names: readonly string[]): string {
  const [first, ...more] = new Set(names);
  return more.length > 0 ? `${first} and ${more.length} more` : first!;
}

interface OtherAnswersProps {
  answers: readonly Answer[];
  shown: Answer;
  onShow: (answer: Answer) => void;
}

function OtherAnswers({ answers, shown, onShow }: OtherAnswersProps) {
  const others = answers.filter((answer) => answer !== shown);
  if (others.length === 0) return null;
  const oneOpening = new Set(answers.flatMap(({ lines }) => lines.map((l) => l.slug))).size === 1;
  return (
    <div className="other-moves">
      <h3 className="other-moves__title">Also right in your repertoire</h3>
      {others.map((answer) => (
        <button key={answer.move.san} type="button" className="other-moves__move" onClick={() => onShow(answer)}>
          <strong>{moveLabel(answer.move)}</strong> <span>{joinNames(answer.lines.map((l) => (oneOpening ? l.name : l.opening)))}</span>
        </button>
      ))}
    </div>
  );
}
