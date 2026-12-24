// Puzzle trainer: solve one rated puzzle, fail the next, and check the rating is saved.
import { identify, solve, STATUS, wrongMove } from '../puzzle-board.mjs';

export default async function (t) {
  await t.goto('/');
  await t.click('link', 'Puzzles');
  await t.expectText('No puzzles yet', '.puzzle-stats');

  const first = await identify(t);
  await t.expectText('Rated puzzle', STATUS);
  await t.snap('1-new-puzzle');
  await solve(t, first);
  await t.expectText('Solved!', STATUS);
  await t.expectText('Your rating', '.puzzle-outcome');
  const solved = await t.expect('the solve is saved and raises the rating', async () => {
    const [attempt, ...rest] = (await t.stored('torre:puzzles:v1'))?.history ?? [];
    return rest.length === 0 && attempt?.id === first.id && attempt.solved && attempt.ratingAfter > attempt.ratingBefore && attempt;
  });
  await t.snap('2-solved');

  await t.click('button', 'Next puzzle');
  await t.expectText('Rated puzzle', STATUS);
  const second = await identify(t);
  const wrong = wrongMove(second);
  await t.move(wrong.from, wrong.to);
  await t.expectText('Not the move', STATUS);
  await t.expect('the miss is saved and lowers the rating', async () => {
    const history = (await t.stored('torre:puzzles:v1'))?.history ?? [];
    const attempt = history.find((a) => a.id === second.id);
    return history.length === 2 && attempt && !attempt.solved && attempt.ratingAfter < solved.ratingAfter;
  });
  await t.click('button', 'View solution');
  await t.expectText('Next:', STATUS);
  await t.snap('3-solution');

  const stats = await t.text('.puzzle-stats');
  await t.reload();
  await t.expect('rating, streak and results survive a reload', async () => (await t.text('.puzzle-stats')) === stats);
  await t.click('button', 'Harder');
  await t.expect('the difficulty is saved', async () => (await t.stored('torre:puzzles:v1'))?.prefs.difficulty === 'harder');
  await t.snap('4-after-reload');
}
