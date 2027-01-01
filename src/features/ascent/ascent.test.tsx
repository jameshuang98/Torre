// @vitest-environment happy-dom
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router';
import { floorAt, type PuzzleFloor } from '../../ascent/floors';
import {
  getAscentProgress,
  openPuzzle,
  resetAscentCache,
  openNextLine,
  settlePuzzle,
  startRun,
  STORAGE_KEY,
  type AscentProgress,
} from '../../ascent/store';
import { openingPositions } from '../../drills/positions';
import { getDrillProgress, recordReview, resetDrillCache } from '../../drills/store';
import { READY_MS } from '../../lib/useReady';
import type { ParsedLine } from '../../chess/pgn';
import { getOpening } from '../../openings/registry';
import { OPPONENT_DELAY_MS } from '../../openings/useLineSession';
import { resetRepertoireCache, STORAGE_KEY as REPERTOIRE_KEY } from '../../openings/repertoire';
import sample from '../../puzzles/fixtures/sample-puzzles.json';
import { parseUci } from '../../puzzles/line';
import { createPuzzleLoader, type PuzzleLoader } from '../../puzzles/loader';
import { getPuzzleProgress, recordAttempt, resetPuzzleProgressCache } from '../../puzzles/store';
import type { PuzzleBandFile, PuzzleRow } from '../../puzzles/types';
import AscentPage from './AscentPage';
import GatePage from './GatePage';
import LessonPage from './LessonPage';
import { lessonFor } from './lessons';
import SystemNotices from './SystemNotices';

/** The fixture puzzles, as if they were all rated `rating`, with these themes in turn. */
const rowsFor = (rating: number, themes: readonly string[]) =>
  (sample as PuzzleBandFile).rows.map(
    ([id, fen, moves, , popularity, plays, , tags], i): PuzzleRow => [id, fen, moves, rating, popularity, plays, themes[i % themes.length]!, tags],
  );
const json = { headers: { 'content-type': 'application/json' } };
function loaderFor(rows: PuzzleRow[]): PuzzleLoader {
  const files: Record<string, unknown> = {
    'index.json': {
      version: 1,
      total: rows.length,
      bands: [{ min: 600, max: 1800, file: 'all.json', count: rows.length }],
      themes: Object.fromEntries(rows.map((row) => [row[6], 1])),
    },
    'all.json': { version: 1, min: 600, max: 1800, rows },
  };
  return createPuzzleLoader({ baseUrl: '/', fetch: async (url) => new Response(JSON.stringify(files[url.slice(1)]), json) });
}
/** What floor 1 deals. */
const rows = rowsFor(650, ['hangingPiece']);

