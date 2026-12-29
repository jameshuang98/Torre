import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Chess } from 'chess.js';
import { Board, type Orientation } from '../../components/Board';
import { MoveList, type MoveListItem } from '../../components/MoveList';
import { NavControls } from '../../components/NavControls';
import { PromotionPicker } from '../../components/PromotionPicker';
import { checkedKingSquare, colorName, type Color } from '../../chess/game';
import { moveLabel } from '../../chess/pgn';
import { buildSquareStyles, MARK, noteArrows, noteMarks, type SquareMark } from '../../chess/squareStyles';
import { useMoveInput } from '../../chess/useMoveInput';
import { markStudied } from '../../drills/store';
import { useArrivalFocus } from '../../lib/useArrivalFocus';
import { useReady } from '../../lib/useReady';
import { isPracticable, type Opening, type OpeningLine } from '../../openings/model';
import { useLineSession, type LineSession } from '../../openings/useLineSession';

/** Playing the line from memory on a floor of the tower: it starts at once, and there's no way back to the notes. */
export interface LineTest {
  /** "Line 2 of 4". */
  label: string;
  /** Your first miss on each move. */
  onMiss: () => void;
  /** All your moves are played. */
  onFinish: () => void;
  /** The way on, once this line is settled. */
  onward: ReactNode;
}

interface LineViewerProps {
  opening: Opening;
  line: OpeningLine;
  test?: LineTest;
}

/**
 * Steps through one annotated line (study mode), or quizzes you on it
 * (practice mode). Give it a `key` per line: all state starts fresh.
 */
export function LineViewer({ opening, line, test }: LineViewerProps) {
  const you: Color = opening.side === 'white' ? 'w' : 'b';
  const session = useLineSession(line.parsed, you, { mode: test ? 'practice' : 'study', onMiss: test?.onMiss });
  const [orientation, setOrientation] = useState<Orientation>(opening.side);
  const input = useMoveInput({ fen: session.fen, enabled: session.yourTurn, onMove: session.playMove });
  const checkSquare = useMemo(() => checkedKingSquare(new Chess(session.fen)), [session.fen]);
  const canPractice = isPracticable(line, opening.side);

  const boardRef = useRef<HTMLElement | null>(null);
  useArrivalFocus(test !== undefined, boardRef, boardRef);

  const { practicing, last, next, note, answered } = session;
  const isMain = line.id === opening.lines[0]!.id;
  useEffect(() => {
    if (answered && isMain) markStudied(opening.slug);
  }, [answered, isMain, opening.slug]);

  const onFinish = test?.onFinish;
  useEffect(() => {
    if (answered) onFinish?.();
  }, [answered, onFinish]);

  // Arrows and highlights wait until it isn't your turn, so they can't hint at the answer.
  const showNoteMarks = note !== undefined && !session.yourTurn;

  const marks: SquareMark[] = [];
  if (last) marks.push({ square: last.from, layer: MARK.lastMove }, { square: last.to, layer: MARK.lastMove });
  if (checkSquare) marks.push({ square: checkSquare, layer: MARK.check });
  if (showNoteMarks) marks.push(...noteMarks(note));
  if (session.hint && next) marks.push({ square: next.from, ring: MARK.hintRing });
  if (session.feedback?.kind === 'wrong') marks.push({ square: session.feedback.square, layer: MARK.wrong });
  marks.push(...input.marks);

  const arrows = showNoteMarks ? noteArrows(note) : [];

  const moves = line.parsed.moves;
  const moveList: MoveListItem[] = (practicing ? moves.slice(0, session.cursor) : moves).map((m) => ({
    san: m.san,
    color: m.color,
    moveNumber: m.moveNumber,
    glyph: practicing ? undefined : m.glyph,
    hasNote: !practicing && m.note !== undefined,
  }));

  const label = test ? `${test.label} · ${line.name}` : 'Practice';
  const flip = () => setOrientation((o) => (o === 'white' ? 'black' : 'white'));

  return (
    <div className={`study${practicing ? ' study--practice' : ''}`}>
      <section
        className="study__board line__board"
        aria-label={test ? `Chessboard. ${label}` : 'Chessboard'}
        ref={boardRef}
        tabIndex={-1}
      >
        <Board
          id={`line-${opening.slug}-${line.id}`}
          fen={session.fen}
          orientation={orientation}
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
        {practicing ? (
          // On narrow screens the panel sits below the board, so practice feedback also shows here.
          <div className="practice-bar">
            <PracticeStatus session={session} you={you} label={label} />
            <PracticeActions session={session} test={test} />
          </div>
        ) : (
          <NavControls cursor={session.cursor} length={moves.length} onGoTo={session.goTo} keyboard />
        )}
      </section>

      <aside className="study__panel panel">
        {practicing ? (
          <div className="practice-panel-only">
            <PracticeStatus session={session} you={you} label={label} />
          </div>
        ) : (
          <div className="panel__header">
            <p className="eyebrow">{line.name}</p>
            <h2 className="panel__subtitle">{last ? moveLabel(last) : 'Starting position'}</h2>
          </div>
        )}

        <div className="note">
          {note?.text ? (
            <p className="note__text">{note.text}</p>
          ) : (
            <p className="note__text note__text--empty">
              {practicing
                ? session.yourTurn
                  ? 'Find the move. Its note appears once you play it.'
                  : 'Notes appear after your moves.'
                : 'No note on this move.'}
            </p>
          )}
        </div>

        <MoveList
          moves={moveList}
          cursor={session.cursor}
          onSelect={session.goTo}
          interactive={!practicing}
          emptyText={practicing ? 'The line starts here.' : 'This line has no moves.'}
        />

        <div className="panel__actions">
          {practicing ? (
            <div className="practice-panel-only">
              <PracticeActions session={session} test={test} />
            </div>
          ) : canPractice ? (
            <button type="button" className="btn btn--primary" onClick={session.startPractice}>
              Practice this line
            </button>
          ) : null}
          <button type="button" className="btn btn--ghost" onClick={flip}>
            Flip board
          </button>
        </div>

        {practicing ? null : canPractice ? (
          <p className="hint">Use ← and → to step through the moves.</p>
        ) : (
          <p className="hint">
            This trap is set against you, so there's nothing to practice from your side. Learn to spot it, and see the
            other lines for the safe way to play.
          </p>
        )}
      </aside>
    </div>
  );
}

