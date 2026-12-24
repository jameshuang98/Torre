# Puzzle trainer

Rated tactics puzzles picked near the user's rating. Each result changes the rating, and the rating sets the rank.

## Sub-features

- `puzzle-solve`: play the whole solution, with the opponent's replies played for you.
- `puzzle-fail`: a wrong move ends the rated attempt and lowers the rating.
- `puzzle-solution`: step through the solution afterwards.
- `puzzle-hint`: highlight the piece to move. The puzzle then counts as a miss. **Not driven.**
- `puzzle-filters`: choose a theme or a difficulty.
- `puzzle-progress`: rating, rank, streak and recent results, saved in `torre:puzzles:v1`.

## How to get to it (user POV)

- Choose `Puzzles` in the top navigation, or the `Puzzles` card on the home page.
- Choose `Train puzzles` on the Ascent page.
- Open `/puzzles`.

## Driving it with drive.mjs

Preconditions: the baseline in the [index](./README.md).

Run `node .claude/skills/verify-torre/drive.mjs puzzles`.

- **Identify.** Puzzles are random and not named on screen, so the journey matches the board to the data files the page loaded. `report.txt` records the puzzle id.
- **Solve.** It plays each move, waits for each reply, and ends on "Solved!". The saved attempt has a higher rating.
- **Fail.** On the next puzzle, a wrong move shows "Not the move", and the saved rating drops.
- **Solution.** `View solution` shows "Next:" and the move.
- **Persistence.** After a reload the stats are the same. `Harder` is saved as the difficulty.
- **Proof.** `1-new-puzzle`, `2-solved`, `3-solution` and `4-after-reload`.

Not driven: hints, `Retry`, themes, the "no puzzles" and "couldn't load" states, and syncing between tabs.

## Gotchas

- The board shows the position before the opponent's first move for about half a second. Don't play until the status says what they played.
- Any checkmate on the last move counts as solved, even if it isn't the stored solution. Don't use one as the "wrong" move.
- Changing a filter swaps the puzzle at once, unless you've already played a move or taken a hint.
- To re-check a failure on the same puzzle, use the id in `report.txt`. A rerun picks a different one.
