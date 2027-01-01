// @vitest-environment happy-dom
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Chess } from 'chess.js';
import { Link, MemoryRouter, Route, Routes } from 'react-router';
import { getAscentProgress, resetAscentCache, STORAGE_KEY } from '../../ascent/store';
import type { Engine } from '../../engine/uci';
import { getPuzzleProgress, resetPuzzleProgressCache } from '../../puzzles/store';
import { REPLY_DELAY_MS } from '../../puzzles/usePuzzleSession';
import AscentPage from './AscentPage';
import GatePage from './GatePage';
import LessonPage from './LessonPage';

/** Engines started so far, and how many of them were closed. */
let engines: { closed: boolean }[] = [];
/** What Black answers next, in order. A null is a search that fails. */
let replies: (string | null)[] = [];

const fakeEngine = (): Promise<Engine> => {
  const state = { closed: false };
  engines.push(state);
  return Promise.resolve({
    async search({ fen }) {
      const san = replies.shift();
      if (san === null) throw new Error('out of memory');
      const { from, to } = new Chess(fen).move(san!);
      return { score: { kind: 'cp', cp: 0 }, moves: [`${from}${to}`] };
    },
    newGame: () => {},
    close: () => void (state.closed = true),
  });
};

async function open(path: string, startEngine: () => Promise<Engine> = fakeEngine) {
  render(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <Link to="/elsewhere">Elsewhere</Link>
        <Routes>
          <Route path="/ascent" element={<AscentPage />} />
          <Route path="/ascent/:floor" element={<LessonPage />} />
          <Route path="/ascent/:floor/gate" element={<GatePage startEngine={startEngine} />} />
          <Route path="/elsewhere" element={<p>Somewhere else</p>} />
        </Routes>
      </MemoryRouter>
    </StrictMode>,
  );
  await wait(0);
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const click = (name: string) => fireEvent.click(button(name));
const link = (name: string) => screen.queryByRole('link', { name });
const status = () => document.querySelector('.study__panel [role=status]')!.textContent;
const run = () => getAscentProgress().run;
const results = () => run()!.results.map((r) => (r ? '+' : '-')).join('');
const square = (name: string) => document.querySelector<HTMLElement>(`[data-square="${name}"]`)!;
const moveTo = (from: string, to: string) => {
  fireEvent.click(square(from));
  fireEvent.click(square(to));
};

/** Plays a game on the board: your moves by clicking, and Black's through the engine. */
async function playGame(moves: string) {
  const sans = moves.split(' ');
  const chess = new Chess(run()!.open && 'position' in run()!.open! ? (run()!.open as { position: string }).position : undefined);
  replies = sans.filter((_, i) => i % 2 === 1);
  for (const san of sans) {
    const { color, from, to } = chess.move(san);
    if (color === 'w') moveTo(from, to);
    else await wait(REPLY_DELAY_MS);
  }
}
/** Wins for floor 16's three positions, and a stalemate on floor 17. */
const WINS = ['Ra2 Kf4 Ra4+ Ke3 Rh3#', 'Rb6+ Kc7 Rb7+ Kd8 Rg8#', 'Rb3+ Kd2 Ra2+ Ke1 Rb1#'] as const;
const STALEMATE = 'Qc2 Kf6 Qb3 Kg7 Qb6 Kh8 Qg6';

const clearTo = (floor: number) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ cleared: Array(floor).fill(2) }));
  resetAscentCache();
};

