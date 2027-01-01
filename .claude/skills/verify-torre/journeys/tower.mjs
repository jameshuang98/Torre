// The whole climb, floors 1 to 20: puzzles, a boss, openings, endgames against the engine and the last boss. It takes about 6 minutes.
import { stalemate, win } from '../endgame-board.mjs';
import { linesOf } from '../opening-lines.mjs';
import { identify, solve, STATUS } from '../puzzle-board.mjs';

export const timeout = 900000;
const KEY = 'torre:ascent:v1';
const saved = (t) => t.stored(KEY);

/** The gate's next puzzle, once it's on the board and saved as open. */
async function dealt(t) {
  const puzzle = await identify(t);
  await t.until(`puzzle ${puzzle.id} is saved as open`, async () => (await saved(t)).run?.open?.id === puzzle.id);
  return puzzle;
}

export default async function (t) {
  await t.goto('/ascent/1/gate');
  for (let floor = 1; floor <= 10; floor++) {
    const boss = floor === 10;
    const puzzles = boss ? 5 : 8;
    if (boss) await t.expect('floor 11 is still locked', async () => (await saved(t)).cleared.length === 9);
    await t.click('button', 'Start the puzzles');
    for (let i = 1; i <= puzzles; i++) {
      const puzzle = await dealt(t);
      if (!boss && i <= 2) await t.click('button', 'Hint'); // two misses are allowed, and quicker
      else {
        await solve(t, puzzle);
        await t.expectText('Solved', STATUS);
      }
      await t.click('button', i < puzzles ? 'Next puzzle' : 'See the result');
    }
    await t.expect(`floor ${floor} is cleared`, async () => (await saved(t)).cleared.length === floor);
    if (boss) break;
    await t.click('link', `Go to floor ${floor + 1}`);
    await t.click('link', 'Skip to the puzzles');
  }
  await t.expectText('Floor 11, Italian Game, is open.', '.gate-card');
  await t.snap('1-boss-beaten');
  await t.click('link', '← The tower');
  await t.expectText('Floor 11 of 20', '.floor-card');
  await t.snap('2-floor-11-open');

  await t.click('link', 'Read the notes');
  await t.expectText('The quiet Italian', '.note');
  await t.snap('3-notes');
  await t.click('link', 'Play the lines');
  await t.click('button', 'Start the lines');
  const lines = linesOf({ slug: 'italian-game', side: 'white' });
  const results = async () => (await saved(t)).run.results.map((r) => (r ? '+' : '-')).join('');
  /** Plays a line from memory, or its first `count` moves. */
  const play = async ({ moves }, count = moves.length) => {
    for (const m of moves.slice(0, count)) {
      await t.expectBoard(`before ${m.san}`, m.before);
      if (m.yours) await t.move(m.from, m.to);
    }
    await t.expectBoard('after the last move', moves[count - 1].after);
  };
  for (const [i, line] of lines.entries()) {
    await t.expectText(`Line ${i + 1} of ${lines.length} · ${line.name}`, STATUS);
    if (i === 0) {
      await t.move('a2', 'a3');
      await t.expect('a wrong move is one miss', async () => (await results()) === '-');
      await t.snap('4-line');
    }
    if (i === 1) {
      await play(line, 4);
      await t.reload();
      await t.expectText('You left partway through a line, so it counts as a miss.', '.gate-card');
      await t.expect('refreshing partway through a line is one miss', async () => (await results()) === '-+-');
      await t.snap('5-left-a-line');
      await t.click('button', 'Continue');
      await t.expectText(`Line 2 of ${lines.length} · ${line.name}`, STATUS);
    }
    await play(line);
    await t.click('button', i < lines.length - 1 ? 'Next line' : 'See the result');
  }
  await t.expectText('You played all 4 lines from memory, with 2 misses. Floor 12, London System, is open.', '.gate-card');
  await t.snap('6-floor-11-cleared');
  await t.reload();
  await t.expectText('Floor cleared', '.gate-card');
  await t.goto('/ascent');
  await t.expectText('Floor 12 of 20', '.floor-card');
  await t.expect('floor 11 is saved as cleared', async () => (await saved(t)).cleared.length === 11);
  await t.snap('7-floor-12-open');

  await t.click('link', 'Read the notes');
  const openings = [['london-system', 'white'], ['queens-gambit-declined', 'black'], ['caro-kann', 'white'], ['sicilian-alapin', 'white']];
  for (const [i, [slug, side]] of openings.entries()) {
    await t.click('link', 'Play the lines');
    await t.click('button', 'Start the lines');
    const all = linesOf({ slug, side });
    for (const [n, line] of all.entries()) {
      await t.expectText(`Line ${n + 1} of ${all.length} · ${line.name}`, STATUS);
      await play(line);
      await t.click('button', n < all.length - 1 ? 'Next line' : 'See the result');
    }
    await t.expect(`floor ${12 + i} is cleared`, async () => (await saved(t)).cleared.length === 12 + i);
    if (i < openings.length - 1) await t.click('link', `Go to floor ${13 + i}`);
  }
  await t.expectText('Floor 16, Two rooks, is open.', '.gate-card');
  await t.snap('8-floor-15-beaten');
  await t.click('link', '← The tower');
  await t.expectText('Floor 16 of 20', '.floor-card');
  await t.snap('9-floor-16-open');
  await t.click('link', 'Skip to the positions');

  for (let floor = 16; floor <= 20; floor++) {
    const positions = floor === 20 ? 4 : 3;
    await t.click('button', 'Play the engine');
    for (let i = 1; i <= positions; i++) {
      await t.expectText(`Position ${i} of ${positions}`, STATUS);
      if (floor === 17 && i === 1) {
        await stalemate(t);
        await t.expectText('Stalemate', STATUS);
        await t.expect('a stalemate is a miss', async () => (await results()) === '-');
        await t.snap('10-stalemate');
      } else {
        await win(t);
        await t.expectText('Checkmate', STATUS);
        if (floor === 20) await t.snap(`11-boss-${i}`);
      }
      await t.click('button', i < positions ? 'Next position' : 'See the result');
    }
    await t.expect(`floor ${floor} is cleared`, async () => (await saved(t)).cleared.length === floor);
    if (floor === 20) break;
    await t.click('link', `Go to floor ${floor + 1}`);
    await t.click('link', 'Skip to the positions');
  }
  await t.expectText('You won 4 of 4. That’s all 20 floors.', '.gate-card');
  await t.snap('12-tower-climbed');
  const before = JSON.stringify(await saved(t));
  await t.reload();
  await t.expect('everything is still saved after a refresh', async () => JSON.stringify(await saved(t)) === before);
  await t.click('link', '← The tower');
  await t.expectText('Floor 20 of 20', '.floor-card');
  await t.expectText('Cleared. Best score: 4 of 4', '.floor-card');
  await t.snap('13-all-cleared');
}
