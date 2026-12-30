// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { startEngine } from '../../engine/browser';
import type { Engine } from '../../engine/uci';
import type { Blunder, Game } from '../../games/model';
import { ImportError } from '../../games/sites';
import { getGamesProgress, resetGamesCache, saveImport, saveReview } from '../../games/store';
import { getPuzzleProgress, resetPuzzleProgressCache } from '../../puzzles/store';
import BlunderPuzzlesPage from './BlunderPuzzlesPage';
import GamePage from './GamePage';
import GamesPage from './GamesPage';

vi.mock('../../engine/browser', () => ({ startEngine: vi.fn() }));

const me = { site: 'lichess', username: 'Me' } as const;
const game = (patch: Partial<Game> = {}): Game => ({
  ...me, id: 'lichess-a', url: 'https://lichess.org/a', you: 'w', opponent: 'Them', speed: 'rapid', clock: '10+0', at: Date.now(), result: 'lost', moves: 'e4 e5 Qh5 Nc6 Qxe5+ Nxe5', ...patch,
});

/** 3. Qxe5+ gives the queen away for a pawn. */
const blunder: Blunder = {
  ply: 4,
  fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 2 3',
  before: { fen: 'rnbqkbnr/pppp1ppp/8/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 2', move: 'b8c6' },
  played: 'h5e5',
  best: ['f1c4', 'g7g6'],
  reply: ['c6e5', 'd2d4'],
  bestScore: { kind: 'cp', cp: 10 },
  playedScore: { kind: 'cp', cp: -900 },
  from: 51,
  to: 4,
  second: 20,
};
const review = { chances: [52, 52, 50, 51, 51, 4, 4], blunders: [blunder] };

