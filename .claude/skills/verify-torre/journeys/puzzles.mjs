// Puzzle trainer: solve one rated puzzle, fail the next, and check the rating is saved.
import { Chess } from 'chess.js';

const STATUS = '.study__panel [role=status]';
const PROMOTION = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' };
const placement = (chess) => chess.fen().split(' ')[0];
const uci = (s) => ({ from: s.slice(0, 2), to: s.slice(2, 4), promotion: s[4] });

/** The puzzle isn't named on screen, so match the board to the data files the page loaded. */
async function identify(t) {
  await t.until('the opponent’s first move', async () => / played \d+\./.test(await t.text(STATUS)));
  const rows = await t.read(async () => {
    const urls = performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /\/puzzles\/r\d+\.json/.test(n));
    const files = await Promise.all([...new Set(urls)].map((u) => fetch(u).then((r) => r.json())));
    return files.flatMap((f) => f.rows.map(([id, fen, moves, rating]) => ({ id, fen, moves, rating })));
  });
  const byBoard = new Map();
  for (const row of rows) {
    const chess = new Chess(row.fen);
    chess.move(uci(row.moves.split(' ')[0]));
    byBoard.set(placement(chess), [...(byBoard.get(placement(chess)) ?? []), row]);
  }
  // Poll: the board still shows the old position while the first move slides into place.
  const found = await t.until('a puzzle in the data that matches the board', async () => byBoard.get(await t.board()));
  if (found.length !== 1) throw new Error(`${found.length} puzzles share this position: run the journey again`);
  const [puzzle] = found;
  const chess = new Chess(puzzle.fen);
  const moves = puzzle.moves.split(' ').map(uci);
  chess.move(moves[0]);
  t.note(`info puzzle ${puzzle.id}, rated ${puzzle.rating}, ${moves.length - 1} moves to go`);
  return { ...puzzle, chess, solution: moves.slice(1) };
}

async function play(t, move) {
  await t.move(move.from, move.to);
  if (move.promotion) await t.click('button', PROMOTION[move.promotion]);
}

export default async function (t) {
  await t.goto('/');
  await t.click('link', 'Puzzles');
  await t.expectText('No puzzles yet', '.puzzle-stats');

  const first = await identify(t);
  await t.expectText('Rated puzzle', STATUS);
  await t.snap('1-new-puzzle');
  for (const [i, move] of first.solution.entries()) {
    first.chess.move(move);
    // Even entries are yours. The app replies 400 ms after a right move, so check the settled position after the reply.
    if (i % 2 === 0) await play(t, move);
    if (i % 2 === 1 || i === first.solution.length - 1) {
      await t.expectBoard(`${i % 2 === 0 ? 'you played' : 'the app replied'} ${move.from}-${move.to}`, placement(first.chess));
    }
  }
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
  const right = second.solution[0];
  const wrong = second.chess
    .moves({ verbose: true })
    .find((m) => !m.promotion && !m.san.includes('#') && !(m.from === right.from && m.to === right.to));
  if (!wrong) throw new Error('this puzzle has no wrong move to try: run the journey again');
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
