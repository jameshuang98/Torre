import { useState } from 'react';
import { Board, type Orientation } from '../../components/Board';
import { MoveList } from '../../components/MoveList';
import { NavControls } from '../../components/NavControls';
import { PromotionPicker } from '../../components/PromotionPicker';
import { buildSquareStyles, MARK, type SquareMark } from '../../chess/squareStyles';
import { useChessGame } from '../../chess/useChessGame';
import { useMoveInput } from '../../chess/useMoveInput';
import { useCopy } from '../../lib/useCopy';

/** A free board: play both sides, step through the game, copy the PGN or FEN. */
export default function BoardPage() {
  const game = useChessGame();
  const [orientation, setOrientation] = useState<Orientation>('white');
  const input = useMoveInput({ fen: game.fen, enabled: true, onMove: game.play });
  const { copy, label } = useCopy();

  const marks: SquareMark[] = [];
  if (game.lastMove) {
    marks.push({ square: game.lastMove.from, layer: MARK.lastMove }, { square: game.lastMove.to, layer: MARK.lastMove });
  }
  if (game.checkSquare) marks.push({ square: game.checkSquare, layer: MARK.check });
  marks.push(...input.marks);

  return (
    <div className="study">
      <section className="study__board" aria-label="Chessboard">
        <Board
          id="free-board"
          fen={game.fen}
          orientation={orientation}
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
        <NavControls cursor={game.cursor} length={game.length} onGoTo={game.goTo} keyboard />
      </section>

      <aside className="study__panel panel">
        <header className="panel__header">
          <h1 className="panel__title">Board</h1>
          <p className={`status status--${game.status.kind}`} role="status">
            {game.status.text}
          </p>
          {game.isAtEnd ? null : (
            <p className="hint">Viewing an earlier position. A new move here replaces the moves after it.</p>
          )}
        </header>

        <MoveList moves={game.moveList} cursor={game.cursor} onSelect={game.goTo} />

        <div className="panel__actions">
          <button
            type="button"
            className="btn"
            onClick={game.undo}
            disabled={game.length === 0 || !game.isAtEnd}
            title={game.isAtEnd ? 'Take back the last move' : 'Go to the last move to take it back'}
          >
            Undo
          </button>
          <button type="button" className="btn" onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}>
            Flip
          </button>
          <button type="button" className="btn" onClick={game.reset} disabled={game.length === 0}>
            New game
          </button>
        </div>
        <div className="panel__actions">
          <button type="button" className="btn btn--ghost btn--small" onClick={() => void copy('pgn', game.pgn())}>
            {label('pgn', 'Copy PGN')}
          </button>
          <button type="button" className="btn btn--ghost btn--small" onClick={() => void copy('fen', game.fen)}>
            {label('fen', 'Copy FEN')}
          </button>
        </div>
      </aside>
    </div>
  );
}
