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
- **Add to repertoire** (saved locally) for the drills in Phase 4.
- First five openings: Italian Game, Queen's Gambit Declined, London System, Caro-Kann (face it), Sicilian Alapin (face it).
- Content checked by tests (every move legal, headers valid, arrows readable) and by a review pass for chess accuracy.

## Next

### Phase 2: Puzzles
- A script that filters the Lichess puzzle CSV (CC0) to ratings 600–1700 and writes a compact JSON file. The raw dump stays in `data/raw/`, which git ignores.
- Solving flow. In the Lichess format, the FEN is the position *before* the opponent's move and the first move in the solution is theirs. Any checkmating move counts in mate puzzles.
- Puzzle rating (Glicko-style), theme filter (fork, pin, hangingPiece, mateIn2 …), history in IndexedDB.

### Phase 3: Ascent, first version
- Floors: a short lesson plus a puzzle gate. Every 10th floor is a boss floor.
- Ranks E → S based on puzzle rating (E < 800, D 800–1000, C 1000–1200, B 1200–1400, A 1400–1600, S 1600+).
- Daily Quest: for example 15 puzzles, 10 opening reviews and 1 floor attempt.
- "System" pop-ups for quest completions and rank-ups, and skill levels per theme.

### Phase 4: Repertoire drills
- Every position in your repertoire lines where it's your move becomes a card, scheduled with FSRS (`ts-fsrs`).
- Opening floors in Ascent are drawn from the Library.
- Mastery per opening: Seen → Studied → Drilled → Mastered.

### Phase 5: Stockfish
- Stockfish WASM in a Web Worker (single-threaded build, since GitHub Pages can't set the headers multi-threading needs).
- Boss floors: convert endgames such as K+Q vs K and K+R vs K against the engine.
- Game review: import your games from Lichess or Chess.com, flag blunders, and turn them into personal puzzles.
- Check every Library main line with the engine for blunders.

### Phase 6: Phone and hosting
- Installable PWA with offline support, hosted on Vercel or GitHub Pages.
- Optional: wrap the same code with Capacitor for app-store builds. Add sync (e.g. Supabase) only if you need progress on two devices.

## Library follow-ups (from the review)
- Type a move (e.g. "Nf3") in practice, for keyboard users and to teach notation.
- Accept good alternative moves in practice, maybe marked in the PGN.
- Expand Lichess Study variations into their own lines automatically, instead of requiring separate chapters.

## Content backlog
- More Library openings: 1...e5 for Black (Ruy Lopez and Scotch from Black's side), Scandinavian, French, King's Indian, Torre Attack.
- "What you'll actually face": the most common replies at 1000–1600 from the Lichess opening explorer, cached.
- Lessons for Ascent: blunder-check habit, basic mates, tactical motifs, opening principles, key endgames.
