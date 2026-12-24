# Opening library

A catalog of annotated openings the user can search, study move by move, and add to a saved repertoire.

## Sub-features

- `library-search`: search by name, ECO code or moves, ignoring case, spaces and punctuation.
- `library-side`: filter by the side you play.
- `library-study`: step through a line and read the note on each move.
- `library-lines`: switch between the main line, variations and traps.
- `library-repertoire`: add or remove an opening. It's saved in `torre:repertoire:v1`.

## How to get to it (user POV)

- Choose `Library` in the top navigation, or the `Library` card on the home page.
- Open `/library`, `/library/<slug>` or `/library/<slug>?line=<id>`.

## Driving it with drive.mjs

Preconditions: the baseline in the [index](./README.md).

Run `node .claude/skills/verify-torre/drive.mjs library`.

- **Search.** `caro kann` leaves one card, "Caro-Kann Defense". `zzzz` shows "No openings match that search."
- **Filter.** With `queens gambit`, `As White` shows no openings and `As Black` shows one.
- **Study.** In the Italian Game, → shows "1. e4" and its note.
- **Trap.** `Show me` opens the trap, puts `line=` in the address, and says it's set against you.
- **Repertoire.** `+ Add to repertoire` saves `italian-game`. After a reload, the button and the card in the library still show it.
- **Proof.** `1-filtered`, `2-study` and `3-repertoire`.

Not driven: the line tabs, removing an opening from the repertoire, `Flip board`, and unknown addresses.

## Gotchas

- Search and filter live in the address (`?q=` and `?side=`), so opening `/library` directly clears them.
- An unknown `?line=` falls back to the main line and is removed from the address.
- `Show me` appears once per trap. The journey relies on the Italian Game having exactly one.
- Tests check that moves are legal, not that notes are true. Check chess claims yourself.
