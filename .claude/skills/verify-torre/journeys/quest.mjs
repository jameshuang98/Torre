// The Daily Quest on a day with fewer than 10 opening reviews due: all of them, 15 puzzles and a floor attempt finish it.
import { answer, answersIn } from '../opening-lines.mjs';
import { identify, STATUS, wrongMove } from '../puzzle-board.mjs';

const QUEST = 'section[aria-label="Daily Quest"]';

export default async function (t) {
  const alapin = answersIn({ slug: 'sicilian-alapin', side: 'white' });
  const review = async (n) => {
    await t.goto('/library/review');
    for (let i = 1; i <= n; i++) {
      await answer(t, alapin);
      await t.click('button', 'Next position');
    }
  };

  await t.goto('/ascent');
  await t.expect('with nothing due, the reviews are already done', async () => /no openings due/i.test(await t.text(QUEST)));
  await t.goto('/library/sicilian-alapin');
  await t.click('button', '+ Add to repertoire');
  await t.goto('/ascent');
  await t.expectText('0 / 10', QUEST);
  await review(10);
  await t.goto('/ascent');
  await t.expectText('10 / 10', QUEST);

  await t.travel(1);
  await t.expectText('0 / 5', QUEST);
  await t.snap('1-five-due');
  await review(5);

  await t.goto('/ascent/1/gate');
  await t.click('button', 'Start the puzzles');
  for (let i = 1; i <= 3; i++) {
    const wrong = wrongMove(await identify(t));
    await t.move(wrong.from, wrong.to);
    await t.expectText('Not the move', STATUS);
    await t.click('button', i < 3 ? 'Next puzzle' : 'See the result');
  }
  await t.click('link', 'Puzzles');
  for (let i = 4; i <= 15; i++) {
    await identify(t);
    await t.click('button', 'Hint');
    await t.until(`${i} puzzles tried`, async () => (await t.stored('torre:puzzles:v1')).history.length === i);
    if (i === 14) await t.expect('the quest waits for the last puzzle', async () => !(await t.text('.system')).includes('Daily Quest'));
    if (i < 15) await t.click('button', 'Next puzzle');
  }
  await t.expectText('Daily Quest complete', '.system');
  await t.goto('/ascent');
  await t.expectText('5 / 5', QUEST);
  await t.snap('2-complete');
}
