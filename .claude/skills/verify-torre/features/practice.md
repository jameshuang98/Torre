# Practice mode

The user plays their side of an opening line from memory while the app plays the opponent's moves.

## Sub-features

- `practice-start`: start from any line that you can practice.
- `practice-wrong`: a wrong legal move is rejected and counts against the score.
- `practice-hint`, `practice-show`: highlight the piece, or play the move. Both count as a miss.
- `practice-finish`: shows how many moves were right on the first try.

## How to get to it (user POV)

- Open an opening in the Library, choose a line, then choose `Practice this line`.

## Driving it with drive.mjs

Preconditions: the baseline in the [index](./README.md).

Run `node .claude/skills/verify-torre/drive.mjs practice`.

- **Start.** `Practice this line` shows "Your move as White" and empties the move list.
- **Wrong move.** `a2`-`a3` shows "Not the move in this line."
- **Play.** The journey reads the main line from the study view, then plays White's moves. It uses `Hint` on move 2 and `Show move` on move 3. Black's replies play themselves.
- **Finish.** "Line complete", with three fewer first-try moves than the total.
- **Proof.** `1-wrong-move` and `2-complete`.

Not driven: practicing as Black (the Queen's Gambit Declined), and `Practice again`.

## Gotchas

- The opponent replies after 600 ms. Wait for "Your move as …" before you play.
- Moves are ignored while it's the opponent's turn.
- A trap set against you has no practice button.
- On narrow screens the status and buttons move under the board, so `.study__panel [role=status]` is hidden there.
- Practice results aren't saved.
