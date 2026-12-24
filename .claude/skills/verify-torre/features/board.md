# Free board

A board where the user plays both sides, steps back through the game, and copies it out.

## Sub-features

- `board-move`: play a legal move by clicking or dragging. Illegal moves do nothing.
- `board-step`: step through the game with ← and →, the four navigation buttons, or the move list.
- `board-undo`, `board-flip`, `board-new`: take back a move, turn the board, start again.
- `board-promote`: choose the piece when a pawn reaches the last rank.
- `board-frame`: the board stays in its frame when focus moves to a piece on the bottom row.
- `board-status`: shows whose move it is, check, checkmate and draws.
- `board-copy`: copy the PGN or FEN. **Not driven.**

## How to get to it (user POV)

- Choose `Board` in the top navigation, or the `Board` card on the home page.
- Open `/board`.

## Driving it with drive.mjs

Preconditions: the baseline in the [index](./README.md).

Run `node .claude/skills/verify-torre/drive.mjs board`.

- **Move.** `e2`-`e5` leaves the start position alone. Clicking `e2`-`e4` and dragging `e7`-`e5` gives `1. e4 e5` in the move list.
- **Step.** ← shows "Viewing an earlier position." and → returns to the last move.
- **Undo and flip.** `Undo` gives the move back to Black. `Flip` puts Black at the bottom.
- **Promote.** After a pawn takes on g8, a "Promote to" dialog opens, and `Queen` adds `hxg8=Q` to the list.
- **Frame.** The top row still touches the top of the frame after a promotion on the flipped board, and after tabbing to the a1 rook.
- **Checkmate.** Fool's mate ends with "Checkmate. Black wins."
- **Proof.** `1-flipped`, `2-promotion` and `3-checkmate`.

Not driven: the four navigation buttons, clicking the move list, cancelling a promotion, draws, and copying.

## Gotchas

- `Undo` is disabled unless the last move is on the board.
- The game isn't saved. A reload starts a new one, by design.
- Playing a move from an earlier position replaces the moves after it.