beforeEach(() => {
  localStorage.clear();
  resetAscentCache();
  resetPuzzleProgressCache();
  clearTo(15);
  engines = [];
  replies = [];
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('an endgame floor', () => {
  it('is on the tower after floor 15, with its lesson and its rules', async () => {
    await open('/ascent');
    expect(button('Floor 16, Two rooks, open').getAttribute('aria-pressed')).toBe('true');
    const card = within(screen.getByRole('region', { name: 'Floor 16' }));
    expect(card.getByText('Floor 16 of 20 · Endgame')).toBeTruthy();
    expect(card.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '3 positions to win against the engine',
      '1 miss allowed',
      'Opens floor 17: King and queen',
    ]);
    expect(link('Start the lesson')).toBeTruthy();
    expect(link('Skip to the positions')?.getAttribute('href')).toBe('/ascent/16/gate');
    click('Floor 20, The Lone King, boss, locked');
    expect(screen.getByText('Floor 20 of 20 · Boss')).toBeTruthy();
    expect(screen.getByText('misses allowed', { exact: false }).textContent).toBe('No misses allowed');
    expect(engines).toHaveLength(0); // it isn't downloaded until a gate needs it
  });

  it('has a lesson that leads to the positions', async () => {
    await open('/ascent/16');
    expect(screen.getByRole('heading', { name: 'One row at a time' })).toBeTruthy();
    expect(link('Skip to the positions')?.getAttribute('href')).toBe('/ascent/16/gate');
    expect(engines).toHaveLength(0);
  });

  it('is cleared by checkmating the engine in every position, and opens the next floor', async () => {
    await open('/ascent/16/gate');
    expect(screen.getByText('3 positions')).toBeTruthy();
    click('Play the engine');
    for (const [i, game] of WINS.entries()) {
      expect(status()).toContain(`Position ${i + 1} of 3`);
      await playGame(game);
      expect(status()).toContain('CheckmateYou won in 3 moves.');
      expect(results()).toBe('+++'.slice(0, i + 1));
      click(i < 2 ? 'Next position' : 'See the result');
    }
    expect(screen.getByText('Floor cleared')).toBeTruthy();
    expect(screen.getByText('You won 3 of 3. Floor 17, King and queen, is open.')).toBeTruthy();
    expect(getPuzzleProgress().history).toHaveLength(0);
    expect(engines.filter((e) => !e.closed)).toHaveLength(1);
    cleanup();
    expect(engines.every((e) => e.closed)).toBe(true);
  });

  it('counts a stalemate as a miss, says why, and lets you look back through the game', async () => {
    clearTo(16);
    await open('/ascent/17/gate');
    click('Play the engine');
    await playGame(STALEMATE);
    expect(status()).toContain('StalemateBlack isn’t in check and has no legal move, so it’s a draw.');
    expect(results()).toBe('-');
    expect(screen.getByText('You can stop here and go on later.')).toBeTruthy();
    fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
    await wait(500); // the queen slides back
    expect(square('b6').querySelector('[data-piece="wQ"]')).toBeTruthy();
    moveTo('b6', 'b7'); // the game is over, so this does nothing
    expect(square('b6').querySelector('[data-piece="wQ"]')).toBeTruthy();
    expect(results()).toBe('-');
    click('Next position');
    expect(status()).toContain('Position 2 of 3');
  });

  it('ends at once when you hang the last piece, and fails on the second miss', async () => {
    clearTo(16);
    await open('/ascent/17/gate');
    click('Play the engine');
    await playGame('Qd5+');
    expect(status()).toContain('No longer a winBlack can take your queen, and a king can’t checkmate alone.');
    await wait(5000);
    expect(square('d5').querySelector('[data-piece="wQ"]')).toBeTruthy(); // nobody moves any more
    click('Next position');
    await playGame('Qe5+');
    expect(results()).toBe('--');
    click('See the result');
    expect(screen.getByText('Floor failed')).toBeTruthy();
    expect(screen.getByText('You won 0 and missed 2. Floor 18 stays locked.')).toBeTruthy();
  });

  it('takes no move from you while Black is thinking', async () => {
    await open('/ascent/16/gate');
    click('Play the engine');
    replies = ['Kd5'];
    moveTo('a1', 'a2');
    expect(status()).toContain('Black is thinking…');
    moveTo('h1', 'h2');
    expect(square('h1').querySelector('[data-piece="wR"]')).toBeTruthy();
    await wait(REPLY_DELAY_MS);
    expect(status()).toContain('Black played 1... Kd5. Your move.');
    expect(screen.queryByRole('button', { name: 'Previous move' })).toBeNull(); // no way back during the game
  });

  it('counts leaving midway as one miss, and between positions as none', async () => {
    await open('/ascent/16/gate');
    click('Play the engine');
    replies = ['Kd5'];
    moveTo('a1', 'a2');
    fireEvent.click(link('Elsewhere')!);
    expect(results()).toBe('-');
    expect(run()!.open).toBeNull();
    cleanup();
    await open('/ascent/16/gate');
    expect(screen.getByText('1 of 3 done, 1 missed')).toBeTruthy();
    click('Continue');
    expect(status()).toContain('Position 2 of 3');
    await playGame(WINS[1]);
    fireEvent.click(link('Elsewhere')!);
    expect(results()).toBe('-+');
  });

  it('counts a refresh midway as one miss, and says so', async () => {
    await open('/ascent/16/gate');
    click('Play the engine');
    const saved = localStorage.getItem(STORAGE_KEY)!;
    cleanup();
    localStorage.setItem(STORAGE_KEY, saved); // a closed tab can't settle anything
    resetAscentCache();
    await open('/ascent/16/gate');
    expect(results()).toBe('-');
    expect(screen.getByText('You left a position on the board, so it counts as a miss.')).toBeTruthy();
  });

  it('can’t be started without the engine, which costs nothing and can be tried again', async () => {
    let offline = true;
    await open('/ascent/16/gate', () => (offline ? Promise.reject(new Error('The chess engine could not be downloaded')) : fakeEngine()));
    expect(screen.getByText('The chess engine could not be downloaded.')).toBeTruthy();
    expect(button('Play the engine').disabled).toBe(true);
    expect(run()).toBeNull();
    offline = false;
    click('Load it again');
    await wait(0);
    expect(button('Play the engine').disabled).toBe(false);
  });

  it('starts a new engine when the old one fails, and the game goes on', async () => {
    await open('/ascent/16/gate');
    click('Play the engine');
    replies = [null, 'Kd5'];
    moveTo('a1', 'a2');
    await wait(REPLY_DELAY_MS);
    expect(screen.getByRole('alert').textContent).toContain('The engine stopped: out of memory.');
    click('Start it again');
    await wait(0);
    await wait(REPLY_DELAY_MS);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(status()).toContain('Black played 1... Kd5. Your move.');
    expect(results()).toBe('');
  });
});
