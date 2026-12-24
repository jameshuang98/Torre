# Ascent

A tower of ten floors. Each floor is a short lesson, then a gate: a set of rated puzzles with a few misses allowed. Clearing it opens the next floor.

## Sub-features

- `ascent-tower`: the strip of floors, the card for the chosen one, and your rank, Daily Quest and skills.
- `ascent-lesson`: find each move, or ask for it with `Show move`.
- `ascent-gate`: pass, fail, and stop between puzzles.
- `ascent-leaving`: refreshing or leaving with a puzzle on the board counts as one miss.
- `ascent-locked`: a locked floor's URL says what opens it.
- `ascent-system`: pop-ups for a new rank and a finished Daily Quest, on every page.
- `ascent-boss`: floor 10, with no misses allowed. **Not driven.**

Progress is saved in `torre:ascent:v1`. Every gate puzzle is also in `torre:puzzles:v1`.

## How to get to it (user POV)

- Choose `Ascent` in the top navigation, or the `Ascent` card on the home page.
- Open `/ascent`, `/ascent/1` for a lesson, or `/ascent/1/gate` for its puzzles.

## Driving it with drive.mjs

Preconditions: the baseline in the [index](./README.md).

Run `node .claude/skills/verify-torre/drive.mjs ascent`. It takes about 40 seconds.

- **Locked.** Floor 2's card and URL both say to clear floor 1.
- **Lesson.** It plays through with `Show move`, and ends at the puzzles without starting them.
- **Fail.** Three wrong moves end the run, and nothing is cleared.
- **Clear.** On the next try, one refresh and one trip to another page count as one miss each. The other six puzzles are solved, and floor 2 opens.
- **System.** Four more tries in the trainer finish the quest and settle the rating. Both pop-ups survive a reload, and stay gone once dismissed.
- **Proof.** `1-tower` to `8-pop-ups`.

Not driven: the boss floor, playing a lesson's moves on the board, clearing a floor again, and two tabs on one floor.

## Gotchas

- A puzzle on the board is at stake. `t.goto` and `t.reload` count as leaving it.
- The rating settles after 11 to 15 puzzles, so don't expect the rank pop-up at a fixed point before that.
- `Dismiss` is the name of every pop-up's button. `t.click` takes the first one.
