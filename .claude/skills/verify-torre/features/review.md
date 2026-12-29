# Opening reviews

Torre quizzes the user on the openings in their repertoire, one position at a time, just before they'd forget each one.

## Sub-features

- `review-pass`: right first time is a pass, and says when the position comes back.
- `review-miss`: a wrong move or a hint is a miss, saved at once. A refresh can't undo it.
- `review-others`: any right move in the repertoire is accepted, and the others are listed with their notes.
- `review-new`: at most 10 new positions a day, in line order.
- `review-due`: missed positions come back sooner than right ones.
- `review-mastery`: Seen, Studied, Drilled and Mastered, on the opening's page and its Library card. **Mastered isn't driven.**
- `review-quest`: the Daily Quest wants 10 reviews, or all that are due if there are fewer.

Progress is saved in `torre:drills:v1`.

## How to get to it (user POV)

- Add an opening to the repertoire on its page, then choose `Start review` at the top of the Library.
- Follow the review row of the Daily Quest in Ascent, or open `/library/review`.

## Driving it with drive.mjs

Preconditions: the baseline in the [index](./README.md).

Run `node .claude/skills/verify-torre/drive.mjs review quest`. They run side by side.

- **Pass.** In the Caro-Kann, a piece dropped where it can't go counts for nothing. Then the first position is answered right and comes back in 3 days.
- **Miss.** A wrong move is saved before the position is solved, and survives a refresh. A hint counts the same.
- **Others.** After 2... d5 the trap's 3. Nc3 is accepted, and 3. e5 and 3. exd5 are offered.
- **Limit.** The day ends after 10 new positions.
- **Later days.** One day on, only the two misses are due. Two days after that, the eight right ones are.
- **Quest.** `quest` finishes the Daily Quest on a day with 5 reviews due.
- **Proof.** `review`: `1-library` to `7-drilled`. `quest`: `1-five-due` and `2-complete`.

Not driven: reviewing as Black, `Show move`, two tabs on one position, and a page left open overnight.

## Gotchas

- `t.travel(days)` moves the page's clock ahead and reloads. It never touches saved progress.
- `opening-lines.mjs` reads the right moves from the opening files with chess.js, not from the app, so it can catch the app being wrong.
- The opponent's move plays itself after 600 ms. `asked()` waits for "Your move as".
