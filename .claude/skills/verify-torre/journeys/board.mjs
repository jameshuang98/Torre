// Free board: click and drag moves, illegal moves, stepping, undo, flip, promotion, checkmate.
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
const AFTER_E4_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR';
const STATUS = '.study__panel [role=status]';

/** The first row of squares touches the top of the frame: the board isn't shifted or clipped. */
const expectBoardInFrame = (t, when) =>
  t.expect(`the board fills its frame ${when}`, () =>
    t.read(() => {
      const top = (el) => el.getBoundingClientRect().top;
      const rows = [...document.querySelectorAll('.board [data-square]')].map(top);
      return Math.abs(Math.min(...rows) - top(document.querySelector('.board'))) < 1;
    }),
  );

export default async function (t) {
  await t.goto('/');
  await t.click('link', 'Board');
  await t.expectBoard('the start position is set up', START);
  await t.expectText('White to move.', STATUS);

  await t.move('e2', 'e5');
  await t.expectBoard('an illegal move changes nothing', START);
  await t.move('e2', 'e4');
  await t.expectText('Black to move.', STATUS);
  await t.drag('e7', 'e5');
  await t.expectBoard('1. e4 e5 is on the board', AFTER_E4_E5);
  await t.expectText('1. e4 e5', '.movelist');

  await t.press('ArrowLeft');
  await t.expectText('Viewing an earlier position.');
  await t.press('ArrowRight');
  await t.expectBoard('stepping forward returns to the last move', AFTER_E4_E5);
  await t.click('button', 'Undo');
  await t.expectText('Black to move.', STATUS);
  await t.click('button', 'Flip');
  await t.expect('Black is at the bottom', () =>
    t.read(() => {
      const top = (s) => document.querySelector(`[data-square="${s}"]`).getBoundingClientRect().top;
      return top('a8') > top('a1');
    }),
  );
  await t.snap('1-flipped');

  await t.click('button', 'New game');
  await t.expectBoard('New game resets the board', START);
  for (const [from, to] of [['h2', 'h4'], ['g7', 'g5'], ['h4', 'g5'], ['h7', 'h6'], ['g5', 'h6'], ['g8', 'f6'], ['h6', 'h7'], ['f6', 'g8']]) {
    const before = await t.board();
    await t.move(from, to);
    await t.until(`${from}-${to} to be played`, async () => (await t.board()) !== before);
  }
  await t.move('h7', 'g8');
  await t.expectText('Promote to', '[role=dialog]');
  await t.click('button', 'Queen');
  await t.expectText('hxg8=Q', '.movelist');
  await expectBoardInFrame(t, 'after a promotion on the bottom row');
  await t.snap('2-promotion');

  await t.click('button', 'New game');
  await t.expectBoard('the board is reset again', START);
  for (const [from, to] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) {
    const before = await t.board();
    await t.move(from, to);
    await t.until(`${from}-${to} to be played`, async () => (await t.board()) !== before);
  }
  await t.expectText('Checkmate. Black wins.', STATUS);
  await t.snap('3-checkmate');

  await t.goto('/board');
  await t.expectBoard('a fresh board is open', START);
  const focused = () => t.read(() => document.activeElement?.closest('[data-square]')?.dataset.square);
  for (let i = 0; i < 60 && (await focused()) !== 'a1'; i++) await t.press('Tab');
  await t.expect('Tab reaches the a1 rook', async () => (await focused()) === 'a1');
  await expectBoardInFrame(t, 'after tabbing to a bottom-row piece');
}
