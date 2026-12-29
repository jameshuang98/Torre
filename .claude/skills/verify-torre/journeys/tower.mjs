// The whole climb: floors 1 to 9, the boss, and then floor 11, the first opening floor. It takes about 3 minutes.
import { linesOf } from '../opening-lines.mjs';
import { identify, solve, STATUS } from '../puzzle-board.mjs';

export const timeout = 360000;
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
  await t.expectText('Floor 11 of 15', '.floor-card');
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
  await t.expectText('Floor 12 of 15', '.floor-card');
  await t.expect('floor 11 is saved as cleared', async () => (await saved(t)).cleared.length === 11);
  await t.snap('7-floor-12-open');
}
