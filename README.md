# Torre

A personal chess trainer for players around 800–1200. Two parts:

- **Ascent**: climb a tower one floor at a time (puzzles, lessons, endgames, boss floors) and earn ranks from E to S. *Under construction.*
- **Library**: browse openings at your own pace. Every opening has an annotated main line, variations and traps, written plans for both sides, and a practice mode where the app plays your opponent's moves and you find yours.

There's also a **Puzzle trainer**, with about 28,000 Lichess puzzles rated 600–1799. It picks puzzles near your rating (easier, normal or harder, and optionally one theme such as forks or pins). Your puzzle rating sets your rank. And there's a free **Board** for playing out positions.

Everything runs in the browser. There is no backend, and your repertoire and puzzle progress are saved in the browser's local storage.

## Quick start

Requires Node 22.13+, 24 or 26+. (Vitest 5 doesn't support Node 23 or 25.)

```powershell
npm install
npm run dev
```

Then open http://localhost:5173.

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm test` | Run the tests once (`npm run test:watch` to keep watching) |
| `npm run lint` | ESLint, including the React hooks rules |
| `npm run check` | Type-check, lint and test: run this before committing |
| `npm run puzzles:build -- --source-date YYYY-MM-DD` | Rebuild `public/puzzles/` from the Lichess puzzle dump (see [Puzzle data](#puzzle-data)) |
| `npm run puzzles:verify` | Replay every committed puzzle and name the first bad one |

The two puzzle scripts run TypeScript directly in Node, so they need Node 22.18+, 24 or 26+. Everything else works on 22.13+.

## Project layout

```
src/
  chess/            Rules and board logic, independent of any page
    game.ts           Pure helpers: legal moves, promotion, game status
    pgn.ts            PGN reader for study content (comments, glyphs, NAGs)
    annotations.ts    Lichess [%cal] arrows and [%csl] highlights
    useChessGame.ts   Analysis-board game state (moves + cursor)
    useMoveInput.ts   Click-to-move, drag and drop, promotion picker
  puzzles/          Puzzle logic, independent of any page
    types.ts          Data contract for public/puzzles/
    loader.ts         Loads the manifest and only the rating bands it needs
    rating.ts         Glicko-2 puzzle rating, provisional while uncertain
    ranks.ts          Ranks E to S
    select.ts         Picks a puzzle by rating, difficulty and theme
    store.ts          Progress in local storage, synced across tabs
    usePuzzleSession.ts  Solving state machine (Ascent will reuse it)
  components/       Board, MoveList, NavControls, PromotionPicker, ErrorBoundary
  features/
    library/          Library catalog, opening page, line viewer + practice mode
    puzzles/          Puzzle trainer page
    board/            Free board
    ascent/           Placeholder for the tower
  content/openings/ One .pgn + one .ts file per opening
scripts/            Node scripts that build and verify the puzzle data (helpers in lib/)
public/puzzles/     Generated puzzle data: a manifest (index.json) plus one file per rating band
data/raw/           The Lichess puzzle dump (git ignores it)
```

## Adding an opening

1. Create `src/content/openings/<slug>.pgn`. Each game in the file is one line:

   ```pgn
   [Line "Main line: Giuoco Pianissimo"]
   [Kind "main"]

   { Optional intro shown before the first move. }
   1. e4 { Why this move. } 1... e5 2. Nf3 { Attacks e5. [%cal Gf3e5] } *

   [Line "Trap: Blackburne Shilling Gambit"]
   [Kind "trap"]
   [TrapSetBy "black"]

   1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5? Qg5! ... *
   ```

   - `Kind` is `main`, `variation` or `trap`. If you leave it out, the first line is `main` and the rest are `variation`.
   - Traps need `TrapSetBy "white"` or `"black"`. You can't practice a trap the opponent sets, so give each one a companion line that shows the safe reply (see "Avoiding the Blackburne Shilling trap" in the Italian Game).
   - `LineId "some-id"` is optional. It keeps a line's URL (and, later, its drill progress) stable if you rename it.
   - Put each variation in its own game rather than in `( ... )`. The tests fail if repo content has parenthesized variations.
   - Comments can draw arrows (`[%cal Gc4f7,Rg5e5]`) and highlight squares (`[%csl Rf7]`). The colors are G, R, Y and B, the same as on Lichess. The tests flag any item they can't read.
   - **Lichess Study exports work as-is.** Without a `[Line]` header, the line name comes from `ChapterName` or from the part of `Event` after the colon. Study variations still need to become their own chapters.
   - Keep the explanations true: the tests check that every move is legal, but not whether the reasoning is right.
2. Create `src/content/openings/<slug>.ts` with the metadata (name, ECO, side, role, style, plans, structure). Copy an existing one as a template.
3. Run `npm test`. Every move is replayed, so a typo or illegal move fails with the opening and line named.

## Puzzle data

The puzzles come from the [Lichess puzzle database](https://database.lichess.org/#puzzles) (CC0). `public/puzzles/` holds a filtered selection of 27,832 puzzles in 12 rating bands (`r0600.json` to `r1700.json`, up to 2,500 each; the lowest two are smaller), plus the manifest, `index.json`. The trainer downloads only the bands near your rating. These files are generated, so don't edit them by hand.

What the build keeps:

- puzzles rated 600–1799 with a rating deviation of 90 or less, popularity of 85 or more and at least 1,000 plays
- only puzzles whose moves are all legal, and mate puzzles only if they really end in mate
- one puzzle per position and first move (duplicates are dropped)

Within each band, no motif passes 20% and all mate motifs together stay under 30%. The core beginner motifs (hanging pieces, forks, pins and so on) each get a minimum share. Two builds from the same input are byte-identical.

To rebuild:

1. Download `lichess_db_puzzle.csv.zst` (about 310 MB) from the link above into `data/raw/`.
2. Run `npm run puzzles:build -- --source-date YYYY-MM-DD`, using the date of the Lichess export. It takes about 3 minutes. It checks its own output in full and writes nothing if anything is wrong. Other options are `--input`, `--out` and `--per-band` (default 2500).
3. Run `npm run puzzles:verify`, then `npm run check`.

`npm test` checks the structure of every committed puzzle and replays a sample. `npm run puzzles:verify` replays all of them, in about 15 seconds.

## Hosting later

The app is a static site.

- **Vercel or Netlify:** deploy `dist/` and add a rewrite of all paths to `/index.html`, so deep links like `/library/italian-game` work on refresh.
- **GitHub Pages (project site):** build with `BASE_PATH=/Torre/ npm run build`, then copy `dist/index.html` to `dist/404.html` so deep links work. The `/puzzles` page has the same name as the `puzzles/` data folder: Pages redirects `/Torre/puzzles` to the folder, and the app only loads there through `404.html`. Renaming the data folder would avoid that (see ROADMAP, Phase 6).

## Credits and licenses

- [chess.js](https://github.com/jhlywa/chess.js) (BSD-2) for rules and [react-chessboard](https://github.com/Clariity/react-chessboard) (MIT) for the board.
- Puzzles from the [Lichess puzzle database](https://database.lichess.org/#puzzles) (CC0).
- Planned: Stockfish (GPL-3). Its license matters only if Torre is ever distributed as closed source.
