// Ascent: read floor 1's lesson, fail its gate, then clear it with two misses, one by refreshing and one by leaving.
import { identify, solve, STATUS, wrongMove } from '../puzzle-board.mjs';

const KEY = 'torre:ascent:v1';
const run = async (t) => (await t.stored(KEY))?.run;
const results = async (t) => ((await run(t))?.results ?? []).map((r) => (r ? '+' : '-')).join('');

/** The gate's next puzzle, once it's on the board and saved as open. */
async function dealt(t) {
  const puzzle = await identify(t);
  await t.expect(`puzzle ${puzzle.id} is saved as open`, async () => (await run(t))?.open?.id === puzzle.id);
  return puzzle;
}

export default async function (t) {
  await t.goto('/');
  await t.click('link', 'Ascent');
  await t.expectText('Floor 1 of 15', '.floor-card');
  await t.snap('1-tower');
  await t.click('button', 'Floor 2, Count the defenders, locked');
  await t.expectText('Clear floor 1, Loose pieces, to open it.', '.floor-card');
  await t.goto('/ascent/2/gate');
  await t.expectText('Count the defenders is locked');
  await t.click('link', 'Back to the tower');

  await t.click('link', 'Start the lesson');
  await t.expectText('Step 1 of', '.study__panel');
  await t.snap('2-lesson');
  const done = () => t.read(() => [...document.querySelectorAll('.study__panel a, .study__panel button')].map((e) => e.textContent));
  for (;;) {
    const next = await t.until('a move to find, or the end of the step', async () => {
      const names = await done();
      if (names.includes('Go to the puzzles')) return 'end';
      if (names.includes('Next step')) return 'step';
      return (await t.read(() => document.querySelector('.study__panel button:not(:disabled)')?.textContent === 'Show move')) && 'move';
    });
    if (next === 'end') break;
    await t.click('button', next === 'step' ? 'Next step' : 'Show move');
  }
  await t.click('link', 'Go to the puzzles');
  await t.expectText('You can miss up to 2', '.gate-card');
  await t.expect('nothing has started yet', async () => (await run(t)) == null);

  await t.click('button', 'Start the puzzles');
  for (let i = 1; i <= 3; i++) {
    const wrong = wrongMove(await dealt(t));
    await t.move(wrong.from, wrong.to);
    await t.expectText('Not the move', STATUS);
    if (i === 1) await t.snap('3-first-miss');
    await t.click('button', i < 3 ? 'Next puzzle' : 'See the result');
  }
  await t.expectText('Floor failed', '.gate-card');
  await t.expect('nothing is cleared', async () => (await t.stored(KEY)).cleared.length === 0);
  await t.snap('4-failed');

  await t.click('button', 'Try again');
  await solve(t, await dealt(t));
  await t.click('button', 'Next puzzle');
  await dealt(t);
  await t.reload();
  await t.expectText('You left a puzzle on the board, so it counts as a miss.', '.gate-card');
  await t.expect('the refresh counted one miss', async () => (await results(t)) === '+-');
  await t.reload();
  await t.expect('and another refresh counts nothing more', async () => (await results(t)) === '+-' && (await run(t)).open === null);
  await t.click('button', 'Continue');
  await dealt(t);
  await t.click('link', 'Puzzles');
  await t.expect('leaving counted one miss', async () => (await results(t)) === '+--');
  await t.click('link', 'Ascent');
  await t.expectText('3 of 8 done, 2 missed.', '.floor-card');
  await t.snap('5-two-misses');

  await t.click('link', 'Continue');
  await t.click('button', 'Continue');
  for (let i = 4; i <= 8; i++) {
    await solve(t, await dealt(t));
    await t.expectText('Solved!', STATUS);
    if (i < 8) await t.click('button', 'Next puzzle');
  }
  await t.expect('the floor is cleared with 6', async () => JSON.stringify((await t.stored(KEY)).cleared) === '[6]');
  await t.click('button', 'See the result');
  await t.expectText('Floor cleared', '.gate-card');
  await t.reload();
  await t.expectText('Floor cleared', '.gate-card');
  await t.snap('6-cleared');
  await t.click('link', 'Go to floor 2');
  await t.expectText('Step 1 of 3'); // the card you came from names floor 2 too, so wait for its lesson
  await t.expectText('Count the defenders');
  await t.click('link', '← The tower');
  await t.expectText('Floor 2 of 15', '.floor-card');
  await t.expectText('11 / 15', 'section[aria-label="Daily Quest"]');
  await t.expectText('1 / 1', 'section[aria-label="Daily Quest"]');
  await t.snap('7-floor-2-open');

  // Four more tries in the trainer finish the quest, and settle the rating on the way.
  await t.click('link', 'Puzzles');
  for (let i = 12; i <= 15; i++) {
    await identify(t);
    await t.click('button', 'Hint');
    await t.expect(`${i} puzzles tried`, async () => (await t.stored('torre:puzzles:v1')).history.length === i);
    if (i < 15) await t.click('button', 'Next puzzle');
  }
  await t.expectText('Daily Quest complete', '.system');
  await t.expectText('You start at rank', '.system');
  await t.snap('8-pop-ups');
  await t.reload();
  await t.expectText('Daily Quest complete', '.system');
  await t.click('button', 'Dismiss');
  await t.click('button', 'Dismiss');
  await t.expect('both pop-ups are gone', async () => (await t.text('.system')) === '');
  await t.reload();
  await t.expect('and stay gone', async () => (await t.text('.system')) === '');
}
