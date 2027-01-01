# Ascent

A tower of 20 floors. Each floor is a lesson, then a gate with a few misses allowed. Clearing it opens the next floor. Floors 1 to 10 have rated puzzles. Floors 11 to 15 are the Library's openings: their notes are the lesson, and their lines, played from memory, are the gate. Floors 16 to 20 are endgames, won by checkmating Stockfish.

## Sub-features

- `ascent-tower`: the strip of floors, the card for the chosen one, and your rank, Daily Quest and skills.
- `ascent-lesson`: find each move, or ask for it with `Show move`.
- `ascent-gate`: pass, fail, and stop between puzzles.
- `ascent-leaving`: refreshing or leaving with a puzzle on the board counts as one miss.
- `ascent-locked`: a locked floor's URL says what opens it.
- `ascent-system`: pop-ups for a new rank and a finished Daily Quest, on every page.
- `ascent-boss`: floor 10, with no misses allowed. Beating it opens floor 11.
- `ascent-openings`: play an opening's lines from memory, with 2 misses. Leaving partway through a line is a miss, and that line starts over.
- `ascent-endgames`: win positions against the engine, with 1 miss, or none for the floor 20 boss. A draw, a position you can no longer win, or leaving midway is a miss, and that position is behind you.

Progress is saved in `torre:ascent:v1`. Every gate puzzle is also in `torre:puzzles:v1`. Opening and endgame floors have no puzzles.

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

Run `node .claude/skills/verify-torre/drive.mjs tower` for the whole climb. It takes about 6 minutes, so run it in the background. It works out the winning moves from `src/chess/endingTables.ts`, so it needs Node 22.18 or newer.

- **Climb.** It passes floors 1 to 9 with two hints and six solved puzzles each, then solves the boss's five.
- **Floor 11.** It's locked until the boss is beaten. Its notes are the Italian Game's from the Library.
- **Lines.** One wrong move and one refresh partway through a line are a miss each. The line you left starts over, and playing all four opens floor 12.
- **Floors 12 to 15.** Every line from memory, with no misses. Floor 16 opens.
- **Endgames.** Every position on floors 16 to 20 is played against the real engine. The first one on floor 17 is spoiled on purpose: a stalemate is the floor's one miss.
- **The last boss.** Four wins in a row clear floor 20, and a refresh changes nothing that's saved.
- **Proof.** `1-boss-beaten` to `13-all-cleared`.

Not driven: failing a boss, a draw by repetition or the 50-move rule, an engine that can't be downloaded, playing a lesson's moves on the board, clearing a floor again, and two tabs on one floor.

## Gotchas

- A puzzle, a line or an endgame on the board is at stake. `t.goto` and `t.reload` count as leaving it.
- Saving a file in `src/` reloads the page during a run, which counts as leaving too.
- The rating settles after 11 to 15 puzzles, so don't expect the rank pop-up at a fixed point before that.
- `Dismiss` is the name of every pop-up's button. `t.click` takes the first one.
