import { useCallback, useRef, type ReactNode } from 'react';
import { movesLeft } from '../../ascent/endgame';
import type { EndgameFloor } from '../../ascent/floors';
import { openNextPosition, settlePosition, type RunState } from '../../ascent/store';
import { useEndgame } from '../../ascent/useEndgame';
import { formatMoves } from '../../chess/pgn';
import { buildSquareStyles, MARK, type SquareMark } from '../../chess/squareStyles';
import { useMoveInput } from '../../chess/useMoveInput';
import { Board } from '../../components/Board';
import { MoveList } from '../../components/MoveList';
import { NavControls } from '../../components/NavControls';
import { PromotionPicker } from '../../components/PromotionPicker';
import type { Engine } from '../../engine/uci';
import { useEngine, type EngineState } from '../../engine/useEngine';
import { countOf } from '../../lib/countOf';
import { useArrivalFocus } from '../../lib/useArrivalFocus';
import { FloorHeader } from './FloorPage';
import { GateCard, GateScore } from './GateCard';
import { useDeckGate } from './useDeckGate';

const leavePosition = (at: number) => settlePosition(at, false);

/** The gate of an endgame floor: positions to win against the engine, one after another. */
export function EndgameGate({ floor, startEngine }: { floor: EndgameFloor; startEngine?: () => Promise<Engine> }) {
  // It's ready before a position is dealt, so a failed download can't cost a miss.
  const engine = useEngine(startEngine);
  const { dealt, run, status, counts, endedHere, settle, deal, card } = useDeckGate(floor, openNextPosition, leavePosition);
  const onEnd = useCallback((won: boolean) => settle((at) => settlePosition(at, won)), [settle]);

  return (
    <div className="page gate">
      <FloorHeader floor={floor}>{run ? <GateScore run={run} onBoard={counts} /> : null}</FloorHeader>
      {dealt ? (
        <>
          <p className="hint gate__note">{positionNote(counts, endedHere, status)}</p>
          <EndgameBoard
            key={dealt.at}
            start={dealt.position}
            label={`Position ${floor.gate.deck.indexOf(dealt.position) + 1} of ${floor.gate.deck.length}`}
            engine={engine}
            onEnd={onEnd}
            onward={
              counts ? null : (
                <button type="button" className="btn btn--primary" onClick={deal}>
                  {status === 'running' ? 'Next position' : 'See the result'}
                </button>
              )
            }
          />
        </>
      ) : (
        <GateCard {...card} waiting={engine.engine ? null : <EngineStatus {...engine} />} />
      )}
    </div>
  );
}

/** The line above the board: what leaving would do now. */
function positionNote(counts: boolean, ended: boolean, status: RunState['status'] | null): string {
  if (counts) return 'A draw, a position you can no longer win, or leaving now is a miss.';
  if (!ended) return 'This floor was opened in another tab, so this position already counts as a miss.';
  return status === 'running' ? 'You can stop here and go on later.' : 'That was the last position of this try.';
}

function EngineStatus({ failure, restart }: Pick<EngineState, 'failure' | 'restart'>) {
  if (failure === null) return <p className="muted">Loading the chess engine…</p>;
  return (
    <>
      <p className="practice-detail practice-detail--bad">{failure}.</p>
      <button type="button" className="btn btn--small" onClick={restart}>
        Load it again
      </button>
    </>
  );
}

interface EndgameBoardProps {
  start: string;
  /** "Position 2 of 3". */
  label: string;
  engine: EngineState;
  onEnd: (won: boolean) => void;
  /** The way on, once this position is settled. */
  onward: ReactNode;
}

/** One endgame on the board. Give it a `key` per position. */
function EndgameBoard({ start, label, engine, onEnd, onward }: EndgameBoardProps) {
  const { game, ending, yourTurn, failure, clearFailure } = useEndgame(start, engine.engine, onEnd);
  const boardRef = useRef<HTMLElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  useArrivalFocus(true, headingRef, boardRef);
  const input = useMoveInput({ fen: game.fen, enabled: yourTurn, onMove: game.play });

  const { lastMove, checkSquare } = game;
  const marks: SquareMark[] = [];
  if (lastMove) marks.push({ square: lastMove.from, layer: MARK.lastMove }, { square: lastMove.to, layer: MARK.lastMove });
  if (checkSquare) marks.push({ square: checkSquare, layer: MARK.check });
  marks.push(...input.marks);

  const problem = failure ?? engine.failure;
  const left = movesLeft(game.fen);
  const reply = game.moveList.at(-1);
  let detail = reply ? `Black played ${formatMoves([reply])}. Your move.` : 'You play White. Your move.';
  if (ending) detail = ending.text;
  else if (!yourTurn) detail = 'Black is thinking…';
  else if (left <= 20) detail += ` You have ${countOf(left, 'move')} left before the 50-move rule makes it a draw.`;

  return (
    <div className="study">
      <section className="study__board lesson__board" aria-label="Chessboard" ref={boardRef}>
        <Board
          id="endgame"
          fen={game.fen}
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
          <p className="eyebrow">{label}</p>
          <h2 className="panel__subtitle puzzle__title" ref={headingRef} tabIndex={-1}>
            {ending?.title ?? 'Checkmate Black’s king'}
          </h2>
          <p className={`practice-detail practice-detail--${ending ? (ending.won ? 'good' : 'bad') : 'neutral'}`}>{detail}</p>
        </div>
        {problem && !yourTurn && !ending ? (
          <div role="alert">
            <p className="practice-detail practice-detail--bad">The engine stopped: {problem}.</p>
            <button
              type="button"
              className="btn"
              onClick={() => {
                clearFailure();
                engine.restart();
              }}
            >
              Start it again
            </button>
          </div>
        ) : null}
        {onward ? <div className="panel__actions">{onward}</div> : null}
        {/* Not under the board, where they'd push the result off a phone's screen. */}
        {ending ? <NavControls cursor={game.cursor} length={game.length} onGoTo={game.goTo} keyboard /> : null}
        <MoveList moves={game.moveList} cursor={game.cursor} onSelect={game.goTo} interactive={ending !== null} emptyText="Your moves appear here." />
      </aside>
    </div>
  );
}
