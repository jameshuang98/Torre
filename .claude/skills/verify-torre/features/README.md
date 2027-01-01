# Torre verification map

The maintained list of what a user can do in Torre and how to prove each part works. Find the feature you changed, then run its journey.

## Baseline preconditions

- The dev server is running and `node .claude/skills/verify-torre/drive.mjs doctor` prints four `ok` lines.
- Each journey starts in an empty browser profile: no repertoire, no puzzle history, a provisional rating.
- Nothing needs resetting afterwards, because the profile is deleted.

## Driving conventions

- Run commands from the repo root. Journeys don't share state, so they can run at the same time.
- Find controls by ARIA role and accessible name, and squares with `t.move` or `t.drag`.
- Read the page's status from `.study__panel [role=status]`. The board library adds an empty `role=status` of its own.
- Poll with `t.expect` instead of sleeping. Pieces animate for 160 ms, and the app replies 400 to 600 ms after a right move. Check the position after the reply: the one before it is easy to miss.

## Proof and skip reporting

- Give the journey name, its verdict and its evidence folder.
- Report anything marked "not driven" as unverified, unless you wrote a journey for it.
- If a journey fails with the page back at its start, check the server log. Creating a git worktree in `.claude/worktrees/` makes Vite reload every open page. Run the journey again.
- If a journey fails, read `failure.png` and `report.txt` before you change the journey. Never loosen a check to make it pass.

## Feature entry contract

Each file has an H1, one paragraph, then four H2s in this order: `Sub-features`, `How to get to it (user POV)`, `Driving it with drive.mjs`, `Gotchas`.

## Features

- [Free board](./board.md): moves, stepping, undo, flip, promotion and checkmate. Journey: `board`.
- [Opening library](./library.md): search, filters, studying lines and the saved repertoire. Journey: `library`.
- [Practice mode](./practice.md): playing a line from memory with hints. Journey: `practice`.
- [Opening reviews](./review.md): being quizzed on the repertoire, coming back on later days, mastery and the quest's reviews. Journeys: `review` and `quest`.
- [Puzzle trainer](./puzzles.md): rated puzzles, rating, solutions and filters. Journey: `puzzles`.
- [Your games](./games.md): importing games, the review with its ridge, and puzzles from your blunders. Journey: `games`.
- [Ascent](./ascent.md): the tower, lessons, gates, opening and endgame floors, the Daily Quest and the System pop-ups. Journeys: `ascent`, and `tower` for the whole climb.
