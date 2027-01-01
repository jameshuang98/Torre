---
name: verify-torre
description: Drives the running Torre web app (board, library, practice mode, opening reviews, puzzle trainer, game review, Ascent) in headless Chrome the way a user does, and saves screenshots and text as proof. Use to prove a UI or behavior change works, to reproduce a bug in the real app, or when asked to "verify in the app".
---

# Verify Torre

Torre is a browser-only chess trainer: a Vite dev server with no backend, whose only saved state is the browser's `localStorage`. `drive.mjs` drives it with real mouse and keyboard input, in a headless browser that has its own empty profile. Run every command from the repo root.

## Launch

1. In the Claude desktop app, start the server with `preview_start` and `{"name": "torre-dev"}`. Anywhere else, run `npm run dev -- --port 5173 --strictPort` as a background task.
2. It's ready when `node .claude/skills/verify-torre/drive.mjs doctor` prints four `ok` lines.

There is no seed data, login or migration: puzzles are committed in `public/puzzles/`, and a new profile starts with no progress. In a fresh checkout or worktree, run `npm install` first.

If port 5173 already serves another checkout, start this one on a free port, for example `npm run dev -- --port 5183 --strictPort`, and set `TORRE_URL=http://localhost:5183` for every `drive.mjs` command.

## Doctor

```
node .claude/skills/verify-torre/drive.mjs doctor
```

Read-only. It checks for a browser, a server that answers, that the server is Torre, and that it serves **this** checkout. Every run does this first and stops if anything fails. It needs the dev server: `npm run preview` fails the checkout check.

## Drive

```
node .claude/skills/verify-torre/drive.mjs board        # one journey, live output
node .claude/skills/verify-torre/drive.mjs all          # all of them at once, about 6 minutes because of the full climb
node .claude/skills/verify-torre/drive.mjs path/to/my-check.mjs
```

Exit code 0 means every step passed and the page logged no exception, `console.error` or HTTP error. Pick journeys from the [feature map](features/README.md).

To check something the journeys don't cover, write a journey of your own. Put it in this skill's `journeys/` if it should stay, or in `evidence/` if it's a one-off (git ignores that folder, and `chess.js` still resolves from there):

```js
export default async function (t) {
  await t.goto('/board');
  await t.move('e2', 'e4');
  await t.expectText('Black to move.', '.study__panel [role=status]');
  await t.snap('after-e4');
}
```

| Call | Does |
|---|---|
| `t.goto(route)`, `t.reload()` | Opens a route or reloads, and waits for it to render |
| `t.travel(days)` | Moves the page's clock ahead by that many days and reloads, to come back on a later day |
| `t.resize(width, height)` | Sets the viewport, for example 375 by 812 for a phone. Each journey starts at 1280 by 1000 |
| `t.click(role, name)` | Clicks by ARIA role and exact accessible name, once it's enabled |
| `t.fill(role, name, value)`, `t.press(key)` | Types into a field; presses `ArrowLeft`, `ArrowRight`, `Escape`, `Tab` or `Enter` |
| `t.move(from, to)`, `t.drag(from, to)` | Plays a move by clicking two squares, or by dragging |
| `t.expect(what, check)` | Polls until `check()` is truthy, and fails after 8 seconds |
| `t.expectText(text, selector?)`, `t.expectBoard(what, placement)` | Checks visible text, ignoring case; checks the drawn board against a FEN piece placement |
| `t.board()`, `t.text(selector?)`, `t.read(fn)`, `t.stored(key)` | Read the board, visible text, the DOM, or saved `localStorage` JSON |
| `t.snap(name)` | Saves a screenshot and a text snapshot |

## Evidence

Each journey writes to `.claude/skills/verify-torre/evidence/<journey>-<time>/`, which git ignores:

- `report.txt`: the verdict, the checkout, every action and check, and any page problems
- `<name>.png` and `<name>.aria.txt`: a screenshot, plus the URL, status, board position and named elements
- `failure.png` and `failure.aria.txt`: the page at the moment a journey failed

A proof must:

- use the real path: click, drag and type. Never set `localStorage` or call app code to reach a state.
- show the action **and** its result, not just the final screen.
- check the side effect too. If something is saved, read it with `t.stored(key)`, then `t.reload()` and check the screen again.
- come from a passing run, with the screenshots looked at. A layout bug can pass every text check.

Say which journeys ran, and name anything you couldn't reach. `npm run check` is still needed: this doesn't replace it.

## Cleanup

`drive.mjs` closes its browser and deletes its temporary profile, whether it passes or fails. Evidence stays. Then stop the server only if you started it: `preview_stop`, or stop your background task.

If `drive.mjs` itself is killed, its browser can be left running. Find it by the `verify-torre-` profile folder in its command line, and stop only that process by id. Never stop Chrome by name: the user's own browser has the same one.

## Helpers

- `drive.mjs`: the driver above. It needs Node 22+, and Chrome or Edge (set `TORRE_BROWSER` to use another path). It has no packages to install.
- `journeys/*.mjs`: runnable recipes for the features in the map.
- `opening-lines.mjs`: the right moves in an opening's lines, read from its file, for journeys that review them.
- `endgame-board.mjs`: wins the endgame on the board, or spoils it with a stalemate, for journeys that play the engine.
- `sample-games.mjs`: two sample games in the form Lichess sends them, for journeys that import games.
- `puzzle-board.mjs`: names the puzzle on the board and solves or misses it, for journeys that meet puzzles.
