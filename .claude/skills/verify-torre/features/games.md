# Your games

Import your latest games from Lichess or Chess.com, see where each one turned, and solve puzzles made from your own blunders.

## Sub-features

- Import by username, with a message for a missing player, a busy site or no connection
- The list of games, each with its result, and its ridge and blunder count once it's reviewed
- The review: Stockfish reads the game once, with the ridge growing as it goes
- Each blunder on the board, with your move in red, the better one in green, and the reason
- Puzzles from blunders with one clearly best move. A missed one comes back the next day
- They count toward the Daily Quest, and not toward the rating

## How to get to it (user POV)

- **Games** in the top bar, then a username and **Get games**
- **Review** or **Open** on a game
- **Solve them** on the card above the list, once a game has been reviewed

## Driving it with drive.mjs

```
node .claude/skills/verify-torre/drive.mjs games
```

It takes about 30 seconds, most of it the real engine reading a 32-move game. It imports a sample game, checks three blunders and their reasons, refreshes to prove the review isn't run again, solves and misses the puzzles, checks the quest, and comes back a day later for the missed one.

## Gotchas

- Lichess and Chess.com turn away headless browsers: Lichess answers 404, as if the player didn't exist. The journey puts a sample answer in place of the site's. To prove a real import, use a normal browser, such as the desktop app's browser pane at `http://[::1]:5173`, which keeps its data apart from `localhost`.
- The number of blunders can change with the engine's depth or version. The journey reads them from the saved review, and checks three by name.
- In development, Vite serves small files that hold the engine's addresses. The engine itself is the `.wasm` download.
