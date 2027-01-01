# Torre

A personal chess trainer for players around 800–1200. Two parts:

- **Ascent**: climb a tower one floor at a time. Each floor is a short lesson, then a test you must pass to open the next one. The first 10 floors test you with puzzles on hanging pieces, forks, pins and basic mates, and floor 10 is a boss that allows no mistakes. Floors 11 to 15 are the Library's openings: you read the notes, then play the lines from memory. On floors 16 to 20 you win basic endgames by checkmating Stockfish, and floor 20 is the last boss. There's a Daily Quest, a skill level per tactic, and ranks from E to S.
- **Library**: browse openings at your own pace. Every opening has an annotated main line, variations and traps, written plans for both sides, and a practice mode where the app plays your opponent's moves and you find yours. Add an opening to your repertoire, and Torre quizzes you on its moves just before you'd forget them.

**Games** reviews the games you play elsewhere. Enter your Lichess or Chess.com username, and Stockfish finds the moves that cost you the most, says why, and turns them into puzzles that come back until you know them.

There's also a **Puzzle trainer**, with about 28,000 Lichess puzzles rated 600–1799. It picks puzzles near your rating (easier, normal or harder, and optionally one theme such as forks or pins). Your puzzle rating sets your rank. And there's a free **Board** for playing out positions.

