// @vitest-environment happy-dom
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router';
import {
  getAscentProgress,
  openPuzzle,
  resetAscentCache,
  settlePuzzle,
  startRun,
  STORAGE_KEY,
} from '../../ascent/store';
import sample from '../../puzzles/fixtures/sample-puzzles.json';
import { parseUci } from '../../puzzles/line';
import { createPuzzleLoader } from '../../puzzles/loader';
import { getPuzzleProgress, recordAttempt, resetPuzzleProgressCache } from '../../puzzles/store';
import type { PuzzleBandFile, PuzzleRow } from '../../puzzles/types';
import AscentPage from './AscentPage';
import GatePage from './GatePage';
import LessonPage from './LessonPage';
import { lessonFor } from './lessons';
import { SystemNotices } from './SystemNotices';

/** The fixture puzzles, as if they were all rated 650 with a hanging piece: floor 1 deals them. */
const rows = (sample as PuzzleBandFile).rows.map(
  ([id, fen, moves, , popularity, plays, , tags]): PuzzleRow => [id, fen, moves, 650, popularity, plays, 'hangingPiece', tags],
);
const FILES: Record<string, unknown> = {
  'index.json': {
    version: 1,
    total: rows.length,
    bands: [{ min: 600, max: 700, file: 'all.json', count: rows.length }],
    themes: { hangingPiece: rows.length },
  },
  'all.json': { version: 1, min: 600, max: 700, rows },
};
const json = { headers: { 'content-type': 'application/json' } };
const newLoader = () =>
  createPuzzleLoader({ baseUrl: '/', fetch: async (url) => new Response(JSON.stringify(FILES[url.slice(1)]), json) });

/** Opens a page the way the app does, in StrictMode, whose extra mount must not cost anything. */
function open(path: string) {
  return render(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <Link to="/elsewhere">Elsewhere</Link>
        <Routes>
          <Route path="/ascent" element={<AscentPage />} />
          <Route path="/ascent/:floor" element={<LessonPage />} />
          <Route path="/ascent/:floor/gate" element={<GatePage loader={newLoader()} />} />
          <Route path="/elsewhere" element={<p>Somewhere else</p>} />
        </Routes>
      </MemoryRouter>
    </StrictMode>,
  );
}

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const link = (name: string) => screen.queryByRole('link', { name });
const run = () => getAscentProgress().run;
const history = () => getPuzzleProgress().history;
const play = (results: string) => {
  for (const r of results) {
    const { floor, results: done } = run()!;
    openPuzzle(floor, done.length, { id: `q${history().length}`, puzzleRating: 650, themes: ['hangingPiece'] });
    settlePuzzle(`q${history().length}`, { solved: r === '+', ms: 1 });
  }
};
const clear = (floor: number) => {
  startRun(floor);
  play('++++++++');
};

const square = (container: HTMLElement, name: string) => container.querySelector<HTMLElement>(`[data-square="${name}"]`)!;
function move(container: HTMLElement, from: string, to: string) {
  fireEvent.click(square(container, from));
  fireEvent.click(square(container, to));
}
/** Waits until it's your move on the gate's board. */
const yourTurn = () => waitFor(() => expect(button('Hint').disabled).toBe(false), { timeout: 3000 });
async function missOne() {
  await yourTurn();
  click('Hint');
}

beforeEach(() => {
  localStorage.clear();
  resetAscentCache();
  resetPuzzleProgressCache();
});
afterEach(cleanup);