function show(path: string, load?: () => Promise<Game[]>) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/games" element={<GamesPage load={load} />} />
        <Route path="/games/puzzles" element={<BlunderPuzzlesPage />} />
        <Route path="/games/:id" element={<GamePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const importAs = (username: string) => {
  fireEvent.change(screen.getByRole('textbox', { name: 'Your Lichess username' }), { target: { value: username } });
  fireEvent.click(screen.getByRole('button', { name: 'Get games' }));
};

beforeEach(() => {
  localStorage.clear();
  resetGamesCache();
  resetPuzzleProgressCache();
});
afterEach(cleanup);

describe('GamesPage', () => {
  it('imports from the site you pick, and offers a review of each game', async () => {
    const load = vi.fn(() => Promise.resolve([game()]));
    show('/games', load);
    importAs(' Me ');
    expect(await screen.findByText('Your latest 1 game from Lichess.')).toBeTruthy();
    expect(load).toHaveBeenCalledWith(me);
    expect(screen.getByRole('link', { name: 'Review the game against Them' }).getAttribute('href')).toBe('/games/lichess-a');
    expect(screen.queryByText('Your blunders as puzzles')).toBeNull(); // nothing reviewed yet
  });

  it('says why an import failed, and keeps the games you had', async () => {
    saveImport(me, [game()]);
    show('/games', () => Promise.reject(new ImportError('Lichess has no player called Mee.')));
    importAs('Mee');
    expect((await screen.findByText('Lichess has no player called Mee.')).closest('[role=status]')).toBeTruthy();
    expect(screen.getByText('Them')).toBeTruthy();
    expect(getGamesProgress().account).toEqual(me);
  });
});

describe('GamePage', () => {
  /** Level everywhere, except after the queen is gone. */
  const engine = (): Engine => ({
    search: ({ fen, only }) => {
      const gone = !fen.split(' ')[0]!.includes('Q') || fen.startsWith('r1bqkbnr/pppp1ppp/2n5/4Q3');
      const cp = !gone ? (only ? -300 : 10) : fen.includes(' w ') ? -900 : 900;
      return Promise.resolve({ score: { kind: 'cp', cp }, moves: only ? [only[0]!] : fen.includes(' w ') ? ['f1c4'] : ['c6e5'] });
    },
    newGame: () => {},
    close: vi.fn(),
  });

  it('analyzes a game once: it shows the blunder, saves the review and closes the engine', async () => {
    saveImport(me, [game()]);
    const running = engine();
    vi.mocked(startEngine).mockReset().mockResolvedValue(running);
    const page = show('/games/lichess-a');
    const heading = await screen.findByText('You played 3. Qxe5+');
    expect(document.activeElement).toBe(heading); // so the result is read out
    expect(screen.getByText('Your winning chances fell from 51% to 4%.')).toBeTruthy();
    expect(screen.getByText(/3\.\.\. Nxe5 takes your queen, and nothing can take back\./)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Blunder 1: 3. Qxe5+' })).toBeTruthy();
    expect(running.close).toHaveBeenCalled();
    page.unmount();

    resetGamesCache(); // as after a refresh
    vi.mocked(startEngine).mockClear();
    show('/games/lichess-a');
    expect(screen.getByText('You played 3. Qxe5+')).toBeTruthy();
    expect(document.activeElement).toBe(document.body);
    expect(startEngine).not.toHaveBeenCalled();
  });

  it('says so when the engine fails, saves nothing, and can try again', async () => {
    saveImport(me, [game()]);
    vi.mocked(startEngine).mockReset().mockRejectedValueOnce(new Error('The chess engine could not be downloaded')).mockResolvedValue(engine());
    show('/games/lichess-a');
    expect(await screen.findByText('The chess engine could not be downloaded')).toBeTruthy();
    expect(getGamesProgress().games[0]!.review).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('You played 3. Qxe5+')).toBeTruthy();
  });

  it('stops the engine and saves nothing when you leave early', async () => {
    saveImport(me, [game()]);
    const running = { ...engine(), search: () => new Promise<never>(() => {}) };
    vi.mocked(startEngine).mockReset().mockResolvedValue(running);
    const page = show('/games/lichess-a');
    await waitFor(() => expect(startEngine).toHaveBeenCalled());
    page.unmount();
    await waitFor(() => expect(running.close).toHaveBeenCalled());
    expect(getGamesProgress().games[0]!.review).toBeUndefined();
  });

  it('says when a game has no blunders, or isn’t here', () => {
    saveImport(me, [game()]);
    saveReview('lichess-a', { chances: [50, 50, 50, 50, 50, 45, 45], blunders: [] });
    const page = show('/games/lichess-a');
    expect(screen.getByText('No blunders')).toBeTruthy();
    page.unmount();
    show('/games/lichess-zzz');
    expect(screen.getByText('No such game')).toBeTruthy();
  });
});

describe('BlunderPuzzlesPage', () => {
  it('takes a hint as a miss, brings the puzzle back tomorrow, and leaves your rating alone', async () => {
    saveImport(me, [game()]);
    saveReview('lichess-a', review);
    show('/games/puzzles');
    expect(screen.getByText('From your games')).toBeTruthy();
    const hint = screen.getByRole('button', { name: 'Hint' }) as HTMLButtonElement;
    await waitFor(() => expect(hint.disabled).toBe(false)); // once Black's move has been played
    fireEvent.click(hint);
    fireEvent.click(screen.getByRole('button', { name: 'View solution' }));
    const outcome = within(document.querySelector<HTMLElement>('.puzzle-outcome')!);
    expect(outcome.getByText(/^Against Them you played 3\. Qxe5\+\./)).toBeTruthy();
    expect(outcome.getByText('It comes back tomorrow.')).toBeTruthy();
    expect(screen.queryByText('Your rating')).toBeNull();
    expect(getPuzzleProgress().history).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    expect(screen.getByText('You tried 1 puzzle from your games: 0 solved, 1 missed.')).toBeTruthy();
    expect(screen.getByText('Your next review is tomorrow.')).toBeTruthy();
  });
});