Everything runs in the browser. There is no backend, and your repertoire, opening reviews, puzzle progress, tower progress and game reviews are saved in the browser's local storage. Your username goes only to the site you import from.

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
| `npm run content:check` | Check the moves Torre teaches with Stockfish (see [Checking the moves](#checking-the-moves)) |
| `npm run puzzles:build -- --source-date YYYY-MM-DD` | Rebuild `public/puzzles/` from the Lichess puzzle dump (see [Puzzle data](#puzzle-data)) |
| `npm run puzzles:verify` | Replay every committed puzzle and name the first bad one |

The content check and the two puzzle scripts run TypeScript directly in Node, so they need Node 22.18+, 24 or 26+. Everything else works on 22.13+.

## Project layout

```
src/
  chess/            Rules and board logic, independent of any page
    game.ts           Pure helpers: legal moves, promotion, game status
    endings.ts        Exact answers on whether White can still win a basic endgame
    endingTables.ts   Solves those endgames from scratch, to prove endings.ts (tests only)
    pgn.ts            PGN reader for study content (comments, glyphs, NAGs)
    annotations.ts    Lichess [%cal] arrows and [%csl] highlights
    useChessGame.ts   Analysis-board game state (moves + cursor)
    useMoveInput.ts   Click-to-move, drag and drop, promotion picker
  engine/           Stockfish, independent of any page
    uci.ts            Asks the engine about a position, one at a time
    browser.ts        Starts it in a Web Worker, when a page asks for it
    useEngine.ts      Keeps one running while a page is open
  openings/         Opening logic, independent of any page
    model.ts          An opening and its lines, read from its .pgn and .ts files
    registry.ts       Every opening in src/content/openings
    repertoire.ts     The openings you've added, in local storage
    useLineSession.ts  Studying or practicing one line (lessons use it too)
  drills/           Opening reviews, independent of any page
    positions.ts      The positions in your repertoire, each with its right moves
    schedule.ts       When a position comes back (the only file that uses ts-fsrs)
    store.ts          Results in local storage, by position
    today.ts          What's due today, and which new positions join it
    mastery.ts        An opening's level: Seen, Studied, Drilled or Mastered
  puzzles/          Puzzle logic, independent of any page
    types.ts          Data contract for public/puzzles/
    loader.ts         Loads the manifest and only the rating bands it needs
    rating.ts         Glicko-2 puzzle rating, provisional while uncertain
    ranks.ts          Ranks E to S
    select.ts         Picks a puzzle by rating, difficulty and theme
    store.ts          Progress in local storage, synced across tabs
    usePuzzleSession.ts  Solving state machine (Ascent uses it too)
  games/            Game review, independent of any page
    model.ts          A game, its blunders and its review
    sites.ts          Your latest games from Lichess or Chess.com
    chances.ts        Winning chances, and what counts as a blunder or a puzzle
    review.ts         Finds the blunders in a game with Stockfish
    explain.ts        Says why a move was a blunder, checked on the board
    puzzles.ts        The puzzles your blunders became, and today's
    store.ts          Games, reviews and puzzle results in local storage
    useReview.ts      Runs a review while its page is open
  ascent/           Tower rules, independent of any page
    floors.ts         The 20 floors: puzzles, an opening's lines or endgames, and the misses allowed
    store.ts          Cleared floors and the current run, in local storage
    endgame.ts        When an endgame is over, and why
    useEndgame.ts     Playing one against the engine
    quest.ts          Daily Quest, worked out from your puzzles (your games' too), reviews and floor attempts
    skills.ts         Skill level per tactic, from every puzzle you've solved
    notices.ts        Which System pop-ups are due
  components/       Board, MoveList, NavControls, PromotionPicker, ErrorBoundary
  features/
    library/          Library catalog, opening page, line viewer + practice mode
    drills/           The review page, and its card in the Library
    puzzles/          Puzzle trainer page
    games/            Your games, the review with its ridge, and the puzzles from your blunders
    board/            Free board
    ascent/           The tower, lesson and gate pages, and the System pop-ups
  theme/            Which theme is on, saved in local storage
  styles/           global.css (the Classic theme), and themes/ (Wayfarer and its artwork)
  content/openings/ One .pgn + one .ts file per opening
  content/lessons/  One .pgn per puzzle or endgame floor
  content/check.ts  The content check, which only its script loads
scripts/            Node scripts: the content check, and building and verifying the puzzle data (helpers in lib/)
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
   - `LineId "some-id"` is optional. It keeps a line's URL stable if you rename it. Review results are saved by position, so they don't depend on it.
   - Put each variation in its own game rather than in `( ... )`. The tests fail if repo content has parenthesized variations.
   - Comments can draw arrows (`[%cal Gc4f7,Rg5e5]`) and highlight squares (`[%csl Rf7]`). The colors are G, R, Y and B, the same as on Lichess. The tests flag any item they can't read.
   - **Lichess Study exports work as-is.** Without a `[Line]` header, the line name comes from `ChapterName` or from the part of `Event` after the colon. Study variations still need to become their own chapters.
   - Give each of your side's moves a note, because the opening reviews show it after you play the move. A move that several lines share needs it in only one of them. `npm test` names any move without one. Don't give away your next move in it, since that's often the next question. The tests turn down an arrow that does.
   - Keep the explanations true: the tests check that every move is legal, but not whether the reasoning is right.
2. Create `src/content/openings/<slug>.ts` with the metadata (name, ECO, side, role, style, plans, structure). Copy an existing one as a template.
3. Run `npm test`. Every move is replayed, so a typo or illegal move fails with the opening and line named.
4. Run `npm run content:check` to see if Stockfish finds a bad move in it.

## Checking the moves

`npm run content:check` asks Stockfish about every move in the Library's lines, for both sides, and every move the tower's lessons ask you to find. It lists each one that is more than 1 pawn worse than the best move, with both moves, their scores and what follows. Missing a mate or allowing one counts as more than 1 pawn.

A move that its line marks as a mistake (`?`, `??` or `?!`) is listed apart. The command changes nothing. If it lists a move you want to keep, such as one a trap needs, mark that move in the PGN.

Every move gets a quick look first. One that seems at least half a pawn worse gets a deeper look, and that one decides. It takes about half a minute, using half of your processor.

Scores near the 1-pawn limit can shift with the search depth, so read a move that is only just over it as a hint. `--quick` and `--deep` set the two depths (default 16 and 22): `npm run content:check -- --deep 24`.

## Opening reviews

Every position in your repertoire's lines where it's your move is one card, however many lines pass through it. A trap set against you gives no cards. If your lines have more than one right move in a position, any of them passes.

- Right first time is a pass. A wrong move or a hint is a miss, and the first result is the one that counts.
- [FSRS](https://github.com/open-spaced-repetition/ts-fsrs) picks the day a position comes back. A new one you get right returns in 3 days, then 14, then 57. A new one you miss returns the next day, and one you knew well returns within days.
- At most 10 new positions join each day, in line order.

Only the results are saved, by position. The cards, what's due and each opening's level are worked out from your repertoire and the opening files, so you can edit a line without losing progress on the rest. If an edit changes a position, that position starts over as a new one.

Each opening has a level, the highest one that holds:

| Level | When |
|---|---|
| Seen | You've opened it |
| Studied | You've practiced its main line to the end |
| Drilled | You've had every position right first time at least once |
| Mastered | Every position was last scheduled 3 or more weeks out |

Forgetting a move shortens its gap, so Mastered can drop back to Drilled.

ts-fsrs stays on version 5: version 6 needs Node 24, and Torre supports Node 22.

## Game review

Torre asks for your latest 20 blitz, rapid and daily games (on Lichess, daily means correspondence). Bullet, classical and variants are left out. Chess.com serves games by month, so an import looks back over the last 12 months you played in.

A game is analyzed the first time you open it. Stockfish takes a quick look at every position (depth 13), then a deeper one (depth 18) at each of your moves that seems to throw something away. On a fast computer that takes 2 to 13 seconds a game. The review is saved once it's whole, and never run again.

- **Winning chances** are Stockfish's score on the curve Lichess uses: +1 is 59%, +3 is 75% and +9 is 96%. A forced mate is 0% or 100%.
- **A blunder** costs you 20 points of winning chances or more. Losing a knight in an even game does (50% to 25%). Going from +9 to +6 doesn't (96% to 90%).
- **A puzzle** is a blunder where every other move was at least 15 points worse than the best one, or where only one move forced mate.
- **The reasons** are read off the board along Stockfish's lines. Nothing is called a fork, a pin or a free piece until `src/games/explain.ts` has checked that it is one. Material is only blamed if the better move doesn't lose it too.

A puzzle you miss comes back on the opening reviews' schedule. One you solve first time doesn't. Each counts as a puzzle for the Daily Quest, but not for your rating, rank or skills.

The three limits are at the top of `src/games/chances.ts`. Changing them doesn't change reviews you've already saved.

Torre keeps your 500 latest games, at about 2 KB each.

## Editing a floor

There are three kinds of floor, all in `src/ascent/floors.ts`. Floors 1 to 10 have a lesson and puzzles.

Floors 11 to 15 are openings. Each is one row, `opening(number, slug, teaser)`. Its lesson is the opening's page in the Library, and its test is every line you can practice, so there's nothing else to write. A new opening in the Library doesn't get a floor by itself: add a row, and a place on the map (see below).

On an opening floor, a miss is a move you don't find first time. Leaving partway through a line is a miss too, and that line starts over, so a floor can't be passed by leaving.

Floors 16 to 20 are endgames. Each is one row, `endgame(number, name, teaser, maxMisses, positions)`, and has a lesson file. You play White, who moves first, against a lone king. White can have a queen, a rook, two rooks or a pawn. `npm test` checks that every starting position is a proven win, using the rules in `src/chess/endings.ts`. Those are proven too, against every position of these endgames. For other pieces, you'd have to extend both.

On an endgame floor, anything but checkmate is a miss: a draw, leaving, or a position you can no longer win. That last one ends the game at once, and the page says why. A missed position is behind you, like a missed puzzle.

A puzzle floor's puzzles are one row in the same file: the theme of each puzzle, the misses allowed and the puzzle rating to aim for. `npm test` checks that the data has enough puzzles for it.

The Wayfarer theme draws the floors on a map, so a new floor also needs a place there: add a `.tower__floor:nth-child(n)` rule in `src/styles/themes/wayfarer.css`, and draw the route to it in `art/map.svg`.

The lesson of a puzzle or endgame floor is `src/content/lessons/floor-NN.pgn`. Each game in the file is one step, where you play first and the last move is yours:

```pgn
[Step "Two against one"]
[FEN "6k1/pp3pp1/5n1p/3b4/8/2N5/PP3PPP/3R2K1 w - - 0 1"]
[Claims0 "attackers d5 w 2; defenders d5 b 1"]
[Claims3 "gained 3"]

{ Shown before your move. [%cal Gc3d5,Gd1d5] }
1. Nxd5 { Shown after it. } 1... Nxd5 2. Rxd5 { What you won. } *
```

`Claims0` states facts about the starting position, and `Claims3` about the position after three moves. `npm test` proves every claim on the board, along with every arrow, so a wrong count of defenders or a fork that isn't one makes it fail. The top of `src/features/ascent/lessons.test.ts` lists the claims you can use. When the text says something new about a position, add a claim for it.

The tests don't check that your move is the best one. Run `npm run content:check` for that, because the lesson turns every other move down.

## Themes

The button at the top right switches between two themes:

- **Wayfarer**, the default, is `src/styles/themes/wayfarer.css`, on top of Classic: a sunset valley, silk banners, and the floors as a route on a map. Everything in it is inside one `[data-theme='wayfarer']` block, so it can't change Classic.
- **Classic** is `src/styles/global.css`: dark and plain.

All of Wayfarer's artwork in `src/styles/themes/art/` was made for Torre. Its fonts, Metamorphous and Alegreya Sans, are open source (SIL OFL) and come with the app.

After you change a theme, look at it in `npm run build` and `npm run preview` too. The build rewrites the CSS, and that has broken a rule before.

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
- [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) (MIT) schedules the opening reviews.
- Puzzles from the [Lichess puzzle database](https://database.lichess.org/#puzzles) (CC0).
- [Stockfish.js](https://github.com/nmrugg/stockfish.js) (GPL-3) is the engine, unmodified. The `stockfish` package holds five builds, and the app ships only the lite single-threaded one (about 1.9 MB). If you host Torre, you distribute Stockfish too, so keep its license notice and the link to its source.
