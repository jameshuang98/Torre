// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { DEFAULT_POSITION } from './game';
import { useChessGame } from './useChessGame';
import { useMoveInput } from './useMoveInput';

const sans = (game: ReturnType<typeof useChessGame>) => game.history.map((m) => m.san);

describe('useChessGame', () => {
  it('plays moves and rejects illegal ones', () => {
    const { result } = renderHook(() => useChessGame());
    act(() => void result.current.play({ from: 'e2', to: 'e4' }));
    let ok = true;
    act(() => {
      ok = result.current.play({ from: 'e4', to: 'e6' });
    });
    expect(ok).toBe(false);
    expect(sans(result.current)).toEqual(['e4']);
  });

  it('stepping back and playing a new move replaces the rest of the game', () => {
    const { result } = renderHook(() => useChessGame());
    for (const move of [
      { from: 'e2', to: 'e4' },
      { from: 'e7', to: 'e5' },
      { from: 'g1', to: 'f3' },
    ]) {
      act(() => void result.current.play(move));
    }
    act(() => result.current.goTo(1));
    expect(result.current.isAtEnd).toBe(false);
    act(() => void result.current.play({ from: 'c7', to: 'c5' }));
    expect(sans(result.current)).toEqual(['e4', 'c5']);
    expect(result.current.isAtEnd).toBe(true);
  });

  it('ignores a move checked against a position that is no longer on the board', () => {
    const { result } = renderHook(() => useChessGame());
    act(() => void result.current.play({ from: 'e2', to: 'e4' }));
    act(() => void result.current.play({ from: 'e7', to: 'e5' }));
    const stalePlay = result.current.play; // closes over the position after 1...e5
    act(() => result.current.goTo(1)); // now White's move is undone: Black to move
    act(() => void stalePlay({ from: 'g1', to: 'f3' }));
    expect(sans(result.current)).toEqual(['e4', 'e5']);
    expect(result.current.cursor).toBe(1);
  });

  it('stores and replays promotions', () => {
    const { result } = renderHook(() => useChessGame('8/4P3/8/8/8/8/k7/4K3 w - - 0 1'));
    act(() => void result.current.play({ from: 'e7', to: 'e8', promotion: 'n' }));
    expect(sans(result.current)).toEqual(['e8=N']);
    act(() => result.current.goTo(0));
    act(() => result.current.goTo(1));
    expect(result.current.fen.startsWith('4N3/')).toBe(true);
  });

  it('only undoes at the end of the game', () => {
    const { result } = renderHook(() => useChessGame());
    act(() => void result.current.play({ from: 'e2', to: 'e4' }));
    act(() => void result.current.play({ from: 'e7', to: 'e5' }));
    act(() => result.current.goTo(1));
    act(() => result.current.undo());
    expect(result.current.length).toBe(2);
    act(() => result.current.goTo(2));
    act(() => result.current.undo());
    expect(sans(result.current)).toEqual(['e4']);
  });

  it('starts a new game when the start position changes', () => {
    const { result, rerender } = renderHook(({ fen }) => useChessGame(fen), {
      initialProps: { fen: DEFAULT_POSITION },
    });
    act(() => void result.current.play({ from: 'e2', to: 'e4' }));
    rerender({ fen: '8/8/8/8/8/8/k7/4K3 b - - 0 1' });
    expect(result.current.length).toBe(0);
    expect(result.current.turn).toBe('b');
  });

  it('numbers moves from the start position', () => {
    const { result } = renderHook(() => useChessGame('8/8/8/8/8/8/k7/4K3 b - - 0 40'));
    act(() => void result.current.play({ from: 'a2', to: 'b2' }));
    expect(result.current.moveList[0]).toMatchObject({ san: 'Kb2', color: 'b', moveNumber: 40 });
  });
});

/** useMoveInput wired to a real game, as the board page does. */
function useBoard(startFen?: string) {
  const game = useChessGame(startFen);
  const [enabled, setEnabled] = useState(true);
  const input = useMoveInput({ fen: game.fen, enabled, onMove: game.play });
  return { game, input, setEnabled };
}

