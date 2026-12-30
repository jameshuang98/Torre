// Your games: import, one review with the real engine, and puzzles from your own blunders.
// Lichess and Chess.com turn away automated browsers, so a sample game stands in for Lichess's answer. The rest is real.
import { Chess } from 'chess.js';
import { answer, LOST, ME } from '../sample-games.mjs';

const GAMES = 'torre:games:v1';
const STATUS = '.study__panel [role=status]';
const QUEST = 'section[aria-label="Daily Quest"]';

export default async function (t) {
  await t.goto('/games');
  await t.read((body) => {
    const real = window.fetch;
    window.asked = [];
    window.fetch = (url, init) => {
      if (!/^https:\/\/(lichess\.org|api\.chess\.com)\//.test(String(url))) return real(url, init);
      window.asked.push(String(url));
      return Promise.resolve(new Response(body));
    };
  }, answer(Date.now()));
  await t.fill('textbox', 'Your Lichess username', ME);
  await t.click('button', 'Get games');
  await t.expectText('Your latest 2 games from Lichess.');
  const asked = await t.read(() => window.asked);
  if (asked.length !== 1 || !asked[0].includes('perfType=blitz,rapid,correspondence')) throw new Error(`asked for ${asked}`);
  await t.snap('1-games');

  await t.click('link', 'Review the game against them_1');
  await t.until('part of the ridge', () => t.read(() => (document.querySelector('.ridge__line')?.getAttribute('d').length ?? 0) > 250), 20000);
  await t.snap('2-reviewing');
  await t.until('the first blunder', async () => /You played/.test(await t.text('.study__panel')), 60000);
  const { blunders } = (await t.stored(GAMES)).games[0].review;
  t.note(`info ${blunders.map((b) => `${b.played} ${b.from}% to ${b.to}%`).join(', ')}`);
  await t.expectText('14... bxa3 takes your rook with a pawn', '.reasons');
  await t.snap('3-rook-for-a-pawn');
  const flags = await t.read(() => [...document.querySelectorAll('.flag')].map((f) => f.getAttribute('aria-label')));
  await t.click('button', flags.find((label) => label.endsWith('22. Ne5')));
  await t.expectText('it attacks your queen on h5 and your rook on d3', '.reasons');
  await t.snap('4-fork');
  await t.click('button', flags.at(-1));
  await t.expectText('28. Re7+ Kxe7 29. Qd7#', '.reasons');
  await t.snap('5-missed-mate');

  await t.reload();
  await t.expectText('14... bxa3 takes your rook with a pawn', '.reasons');
  const engine = await t.read(() => performance.getEntriesByType('resource').filter((e) => /\.wasm$/.test(e.name)).length);
  if (engine > 0) throw new Error('a reviewed game was analyzed again');

  // Solve every puzzle but the last, and miss that one.
  await t.goto('/games');
  await t.click('link', 'Solve them');
  const total = Number(await t.until('how many are new', async () => /(\d+)\s*New/i.exec(await t.text('.puzzle-stats'))?.[1]));
  if (total < 2) throw new Error(`only ${total} puzzles`);
  const solution = async () => {
    await t.until('the opponent’s move', async () => / played \d+\./.test(await t.text(STATUS)));
    const board = await t.until('a blunder that matches the board', async () => {
      const shown = await t.board();
      return blunders.find((b) => b.fen.startsWith(`${shown} `));
    });
    const [uci] = board.best;
    return { board, from: uci.slice(0, 2), to: uci.slice(2, 4) };
  };
  for (let i = 1; i < total; i++) {
    const { from, to } = await solution();
    await t.move(from, to);
    await t.expectText('Solved!', STATUS);
    await t.expectText('won’t come back', '.puzzle-outcome');
    if (i === 1) await t.snap('6-solved');
    await t.click('button', 'Next puzzle');
  }
  const { board } = await solution();
  await t.move(board.played.slice(0, 2), board.played.slice(2, 4)); // the same mistake again
  await t.expectText('Not the move', STATUS);
  await t.expectText('It comes back tomorrow.', '.puzzle-outcome');
  await t.snap('7-missed');
  await t.click('button', 'Finish');
  await t.expectText(`You tried ${total} puzzles from your games: ${total - 1} solved, 1 missed.`);

  // They count for the quest, and nothing else.
  await t.goto('/ascent');
  await t.expectText(`${total} / 15`, QUEST);
  const rated = await t.stored('torre:puzzles:v1');
  if (rated !== null && rated.history.length > 0) throw new Error('a puzzle from your games was rated');
  await t.read((card) => document.querySelector(card).scrollIntoView({ block: 'end' }), QUEST);
  await t.snap('8-quest');

  await t.travel(1);
  await t.expectText('0 / 15', QUEST);
  await t.goto('/games');
  await t.expectText('1 due', '.review-card');
  await t.click('link', 'Solve them');
  const back = await solution();
  if (back.board.fen !== board.fen) throw new Error('the wrong puzzle came back');
  await t.move(back.from, back.to);
  await t.expectText('Solved!', STATUS);
  await t.expectText('It comes back in', '.puzzle-outcome');
  await t.snap('9-came-back');

  // The sample really is the game the notes describe.
  const chess = new Chess();
  for (const san of LOST.split(' ')) chess.move(san);
  if (!chess.isCheckmate()) throw new Error('the sample game should end in checkmate');
}
