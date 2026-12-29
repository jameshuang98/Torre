// Opening reviews: add an opening, pass one position, miss one by a wrong move and one by a hint, then come back on later days.
import { answer, answersIn, asked, STATUS } from '../opening-lines.mjs';

const KEY = 'torre:drills:v1';
const LEVEL = '.mastery [aria-current]'; // the track names every level, so read the one you're at
const cards = async (t) => Object.values((await t.stored(KEY))?.cards ?? {});
const saved = (t, n) => t.expect(`${n} ${n === 1 ? 'position is' : 'positions are'} saved`, async () => (await cards(t)).length === n);

export default async function (t) {
  const caro = answersIn({ slug: 'caro-kann', side: 'white' });

  await t.goto('/library/review');
  await t.expectText('Your repertoire is empty');
  await t.goto('/library/caro-kann');
  await t.expectText('Seen', LEVEL);
  await t.click('button', '+ Add to repertoire');
  await t.click('link', '← Library');
  await t.expectText('10 new', '.review-card');
  await t.snap('1-library');
  await t.click('link', 'Start review');

  // Right first time.
  await t.expectText('Your move as White', STATUS);
  await t.expect('the question does not name the opening', async () => !(await t.text()).includes('Caro-Kann'));
  await t.expect('nothing is saved yet', async () => (await cards(t)).length === 0);
  await asked(t, caro);
  await t.drag('e2', 'e5'); // it can't go there: a slip of the hand, not an answer
  await answer(t, caro);
  await t.expectText('Right first time. It comes back in 3 days.', STATUS);
  await saved(t, 1);
  await t.click('button', 'Next position');

  // A wrong move is a miss at once, and refreshing doesn't undo it.
  await asked(t, caro);
  await t.expectText('Black played 1... c6', STATUS);
  await t.snap('2-question');
  await t.move('a2', 'a3');
  await saved(t, 2);
  await t.snap('3-wrong-move');
  await t.reload();
  await saved(t, 2);
  await t.expect('the refresh kept the miss', async () => (await cards(t)).filter((c) => !c.right).length === 1);
  await t.expect('and went on to the next position', async () => (await caro.get(await t.board()))?.length === 3);

  // Three right moves here: play the last of them, and see the other two.
  const three = await asked(t, caro);
  const trap = three.find((m) => m.san === 'Nc3');
  await t.move(trap.from, trap.to);
  await t.expectText('Right first time', STATUS);
  await t.expectText('Also right in your repertoire', '.study__panel');
  await t.expectText('3. e5', '.study__panel');
  await t.expectText('3. exd5', '.study__panel');
  await t.snap('4-other-right-moves');
  await t.click('button', '3. e5 Advance Variation (Short System)');
  await t.expectText('takes the f6 square away', '.note');
  await t.click('button', 'Next position');

  // A hint is a miss too.
  await asked(t, caro);
  await t.click('button', 'Hint');
  await t.expect('the hint counts as a miss', async () => (await cards(t)).filter((c) => !c.right).length === 2);
  await answer(t, caro);
  await t.expectText('tomorrow', STATUS);
  await t.click('button', 'Next position');

  for (let i = 5; i <= 10; i++) {
    await answer(t, caro);
    if (i < 10) await t.click('button', 'Next position');
  }
  await saved(t, 10);
  await t.click('button', 'Next position');
  await t.expectText('Done for today');
  await t.expectText('You reviewed 10 positions: 8 right first time, 2 missed.');
  await t.snap('5-done');
  await t.reload();
  await t.expectText('Done for today');

  // The next day only the two misses are due, with the 7 positions left to learn.
  await t.goto('/library');
  await t.expectText('Nothing', '.review-card');
  await t.travel(1);
  await t.expectText('2 due', '.review-card');
  await t.expectText('7 new', '.review-card');
  await t.snap('6-next-day');
  await t.click('link', 'Start review');
  await t.expect('a missed position comes first', async () => (await asked(t, caro))[0].san === 'd4');
  for (let i = 1; i <= 9; i++) {
    await answer(t, caro);
    await t.click('button', 'Next position');
  }
  await saved(t, 17);
  await t.goto('/library/caro-kann');
  await t.expectText('Drilled', LEVEL);
  await t.snap('7-drilled');

  // Two days after that, the eight you got right on the first day are back.
  await t.goto('/library');
  await t.travel(2);
  await t.expectText('8 due', '.review-card');
}