describe('useMoveInput', () => {
  it('selects a piece, shows its targets and moves on a second click', () => {
    const { result } = renderHook(() => useBoard());
    act(() => result.current.input.onSquareClick('g1'));
    expect(result.current.input.marks.map((m) => m.square).sort()).toEqual(['f3', 'g1', 'h3']);
    act(() => result.current.input.onSquareClick('f3'));
    expect(sans(result.current.game)).toEqual(['Nf3']);
    expect(result.current.input.marks).toEqual([]);
  });

  it('only passes on legal moves, dragged or clicked', () => {
    const onMove = vi.fn(() => true);
    const { result } = renderHook(() => useMoveInput({ fen: DEFAULT_POSITION, enabled: true, onMove }));
    const drop = (from: string, to: string) => act(() => void result.current.onPieceDrop(from, to));
    act(() => result.current.onPieceDrag('e2'));
    drop('e2', 'e5');
    expect(result.current.marks).toEqual([]);
    drop('g1', 'e2');
    act(() => result.current.onSquareClick('e2'));
    act(() => result.current.onSquareClick('e5'));
    expect(onMove).not.toHaveBeenCalled();
    drop('e2', 'e4');
    expect(onMove).toHaveBeenCalledExactlyOnceWith({ from: 'e2', to: 'e4' });
  });

  it("won't select the opponent's pieces", () => {
    const { result } = renderHook(() => useBoard());
    act(() => result.current.input.onSquareClick('e7'));
    expect(result.current.input.marks).toEqual([]);
  });

  it('castles by moving the king two squares', () => {
    const { result } = renderHook(() => useBoard('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'));
    act(() => void result.current.input.onPieceDrop('e1', 'g1'));
    expect(sans(result.current.game)).toEqual(['O-O']);
  });

  it('shows en passant as a capture and plays it', () => {
    const { result } = renderHook(() => useBoard('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2'));
    act(() => result.current.input.onSquareClick('e5'));
    const d6 = result.current.input.marks.find((m) => m.square === 'd6');
    expect(d6?.layer).toContain('transparent 60%'); // the capture ring, not the quiet-move dot
    act(() => result.current.input.onSquareClick('d6'));
    expect(sans(result.current.game)).toEqual(['exd6']);
  });

  it('asks for a promotion piece, then plays it', () => {
    const { result } = renderHook(() => useBoard('8/4P3/8/8/8/8/k7/4K3 w - - 0 1'));
    let accepted = true;
    act(() => {
      accepted = result.current.input.onPieceDrop('e7', 'e8');
    });
    expect(accepted).toBe(false);
    expect(result.current.input.pendingPromotion).toEqual({ from: 'e7', to: 'e8' });
    act(() => result.current.input.choosePromotion('q'));
    expect(sans(result.current.game)).toEqual(['e8=Q']);
    expect(result.current.input.pendingPromotion).toBeNull();
  });

  it('clears a pending promotion when the position changes, and it does not come back', () => {
    const { result } = renderHook(() => useBoard('8/4P3/8/8/8/8/k7/4K3 w - - 0 1'));
    act(() => void result.current.game.play({ from: 'e1', to: 'd1' }));
    act(() => result.current.game.goTo(0));
    act(() => void result.current.input.onPieceDrop('e7', 'e8'));
    expect(result.current.input.pendingPromotion).not.toBeNull();
    act(() => result.current.game.goTo(1));
    expect(result.current.input.pendingPromotion).toBeNull();
    act(() => result.current.game.goTo(0));
    expect(result.current.input.pendingPromotion).toBeNull();
  });

  it('ignores input while disabled', () => {
    const { result } = renderHook(() => useBoard());
    act(() => result.current.setEnabled(false));
    act(() => result.current.input.onSquareClick('e2'));
    expect(result.current.input.marks).toEqual([]);
    expect(result.current.input.onPieceDrop('e2', 'e4')).toBe(false);
  });
});
