// Practice mode: a wrong move, a hint, "Show move", then the rest of the main line from memory.
import { Chess } from 'chess.js';

const STATUS = '.study__panel [role=status]';

export default async function (t) {
  await t.goto('/library/italian-game');
  // Read the line from the study view, as a user would, then replay it in practice.
  const sans = await t.expect('the main line is listed', async () => {
    const list = await t.read(() => [...document.querySelectorAll('button.movelist__move')].map((b) => b.firstChild.textContent));
    return list.length > 0 && list;
  });
  const chess = new Chess();
  const line = sans.map((san) => {
    const m = chess.move(san);
    return { san, from: m.from, to: m.to, color: m.color, placement: chess.fen().split(' ')[0] };
  });
  const yours = line.filter((m) => m.color === 'w').length;

  await t.click('button', 'Practice this line');
  await t.expectText('Your move as White', STATUS);
  await t.expectText('The line starts here.', '.movelist');
  await t.move('a2', 'a3');
  await t.expectText('Not the move in this line.', STATUS);
  await t.snap('1-wrong-move');

  let turn = 0;
  for (const [i, m] of line.entries()) {
    if (m.color === 'w') {
      turn++;
      await t.until('your turn', async () => (await t.text(STATUS)).includes('Your move as White'));
      if (turn === 2) {
        await t.click('button', 'Hint');
        await t.expect('the hint button is used up', () =>
          t.read(() => [...document.querySelectorAll('button')].some((b) => b.textContent === 'Hint' && b.disabled)),
        );
      }
      if (turn === 3) await t.click('button', 'Show move');
      else await t.move(m.from, m.to);
    }
    // Black replies by itself 600 ms after a right move, so check the settled position after the reply.
    const reply = line[i + 1];
    if (m.color === 'b') await t.expectBoard(`you played ${line[i - 1].san} and the app replied ${m.san}`, m.placement);
    else if (!reply) await t.expectBoard(`you played ${m.san}`, m.placement);
  }
  await t.expectText('Line complete', STATUS);
  await t.expectText(`${yours - 3} of ${yours} moves on the first try.`, STATUS);
  await t.snap('2-complete');
  await t.click('button', 'Back to study');
  await t.expectText('Practice this line', '.study__panel');
}