describe('the gate', () => {
  it('starts nothing by itself: not when you open it, and not when a run is waiting', async () => {
    const first = open('/ascent/1/gate');
    expect(button('Start the puzzles')).toBeTruthy();
    await new Promise((r) => setTimeout(r, 50));
    expect(run()).toBeNull();
    first.unmount();

    startRun(1);
    play('+-');
    open('/ascent/1/gate');
    expect(screen.getByText('2 of 8 done, 1 missed')).toBeTruthy();
    await new Promise((r) => setTimeout(r, 50));
    expect(run()).toEqual({ floor: 1, results: [true, false], open: null });
    click('Continue');
    await yourTurn();
    expect(run()!.open).not.toBeNull();
  });

  it('counts leaving mid-puzzle as one miss, at once', async () => {
    open('/ascent/1/gate');
    click('Start the puzzles');
    await yourTurn();
    const { id } = run()!.open!;
    expect(history()).toHaveLength(0);
    fireEvent.click(link('Elsewhere')!);
    expect(screen.getByText('Somewhere else')).toBeTruthy();
    expect(run()).toEqual({ floor: 1, results: [false], open: null });
    expect(history()).toHaveLength(1);
    expect(history()[0]).toMatchObject({ id, solved: false });
  });

  it('is free to leave between puzzles', async () => {
    open('/ascent/1/gate');
    click('Start the puzzles');
    await missOne();
    expect(screen.getByText('You can stop here and go on later.')).toBeTruthy();
    fireEvent.click(link('Elsewhere')!);
    expect(run()).toEqual({ floor: 1, results: [false], open: null });
    expect(history()).toHaveLength(1);
  });

  it('counts a refresh mid-puzzle as one miss, says so, and waits for you', () => {
    startRun(1);
    openPuzzle(1, 0, { id: 'left', puzzleRating: 650, themes: [] });
    resetAscentCache(); // the page reloads: nothing had a chance to clean up
    open('/ascent/1/gate').unmount();
    open('/ascent/1/gate');
    expect(run()).toEqual({ floor: 1, results: [false], open: null });
    expect(history().map((a) => a.id)).toEqual(['left']);
    cleanup();

    openPuzzle(1, 1, { id: 'left2', puzzleRating: 650, themes: [] });
    open('/ascent/1/gate');
    expect(screen.getByText('You left a puzzle on the board, so it counts as a miss.')).toBeTruthy();
    expect(screen.getByText('2 of 8 done, 2 missed')).toBeTruthy();
    expect(button('Continue')).toBeTruthy();
  });

  it('can be cleared, which opens the next floor, and keeps showing the result', async () => {
    startRun(1);
    play('+++-+++');
    const { container, unmount } = open('/ascent/1/gate');
    click('Continue');
    await yourTurn();
    const moves = rows.find(([id]) => id === run()!.open!.id)![2].split(' ').map((m) => parseUci(m)!);
    for (let i = 1; i < moves.length; i += 2) {
      if (i > 1) await yourTurn();
      move(container, moves[i]!.from, moves[i]!.to);
      if (moves[i]!.promotion) click(/queen/i);
    }
    await waitFor(() => expect(getAscentProgress().cleared).toEqual([7]));
    click('See the result');
    expect(screen.getByText('Floor cleared')).toBeTruthy();
    expect(link('Go to floor 2')).toBeTruthy();
    unmount();
    open('/ascent/1/gate');
    expect(screen.getByText('Floor cleared')).toBeTruthy();
    expect(run()!.results).toHaveLength(8);
  });

  it('fails on the third miss and offers another try', async () => {
    open('/ascent/1/gate');
    click('Start the puzzles');
    await missOne();
    click('Next puzzle');
    await missOne();
    click('Next puzzle');
    await missOne();
    click('See the result');
    expect(screen.getByText('Floor failed')).toBeTruthy();
    expect(screen.getByText(/Floor 2 stays locked/)).toBeTruthy();
    expect(link('Review the lesson')).toBeTruthy();
    click('Try again');
    await yourTurn();
    expect(run()!.results).toEqual([]);
    expect(run()!.open).not.toBeNull();
  }, 15_000);

  it('says the puzzle no longer counts when another tab settled it', async () => {
    open('/ascent/1/gate');
    click('Start the puzzles');
    await yourTurn();
    const { id } = run()!.open!;
    const otherTab = { ...getAscentProgress(), run: { floor: 1, results: [false], open: null } };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(otherTab));
    fireEvent(window, new StorageEvent('storage', { key: STORAGE_KEY }));
    expect(screen.getByText(/opened in another tab/)).toBeTruthy();
    click('Hint');
    expect(run()!.results).toEqual([false]);
    expect(history().some((a) => a.id === id)).toBe(false); // the other tab rated it
  });
});

