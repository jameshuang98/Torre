# Torre roadmap

Each phase ends with something usable. After each phase, a code review pass checks it before the next one starts.

## Done

### Phase 0: Skeleton ✅
- Vite + React + TypeScript app, routing, dark theme.
- Free board: click or drag to move, legal-move dots, promotion picker, step back through the game, copy PGN or FEN.

### Phase 1: Library ✅
- Catalog of openings grouped by **Play it** (your repertoire) and **Face it** (what opponents play), with search and a White/Black filter.
- Opening pages: main line, variations and traps as tabs; notes on each move with arrows and highlights; plans for both sides; pawn structure; a traps list.
- **Practice this line**: the app plays your opponent's moves and you find yours, with a hint, show-move and a first-try score. Notes stay hidden until you've played the move, so they can't give it away. Traps set against you can't be practiced; each has a companion line showing how to avoid it.
- **Add to repertoire** (saved locally), which the drills use.
- First five openings: Italian Game, Queen's Gambit Declined, London System, Caro-Kann (face it), Sicilian Alapin (face it).
- Content checked by tests (every move legal, headers valid, arrows readable) and by a review pass for chess accuracy.

### Phase 2: Puzzles ✅
- `npm run puzzles:build` streams the Lichess puzzle dump (CC0) and keeps 27,832 well-rated puzzles from 600–1799. They're in 12 rating bands, with caps per motif and on mates overall so each band has a useful mix of tactics. Every move is replayed with chess.js, and two builds from the same input are byte-identical. `npm run puzzles:verify` replays everything committed.
- Puzzle trainer at `/puzzles`. The opponent plays first, as in the Lichess format, and any checkmate solves the puzzle. It has hints, retry and a solution viewer, and works by click or drag, with a promotion picker.
- Glicko-2 puzzle rating, shown as provisional ("1000?") until it settles. Your rank (E to S) comes from that rating. You can pick easier, normal or harder, and one theme. The last 200 puzzles you've seen are skipped.
- Progress is saved in local storage (not IndexedDB: it's small enough) and synced across tabs. The solving logic lives in `src/puzzles/`, so Ascent can reuse it.

### Phase 3: Ascent, first version ✅
- 10 floors: hanging pieces (1 and 2), forks (3 and 4), pins (5 and 6) and mates (7 to 9). Floor 10 is a boss that mixes them all.
- Each floor is a short lesson on the board, then 8 puzzles, and 6 solved opens the next floor. The boss is 5 harder puzzles with no mistakes allowed.
- Leaving with a puzzle on the board counts as a miss, also when you close or refresh the tab. Between puzzles you can leave and come back.
- Floor puzzles are rated like any others, so they move your rating, your rank (E to S), your skills and the Daily Quest.
- Daily Quest: 15 puzzles tried and 1 floor attempt finished. Opening reviews joined it in Phase 4.
- A skill level per tactic, from the puzzles you've solved, and "System" pop-ups for rank-ups (once your rating settles) and finished quests.
- What the lessons say is checked by tests, claim by claim.

### Phase 4: Repertoire drills ✅
- Every position in your repertoire's lines where it's your move is a card, scheduled with FSRS (`ts-fsrs` 5.x, since version 6 needs Node 24). The same position in several lines is one card, and any of its right moves passes. At most 10 new positions join each day.
- No grading: right first time is a pass, and a wrong move or a hint is a miss.
- A level for each opening, Seen → Studied → Drilled → Mastered, on its page and its Library card.
- The Daily Quest adds 10 opening reviews, or all that are due if there are fewer.
- Floors 11 to 15 in Ascent, one per Library opening, after the floor 10 boss. The lesson is the opening's Library notes, and you pass by playing its lines from memory with at most 2 misses. The Wayfarer map grew north of the castle to fit them.
- Every move you're asked for has a note, and `npm test` checks that.

### Phase 5: Stockfish ✅
- Stockfish 19 runs in a Web Worker: the "lite single-threaded" build, since GitHub Pages can't set the headers multi-threading needs. It's about 1.9 MB, and loads only on a page that uses it.
- `npm run content:check` has it look at every move in the Library's lines and the tower's lessons, and lists those more than 1 pawn worse than the best one.
- Games: enter your Lichess or Chess.com username to import your latest 20 blitz, rapid and daily games. A review shows each blunder on the board, with the better move and why. A finished review is saved, so no game is analyzed twice.
- A blunder with one clearly best answer becomes a puzzle. Missed ones come back on the same schedule as opening reviews. They count toward the Daily Quest, but not toward your rating, rank or skills.
- Floors 16 to 20 in Ascent: two rooks, queen, rook and pawn endgames, and a boss that mixes them. You pass by checkmating the engine. A draw, a position you can no longer win, or leaving is a miss.
- Whether an endgame can still be won is exact, not the engine's opinion, and the tests prove it for every position of those endgames.
- The Wayfarer map grew north again, over the sea to five islands.

## Next

### Phase 6: Phone and hosting
- Installable PWA with offline support, hosted on Vercel or GitHub Pages.
- Optional: wrap the same code with Capacitor for app-store builds. Add sync (e.g. Supabase) only if you need progress on two devices.
- Rename the `public/puzzles/` data folder (for example to `puzzle-data/`). On GitHub Pages it clashes with the `/puzzles` route.

## Library follow-ups (from the review)
- Type a move (e.g. "Nf3") in practice, for keyboard users and to teach notation.
- Accept good alternative moves in practice, maybe marked in the PGN.
- Expand Lichess Study variations into their own lines automatically, instead of requiring separate chapters.

## Puzzle follow-ups (from the review)
- Leaving a puzzle halfway in the trainer isn't rated. (On a floor it counts as a miss.)
- An attempt's time includes the opponent's reply delays. Subtract them if time ever counts toward a score.

## Content backlog
- More Library openings: 1...e5 for Black (Ruy Lopez and Scotch from Black's side), Scandinavian, French, King's Indian, Torre Attack.
- "What you'll actually face": the most common replies at 1000–1600 from the Lichess opening explorer, cached.
- More floors and lessons for Ascent: blunder-check habit, skewers and discovered attacks, opening principles, harder endgames.