/** Opens a page the way the app does, in StrictMode, whose extra mount must not cost anything. */
function open(path: string, loader = loaderFor(rows)) {
  return render(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <Link to="/elsewhere">Elsewhere</Link>
        <Routes>
          <Route path="/ascent" element={<AscentPage />} />
          <Route path="/ascent/:floor" element={<LessonPage />} />
          <Route path="/ascent/:floor/gate" element={<GatePage loader={loader} />} />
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
const onBoard = () => {
  const open = run()?.open;
  return open && 'id' in open ? open : undefined;
};
const openId = () => onBoard()?.id;
const openThemes = () => onBoard()?.themes;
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

/** Another tab saved this. */
function otherTab(change: Partial<AscentProgress>) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...getAscentProgress(), ...change }));
  fireEvent(window, new StorageEvent('storage', { key: STORAGE_KEY }));
}
/** A loader that holds its puzzles back until you let go. */
function slowLoader() {
  const loader = loaderFor(rows);
  let letGo = () => {};
  const wait = new Promise<void>((resolve) => (letGo = resolve));
  const slow: PuzzleLoader = { ...loader, range: (lo, hi) => wait.then(() => loader.range(lo, hi)) };
  const arrive = () =>
    act(async () => {
      letGo();
      await new Promise((r) => setTimeout(r, 50));
    });
  return { slow, arrive };
}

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
  resetRepertoireCache();
  resetDrillCache();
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
    const id = openId()!;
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
    const moves = rows.find(([id]) => id === openId())![2].split(' ').map((m) => parseUci(m)!);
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
    const id = openId()!;
    otherTab({ run: { floor: 1, results: [false], open: null } });
    expect(screen.getByText(/opened in another tab/)).toBeTruthy();
    click('Hint');
    expect(run()!.results).toEqual([false]);
    expect(history().some((a) => a.id === id)).toBe(false); // the other tab rated it
  });

  it('shows a line open in another tab as left, since starting here ends that run', () => {
    const at = Date.now();
    otherTab({ cleared: Array<number>(10).fill(5), run: { floor: 11, results: [false, false], open: null } });
    open('/ascent/1/gate');
    expect(screen.getByText(/Starting here ends your run on floor 11/)).toBeTruthy();
    otherTab({ run: { floor: 11, results: [false, false], open: { line: 'x', at } } }); // leaving it is the third miss
    expect(screen.queryByText(/ends your run on floor 11/)).toBeNull();
  });

  it('costs nothing to leave while a puzzle is still loading', async () => {
    const { slow, arrive } = slowLoader();
    open('/ascent/1/gate', slow);
    click('Start the puzzles');
    fireEvent.click(link('Elsewhere')!);
    await arrive();
    expect(run()).toEqual({ floor: 1, results: [], open: null });
    expect(history()).toHaveLength(0);
  });

  it('counts a trip to another site as leaving, when the browser’s Back brings the page back as it was', async () => {
    open('/ascent/1/gate');
    click('Start the puzzles');
    await yourTurn();
    const back = (persisted: boolean) => fireEvent(window, Object.assign(new Event('pageshow'), { persisted }));
    back(false); // an ordinary load
    expect(run()!.open).not.toBeNull();
    back(true);
    expect(run()).toEqual({ floor: 1, results: [false], open: null });
    expect(screen.getByText('You left a puzzle on the board, so it counts as a miss.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Hint' })).toBeNull();
  });

  it('still deals a puzzle that was loading when you went to another site and back', async () => {
    const { slow, arrive } = slowLoader();
    open('/ascent/1/gate', slow);
    click('Start the puzzles');
    fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }));
    await arrive();
    await yourTurn();
    expect(run()).toMatchObject({ results: [], open: { puzzleRating: 650 } });
  });

  it('puts no puzzle on the board when another tab got there first', async () => {
    const { slow, arrive } = slowLoader();
    open('/ascent/1/gate', slow);
    click('Start the puzzles');
    const theirs = { id: 'theirs', puzzleRating: 650, themes: [], at: 1 };
    otherTab({ run: { floor: 1, results: [], open: theirs } });
    await arrive();
    expect(screen.queryByRole('button', { name: 'Hint' })).toBeNull();
    expect(run()!.open).toEqual(theirs);

    click('Continue'); // you take over here, so theirs was left
    await yourTurn();
    expect(run()!.results).toEqual([false]);
    expect(openId()).not.toBe('theirs');
  });

  it('never deals a puzzle you’ve had lately', async () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0); // always the first one that will do
    open('/ascent/1/gate');
    click('Start the puzzles');
    await missOne();
    click('Next puzzle');
    await waitFor(() => expect(run()!.open).not.toBeNull());
    expect(openId()).not.toBe(history()[0]!.id);
    random.mockRestore();
  });

  it('deals the boss’s tactics in order, near the boss’s own rating', async () => {
    const { deck, rating } = (floorAt(10) as PuzzleFloor).gate;
    expect(new Set(deck).size).toBe(5);
    for (const [i, theme] of deck.entries()) {
      otherTab({ cleared: Array<number>(9).fill(8), run: { floor: 10, results: Array<boolean>(i).fill(true), open: null } });
      const loader = loaderFor(rowsFor(rating, deck));
      const range = vi.spyOn(loader, 'range');
      open('/ascent/10/gate', loader);
      click('Continue');
      await waitFor(() => expect(openThemes()).toEqual([theme]));
      expect(range.mock.calls[0]).toEqual([rating - 100, rating + 100]);
      cleanup();
    }
  });
});