function PracticeActions({ session, test }: { session: LineSession; test?: LineTest }) {
  const settled = useReady();
  const ready = session.yourTurn && (settled || !test);
  return (
    <div className="panel__actions">
      {test?.onward}
      {session.finished && !test ? (
        <button type="button" className="btn btn--primary" onClick={session.startPractice}>
          Practice again
        </button>
      ) : null}
      {session.finished ? null : (
        <>
          <button type="button" className="btn" onClick={session.showHint} disabled={!ready || session.hint}>
            Hint
          </button>
          <button type="button" className="btn" onClick={session.showMove} disabled={!ready}>
            Show move
          </button>
        </>
      )}
      {test ? null : (
        <button type="button" className="btn btn--ghost" onClick={session.stopPractice}>
          Back to study
        </button>
      )}
    </div>
  );
}

function PracticeStatus({ session, you, label }: { session: LineSession; you: Color; label: string }) {
  const { next, last, feedback, finished, yourTurn, score } = session;
  const them: Color = you === 'w' ? 'b' : 'w';
  let title: string;
  let detail: string | null = null;
  let tone: 'neutral' | 'good' | 'bad' = 'neutral';

  if (finished) {
    title = 'Line complete';
    detail = `${score.firstTry} of ${score.total} moves on the first try.`;
    if (score.firstTry === score.total) tone = 'good';
  } else if (yourTurn && next) {
    title = `Your move as ${colorName(you)}`;
    const played = last && last.color === them ? `${colorName(them)} played ${moveLabel(last)}. ` : '';
    detail = `${played}Find ${colorName(you)}'s move ${next.moveNumber}.`;
    if (feedback?.kind === 'wrong') {
      detail = 'Not the move in this line. Try again, or take a hint.';
      tone = 'bad';
    }
  } else {
    title = `${colorName(them)} to move…`;
    if (feedback?.kind === 'correct') {
      detail = 'Correct.';
      tone = 'good';
    } else if (feedback?.kind === 'shown') {
      detail = 'That was the move. You’ll get it next time.';
    }
  }

  return (
    <div className="panel__header" role="status">
      <p className="eyebrow">{label}</p>
      <h2 className="panel__subtitle">{title}</h2>
      {detail ? <p className={`practice-detail practice-detail--${tone}`}>{detail}</p> : null}
    </div>
  );
}
