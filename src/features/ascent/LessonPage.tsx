import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Chess } from 'chess.js';
import { Link } from 'react-router';
import type { EndgameFloor, OpeningFloor, PuzzleFloor } from '../../ascent/floors';
import { checkedKingSquare, colorName } from '../../chess/game';
import { buildSquareStyles, MARK, noteArrows, noteMarks, type SquareMark } from '../../chess/squareStyles';
import { moveLabel } from '../../chess/pgn';
import { useMoveInput } from '../../chess/useMoveInput';
import { Board } from '../../components/Board';
import { PromotionPicker } from '../../components/PromotionPicker';
import { useArrivalFocus } from '../../lib/useArrivalFocus';
import { getOpening } from '../../openings/registry';
import { useLineSession, type LineSession } from '../../openings/useLineSession';
import { OpeningStudy } from '../library/OpeningStudy';
import { FloorHeader, FloorPage } from './FloorPage';
import { lessonFor, type LessonStep } from './lessons';
import { WORDS } from './words';

/** A floor's lesson: a few positions, one at a time, each with a move to find. */
export default function LessonPage() {
  return (
    <FloorPage>
      {(floor) => (floor.kind === 'opening' ? <OpeningLesson floor={floor} /> : <Lesson key={floor.number} floor={floor} />)}
    </FloorPage>
  );
}

/** The lesson of an opening floor is what the Library says about it. */
function OpeningLesson({ floor }: { floor: OpeningFloor }) {
  const opening = getOpening(floor.slug)!;
  return (
    <div className="page lesson">
      <FloorHeader floor={floor}>
        <Link to={`/ascent/${floor.number}/gate`} className="btn btn--primary">
          Play the lines
        </Link>
      </FloorHeader>
      <p className="opening__summary">{opening.summary}</p>
      <OpeningStudy key={opening.slug} opening={opening} />
    </div>
  );
}

function Lesson({ floor }: { floor: PuzzleFloor | EndgameFloor }) {
  const words = WORDS[floor.kind];
  const steps = lessonFor(floor.number);
  const [index, setIndex] = useState(0);
  const step = steps[index];
  const isLast = index >= steps.length - 1;
  const gate = `/ascent/${floor.number}/gate`;

  return (
    <div className="page lesson">
      <FloorHeader floor={floor} />
      {step ? (
        <StepBoard
          key={index}
          step={step}
          label={`Step ${index + 1} of ${steps.length}`}
          autoFocus={index > 0}
          skip={
            <Link to={gate} className="btn btn--ghost">
              {words.skip}
            </Link>
          }
          onward={
            isLast ? (
              <Link to={gate} className="btn btn--primary">
                Go to the {words.unit}s
              </Link>
            ) : (
              <button type="button" className="btn btn--primary" onClick={() => setIndex(index + 1)}>
                Next step
              </button>
            )
          }
        />
      ) : (
        <>
          <p className="muted">This floor has no lesson yet.</p>
          <Link to={gate} className="btn btn--primary">
            Go to the {words.unit}s
          </Link>
        </>
      )}
    </div>
  );
}

interface StepBoardProps {
  step: LessonStep;
  /** "Step 2 of 3". */
  label: string;
  /** Move focus here when the step appears (after "Next step"). */
  autoFocus: boolean;
  /** Shown until the step is done. */
  skip: ReactNode;
  /** Shown once it's done. */
  onward: ReactNode;
}

/** One step on the board. Give it a `key` per step. */
function StepBoard({ step, label, autoFocus, skip, onward }: StepBoardProps) {
  const { line, you } = step;
  const session = useLineSession(line, you, { mode: 'practice' });
  const boardRef = useRef<HTMLElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  useArrivalFocus(autoFocus, headingRef, boardRef);

  const input = useMoveInput({ fen: session.fen, enabled: session.yourTurn, onMove: session.playMove });
  const checkSquare = useMemo(() => checkedKingSquare(new Chess(session.fen)), [session.fen]);
  const { last, feedback } = session;

  // The arrows belong to the position they were written for: the start, or the last move.
  const drawn = last ? last.note : line.intro;
  const marks: SquareMark[] = [];
  if (last) marks.push({ square: last.from, layer: MARK.lastMove }, { square: last.to, layer: MARK.lastMove });
  if (checkSquare) marks.push({ square: checkSquare, layer: MARK.check });
  if (drawn) marks.push(...noteMarks(drawn));
  if (feedback?.kind === 'wrong') marks.push({ square: feedback.square, layer: MARK.wrong });
  marks.push(...input.marks);

  // Your last move's note stays up through the reply, so there's time to read it.
  const played = line.moves.slice(0, session.cursor);
  const sinceYours = played.slice(Math.max(0, played.map((m) => m.color).lastIndexOf(you)));
  const texts = (last ? sinceYours.map((m) => m.note?.text) : [line.intro?.text]).filter(Boolean);

  return (
    <div className="study">
      <section className="study__board lesson__board" aria-label="Chessboard" ref={boardRef}>
        <Board
          id="lesson"
          fen={session.fen}
          orientation={you === 'w' ? 'white' : 'black'}
          arrows={drawn ? noteArrows(drawn) : []}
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
        <div>
          <p className="eyebrow">{label}</p>
          <h2 className="panel__title lesson__title" ref={headingRef} tabIndex={-1}>
            {step.title}
          </h2>
        </div>
        <div className="note" aria-live="polite">
          {texts.map((text) => (
            <p key={text} className="note__text">
              {text}
            </p>
          ))}
        </div>
        <StepStatus session={session} step={step} />
        <div className="panel__actions">
          {session.finished ? (
            onward
          ) : (
            <>
              <button type="button" className="btn" onClick={session.showMove} disabled={!session.yourTurn}>
                Show move
              </button>
              {skip}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}

function StepStatus({ session, step }: { session: LineSession; step: LessonStep }) {
  const { feedback, finished, yourTurn, last } = session;
  let text = `Find the move for ${colorName(step.you)}.`;
  let tone: 'neutral' | 'good' | 'bad' = 'neutral';
  if (feedback?.kind === 'wrong') {
    text = 'Not that move. Try again.';
    tone = 'bad';
  } else if (finished || !yourTurn) {
    text = feedback?.kind === 'shown' ? `The move was ${moveLabel(last!)}.` : 'Correct!';
    tone = feedback?.kind === 'shown' ? 'neutral' : 'good';
  } else if (last) {
    text = `${colorName(last.color)} played ${moveLabel(last)}. Find your next move.`;
  }
  return (
    <p className={`practice-detail practice-detail--${tone}`} role="status">
      {text}
    </p>
  );
}