describe('an opening floor', () => {
  beforeEach(() => {
    otherTab({ cleared: [...Array<number>(9).fill(8), 5, 2] });
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());
  const first = (name: string) => screen.getAllByRole<HTMLButtonElement>('button', { name })[0]!; // the board's bar has them too
  const results = () => run()!.results.map((r) => (r ? '+' : '-')).join('');
  const london = getOpening('london-system')!.lines;
  /** A button that costs a miss waits a moment after a line appears. */
  const settle = () => act(() => vi.advanceTimersByTime(READY_MS));
  /** Plays the line on the board to its end, moving first to a wrong square if asked. */
  function playLine({ moves }: ParsedLine, you: 'w' | 'b' = 'w', wrongFirst = false) {
    for (const m of moves) {
      if (m.color !== you) act(() => vi.advanceTimersByTime(OPPONENT_DELAY_MS));
      else {
        if (wrongFirst && m === moves[0]) move(document.body, 'a2', 'a3');
        move(document.body, m.from, m.to);
      }
    }
  }

  it('has the opening’s Library notes as its lesson', () => {
    open('/ascent/12');
    expect(screen.getByRole('heading', { name: /London System/ })).toBeTruthy();
    expect(within(screen.getByRole('navigation', { name: 'Lines' })).getAllByRole('button')).toHaveLength(2);
    expect(screen.getByText(/White plays the same setup against almost anything/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Pawn structure' })).toBeTruthy();
    expect(link('Play the lines')?.getAttribute('href')).toBe('/ascent/12/gate');
  });

  it('is cleared by playing its lines, says which one you’re on, and opens the next floor', () => {
    open('/ascent/12/gate');
    expect(screen.getByText('2 lines')).toBeTruthy();
    expect(run()).toBeNull();
    click('Start the lines');
    expect(screen.getAllByText('Line 1 of 2 · Main line against ...d5').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Back to study' })).toBeNull();
    playLine(london[0]!.parsed, 'w', true);
    expect(results()).toBe('-+');
    expect(screen.getByRole('img', { name: '1 of 2 lines done, 1 miss' })).toBeTruthy();
    expect(screen.getByText('You can stop here and go on later.')).toBeTruthy();
    fireEvent.click(first('Next line'));
    expect(screen.getAllByText('Line 2 of 2 · Against the King\'s Indian setup').length).toBeGreaterThan(0);
    playLine(london[1]!.parsed);
    fireEvent.click(first('See the result'));
    expect(screen.getByText('Floor cleared')).toBeTruthy();
    expect(screen.getByText(/You played both lines from memory, with 1 miss\. Floor 13, Queen’s Gambit Declined, is open\./)).toBeTruthy();
    expect(link('Go to floor 13')).toBeTruthy();
    expect(history()).toHaveLength(0);
    cleanup();
    open('/ascent');
    click('Floor 12, London System, cleared');
    expect(screen.getByText('Cleared. Best try: 1 miss')).toBeTruthy();
  });

  it('starts with the opponent’s move when you play Black', () => {
    otherTab({ cleared: Array<number>(12).fill(2) });
    open('/ascent/13/gate');
    click('Start the lines');
    playLine(getOpening('queens-gambit-declined')!.lines[0]!.parsed, 'b');
    expect(results()).toBe('+');
  });

  it('counts one miss for each move you don’t find first time, and ends on the third', () => {
    open('/ascent/12/gate');
    click('Start the lines');
    settle();
    fireEvent.click(first('Hint'));
    move(document.body, 'a2', 'a3');
    fireEvent.click(first('Show move'));
    expect(results()).toBe('-');
    for (const expected of ['--', '---']) {
      act(() => vi.advanceTimersByTime(OPPONENT_DELAY_MS));
      fireEvent.click(first('Show move'));
      expect(results()).toBe(expected);
    }
    expect(screen.getByText(/one miss too many/)).toBeTruthy();
    fireEvent.click(first('See the result'));
    expect(screen.getByText('Floor failed')).toBeTruthy();
    expect(screen.getByText(/You finished 0 of 2 lines .* Floor 13 stays locked\./)).toBeTruthy();
    expect(link('Review the notes')).toBeTruthy();
    click('Try again');
    expect(results()).toBe('');
  });

  it('counts leaving partway through a line as one miss, and not between lines', () => {
    open('/ascent/12/gate');
    click('Start the lines');
    move(document.body, 'd2', 'd4');
    fireEvent.click(link('Elsewhere')!);
    expect(results()).toBe('-');
    expect(run()!.open).toBeNull();
    cleanup();

    open('/ascent/12/gate');
    expect(screen.getByText('0 of 2 lines done, 1 miss')).toBeTruthy();
    click('Continue');
    expect(screen.getAllByText(/^Line 1 of 2/).length).toBeGreaterThan(0);
    playLine(london[0]!.parsed);
    fireEvent.click(link('Elsewhere')!);
    expect(results()).toBe('-+');
  });

  it('counts a refresh partway through a line as one miss, says so, and starts that line over', () => {
    startRun(12);
    openNextLine(12);
    resetAscentCache();
    open('/ascent').unmount();
    open('/ascent');
    expect(screen.getByText(/0 of 2 lines done, 1 miss\. You left partway through a line, so it counts as a miss\. That line starts over\./)).toBeTruthy();
    cleanup();
    open('/ascent/12/gate');
    expect(results()).toBe('-');
    expect(screen.getByText(/You left partway through a line, so it counts as a miss/)).toBeTruthy();
    click('Continue');
    expect(screen.getAllByText(/^Line 1 of 2/).length).toBeGreaterThan(0);
  });

  it('doesn’t say the line starts over when leaving it was one miss too many', () => {
    const leave = () => {
      otherTab({ run: { floor: 12, results: [false, false], open: { line: london[0]!.id, at: 1 } } });
      resetAscentCache();
    };
    leave();
    open('/ascent');
    expect(screen.getByText(/You left partway through a line, so it counts as a miss\. That was one too many/)).toBeTruthy();
    cleanup();
    leave();
    open('/ascent/12/gate');
    expect(screen.getByText('Floor failed')).toBeTruthy();
    expect(screen.getByText(/You left partway through a line/).textContent).not.toMatch(/starts over/);
  });

  it('counts a trip to another site partway through a line as leaving it', () => {
    open('/ascent/12/gate');
    click('Start the lines');
    fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }));
    expect(results()).toBe('-');
    expect(screen.getByText(/You left partway through a line/)).toBeTruthy();
    expect(button('Continue')).toBeTruthy();
  });

  it('moves focus to each new board, named after its line', () => {
    open('/ascent/12/gate');
    click('Start the lines');
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Chessboard. Line 1 of 2 · Main line against ...d5');
    playLine(london[0]!.parsed);
    fireEvent.click(first('Next line'));
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Chessboard. Line 2 of 2 · Against the King\'s Indian setup');
  });

  it('can’t take the second tap of a double tap on "Next line" for a hint', () => {
    open('/ascent/12/gate');
    click('Start the lines');
    playLine(london[0]!.parsed);
    fireEvent.click(first('Next line'));
    expect(first('Hint').disabled).toBe(true);
    expect(first('Show move').disabled).toBe(true);
    move(document.body, 'd2', 'd4'); // but you can play at once
    expect(results()).toBe('+');
    settle();
    act(() => vi.advanceTimersByTime(OPPONENT_DELAY_MS));
    expect(first('Hint').disabled).toBe(false);
  });

  it('marks the opening Studied once you’ve played its main line, even before the last reply', () => {
    otherTab({ cleared: Array<number>(10).fill(5) });
    const main = getOpening('italian-game')!.lines[0]!.parsed;
    expect(main.moves.at(-1)!.color).toBe('b');
    open('/ascent/11/gate');
    click('Start the lines');
    playLine({ ...main, moves: main.moves.slice(0, -1) });
    fireEvent.click(first('Next line'));
    expect(getDrillProgress().openings).toEqual({ 'italian-game': 'studied' });
  });

  it('says the line no longer counts when another tab went on with the floor', () => {
    open('/ascent/12/gate');
    click('Start the lines');
    otherTab({ run: { floor: 12, results: [false], open: null } });
    expect(screen.getByText(/opened in another tab/)).toBeTruthy();
    settle();
    fireEvent.click(first('Hint'));
    expect(results()).toBe('-');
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

  it('is open once the last puzzle you left can’t change the result', () => {
    startRun(1);
    play('+++++++');
    openPuzzle(1, 7, { id: 'last', puzzleRating: 650, themes: [] }); // 7 solved: a miss still passes
    open('/ascent/2');
    expect(screen.getByText(/^Step 1 of/)).toBeTruthy();
  });

  it('that doesn’t exist says so', () => {
    for (const floor of ['0', '21', 'x', '1.0']) {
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
    expect(floors).toHaveLength(20);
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

  it('wait for your opening reviews before the quest is complete', () => {
    localStorage.setItem(REPERTOIRE_KEY, JSON.stringify(['caro-kann']));
    resetRepertoireCache();
    const keys = openingPositions('caro-kann').map((p) => p.key);
    render(<SystemNotices />);
    act(() => {
      for (let i = 0; i < 15; i++) recordAttempt({ id: `t${i}`, solved: false, puzzleRating: 1000, themes: [], ms: 1 });
      startRun(1);
      play('---');
      keys.slice(0, 9).forEach((key) => recordReview(key, false));
    });
    expect(screen.queryByText('Daily Quest complete')).toBeNull();
    act(() => void recordReview(keys[9]!, false));
    expect(screen.getByText('Daily Quest complete')).toBeTruthy();
    expect(screen.getByText(/opening reviews/)).toBeTruthy();
  });

  it('stay when the rating dips again, and when the day is over', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 24, 23, 50), toFake: ['Date'] });
    render(<SystemNotices />);
    const one = (id: string, solved: boolean, puzzleRating: number) =>
      act(() => void recordAttempt({ id, solved, puzzleRating, themes: [], ms: 1 }));
    act(() => {
      startRun(1);
      play('---');
    });
    for (let i = 0; i < 30 && !screen.queryByText(/^You start at/); i++) one(`s${i}`, i % 2 === 0, 1000);
    fireEvent.click(within(screen.getByText(/^You start at/).closest<HTMLElement>('.system__window')!).getByRole('button'));
    for (let i = 0; i < 30 && !screen.queryByText(/^Rank up/); i++) one(`u${i}`, true, 1200);
    const rankUp = screen.getByText(/^Rank up/).textContent!;
    expect(screen.getByText('Daily Quest complete')).toBeTruthy();

    for (let i = 0; i < 5; i++) one(`d${i}`, false, 700);
    vi.setSystemTime(new Date(2026, 11, 25, 0, 10));
    one('late', false, 700);
    expect(screen.getByText(rankUp)).toBeTruthy();
    expect(screen.getByText('Daily Quest complete')).toBeTruthy();
    vi.useRealTimers();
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