describe('a locked floor', () => {
  it.each(['/ascent/3', '/ascent/3/gate'])('shows the lock at %s, and what opens it', (path) => {
    clear(1);
    open(path);
    expect(screen.getByRole('heading', { name: 'The fork is locked' })).toBeTruthy();
    expect(screen.getByText(/Clear floor 2, Count the defenders, to open it/)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    cleanup();
    clear(2);
    open(path);
    expect(screen.queryByText(/is locked/)).toBeNull();
  });

  it('that doesn’t exist says so', () => {
    for (const floor of ['0', '11', 'x', '1.0']) {
      open(`/ascent/${floor}`);
      expect(screen.getByText('No such floor'), floor).toBeTruthy();
      cleanup();
    }
  });
});

describe('the tower', () => {
  it('starts on your floor, names every state, and gives a locked floor no actions', () => {
    clear(1);
    open('/ascent');
    const floors = within(screen.getByRole('list', { name: 'Floors' })).getAllByRole('button');
    expect(floors).toHaveLength(10);
    expect(button('Floor 1, Loose pieces, cleared')).toBeTruthy();
    expect(button('Floor 2, Count the defenders, open').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('heading', { name: 'Count the defenders' })).toBeTruthy();
    expect(link('Start the lesson')?.getAttribute('href')).toBe('/ascent/2');
    expect(link('Skip to the puzzles')?.getAttribute('href')).toBe('/ascent/2/gate');

    click('Floor 10, The Gatekeeper, boss, locked');
    expect(screen.getByText('Clear floor 9, Mate in two, to open it.')).toBeTruthy();
    expect(link('Start the lesson')).toBeNull();
    expect(link('Skip to the puzzles')).toBeNull();

    click('Floor 1, Loose pieces, cleared');
    expect(screen.getByText('Cleared. Best score: 8 of 8')).toBeTruthy();
    expect(link('Start the lesson')).toBeTruthy();
  });

  it('shows a puzzle you left as a miss, but saves nothing', () => {
    startRun(1);
    play('++-');
    openPuzzle(1, 3, { id: 'open', puzzleRating: 650, themes: [] });
    const before = localStorage.getItem(STORAGE_KEY);
    open('/ascent').unmount();
    open('/ascent');
    expect(screen.getByText(/4 of 8 done, 2 missed\. You left a puzzle on the board, so it counts as a miss\./)).toBeTruthy();
    expect(link('Continue')?.getAttribute('href')).toBe('/ascent/1/gate');
    expect(localStorage.getItem(STORAGE_KEY)).toBe(before);
    expect(history()).toHaveLength(3);
  });
});

describe('the lesson', () => {
  it('sets the scene, waits for the move, then explains it and goes on to the puzzles', async () => {
    const steps = lessonFor(1);
    const { container } = open('/ascent/1');
    for (const [i, { title, line, you }] of steps.entries()) {
      expect(screen.getByText(`Step ${i + 1} of ${steps.length}`)).toBeTruthy();
      expect(screen.getByRole('heading', { name: title })).toBeTruthy();
      expect(screen.getByText(line.intro!.text)).toBeTruthy();
      for (const m of line.moves.filter((x) => x.color === you)) {
        await waitFor(() => expect(button('Show move').disabled).toBe(false), { timeout: 2000 });
        if (i % 2 === 0) click('Show move');
        else move(container, m.from, m.to);
        if (m.note) expect(screen.getByText(m.note.text)).toBeTruthy();
      }
      if (i < steps.length - 1) click('Next step');
    }
    expect(link('Go to the puzzles')?.getAttribute('href')).toBe('/ascent/1/gate');
    expect(run()).toBeNull();
  }, 15_000);

  it('takes back a wrong move and lets you try again', () => {
    const { container } = open('/ascent/1');
    const { line } = lessonFor(1)[0]!;
    const right = line.moves[0]!;
    move(container, 'a2', 'a3');
    expect(screen.getByText('Not that move. Try again.')).toBeTruthy();
    expect(screen.getByText(line.intro!.text)).toBeTruthy();
    move(container, right.from, right.to);
    expect(screen.getByText('Correct!')).toBeTruthy();
  });
});

describe('System pop-ups', () => {
  it('stay until dismissed, and don’t come back', () => {
    const { unmount } = render(<SystemNotices />);
    const status = screen.getByRole('status', { name: 'System' });
    expect(status.textContent).toBe('');
    const try15 = () => {
      for (let i = 0; i < 15; i++) recordAttempt({ id: `t${i}`, solved: i % 2 === 0, puzzleRating: 1000, themes: [], ms: 1 });
    };
    act(try15);
    expect(within(status).getByText('You start at rank C')).toBeTruthy();
    unmount();

    render(<SystemNotices />); // a refresh doesn't lose it
    expect(screen.getByText('You start at rank C')).toBeTruthy();
    click('Dismiss');
    expect(screen.queryByText('You start at rank C')).toBeNull();
    act(() => {
      startRun(1);
      play('---');
    });
    expect(screen.getByText('Daily Quest complete')).toBeTruthy();
    click('Dismiss');
    cleanup();
    render(<SystemNotices />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('tell a rank-up from the rank you start at', () => {
    render(<SystemNotices />);
    const solveOne = (id: string, solved: boolean, puzzleRating: number) =>
      act(() => void recordAttempt({ id, solved, puzzleRating, themes: [], ms: 1 }));
    for (let i = 0; i < 15; i++) solveOne(`t${i}`, i % 2 === 0, 1000);
    click('Dismiss');
    for (let i = 0; i < 10 && !screen.queryByText(/^Rank up/); i++) solveOne(`u${i}`, true, 1200);
    expect(screen.getByText('Rank up: C to B')).toBeTruthy();
    expect(screen.queryByText(/^You start at/)).toBeNull();
  });
});
