# CLAUDE.md: Torre

Torre is a personal chess trainer for an ~800–1200 rated player. It has two parts: **Ascent**, a tower progression mode (floors, boss floors, E→S ranks, daily quest; inspired by tower/leveling manhwa), and the **Library**, which is free browsing of annotated openings with a practice mode. See ROADMAP.md for phases and README.md for the content format.

## Commands
- `npm run dev`: dev server on :5173 (also in `.claude/launch.json` as `torre-dev`)
- `npm run check`: typecheck + ESLint + vitest. Run it before calling any work done.
- `npm run content:check`: Stockfish checks every Library move and the moves in the tower's lessons (~30 s). It only reports: the user decides what to change.
- `npm run puzzles:build -- --source-date YYYY-MM-DD`: rebuild `public/puzzles/` from `data/raw/lichess_db_puzzle.csv.zst` (~3 min). `npm run puzzles:verify` replays every committed puzzle (~15 s).

## Working agreements
- Build one roadmap phase at a time. After each step, have a subagent code-review it and apply verified fixes before moving on.
- Solo project: don't open PRs unless asked. Commit small fixes to main. Do bigger work on a branch, and merge it with `--no-ff` once `npm run check` passes.
- Keep `src/chess/` free of page code. Pages compose `useChessGame` / `useMoveInput` / `Board`.
- The same goes for `src/openings/`: openings, your repertoire and `useLineSession`. The Library, lessons and drills compose them.
- And for `src/drills/`: opening reviews. Cards, what's due and an opening's level are worked out from the repertoire and the results, never stored. Only `schedule.ts` uses `ts-fsrs`, and it must stay on 5.x (6 needs Node 24).
- And for `src/engine/`: Stockfish. Pages call `startEngine()` when they need it and close it after. Only the `lite-single` build may end up in the app (ESLint checks it). `uci.ts` imports nothing, because the Node scripts share it.
- And for `src/games/`: imports, reviews and the puzzles from your blunders. Those puzzles reuse the drills' schedule and the puzzle board, and never touch the rating. Every sentence `explain.ts` says must be checked on the board first.
- The same goes for `src/puzzles/`. Pages compose `usePuzzleSession`, the loader and the store, and Ascent should reuse them rather than fork them.
- And for `src/ascent/`: the tower's rules live there, and floors are data in `floors.ts`: puzzle floors, opening floors drawn from the Library, and endgames against the engine. A run's status is worked out from its results, never stored.
- Whether an endgame can still be won comes from `src/chess/endings.ts`, never from the engine's score. `endings.test.ts` proves it against every position. `endingTables.ts` is only for that proof.
- `public/puzzles/` is generated: never edit it by hand. Rebuild it, then run `npm run puzzles:verify` and `npm run check`. `npm test` replays only a sample.
- `Board` calls handlers through a ref because react-chessboard caches some callbacks. Don't pass handlers to `Chessboard` directly.
- Opening content lives in `src/content/openings/*.pgn` + `*.ts`. Each line is its own PGN game. `npm test` replays every move and validates the headers.
- Lessons of the puzzle and endgame floors live in `src/content/lessons/floor-NN.pgn`. State each fact about a position in a `[Claims<n>]` header, and `npm test` proves it (see README, "Editing a floor").
- Chess explanations must be true. When writing annotations, double-check concrete claims (what a move attacks or defends), and run `npm run content:check` after changing a line or a lesson.

## Environment notes
- Lichess and Chess.com turn away scripts and headless browsers. Test real imports in a normal browser, and use `.claude/skills/verify-torre/sample-games.mjs` for the rest.
- The machine runs Node 26. `engines.node` is `^22.13.0 || ^24.0.0 || >=26.0.0`: Vitest 5 skips the odd releases 23 and 25, and typescript-eslint (via `eslint-visitor-keys`) needs 22.13+.
- Tests run in Node by default. Files that need a DOM opt in with `// @vitest-environment happy-dom`. Node 25+ has its own `localStorage`, and Vitest 5 swaps in happy-dom's in those files. (Under Vitest 4, the storage tests failed on Node 26.)
- TypeScript is pinned to 6.0 because TS 7 has no JS API, and typescript-eslint needs one.
- The scripts in `scripts/` run TypeScript natively in Node (no flags), so they need Node 22.18+, 24 or 26+. `tsconfig.node.json` (`nodenext`) type-checks them, so relative imports there need the `.ts` extension.
