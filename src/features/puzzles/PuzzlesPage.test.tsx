// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import sample from '../../puzzles/fixtures/sample-puzzles.json';
import { createPuzzleLoader, type FetchLike } from '../../puzzles/loader';
import { resetPuzzleProgressCache } from '../../puzzles/store';
import { decodePuzzle, type PuzzleBandFile, type PuzzleManifest } from '../../puzzles/types';
import PuzzlesPage from './PuzzlesPage';
import { themeName, themeOptions } from './themes';

const fixture = sample as PuzzleBandFile;

/** One band holding the whole fixture. */
function files(): Record<string, unknown> {
  const themes: Record<string, number> = {};
  for (const p of fixture.rows.map(decodePuzzle)) for (const t of p.themes) themes[t] = (themes[t] ?? 0) + 1;
  const manifest: PuzzleManifest = {
    version: 1,
    source: 'test',
    sourceDate: '2026-12-01',
    generatedAt: '2026-12-01T00:00:00Z',
    filters: {},
    total: fixture.rows.length,
    bands: [{ min: 600, max: 1800, file: 'all.json', count: fixture.rows.length }],
    themes,
  };
  return { 'index.json': manifest, 'all.json': fixture };
}

const serve =
  (served: Record<string, unknown>): FetchLike =>
  async (url) => {
    const body = served[url.replace('/puzzles/', '')];
    return body === undefined
      ? new Response('Not found', { status: 404 })
      : new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
  };

describe('PuzzlesPage', () => {
  beforeEach(() => {
    localStorage.clear();
    resetPuzzleProgressCache();
  });
  afterEach(cleanup);

  it('loads a puzzle and shows whose move it is, with the stats and filters', async () => {
    const loader = createPuzzleLoader({ baseUrl: '/puzzles/', fetch: serve(files()) });
    render(<PuzzlesPage loader={loader} />);
    expect(screen.getByText('Loading puzzles…')).toBeTruthy();
    await waitFor(() => expect(screen.getByText(/^Find the best move for (White|Black)$/)).toBeTruthy());
    expect(screen.getByText('1000')).toBeTruthy(); // the starting rating
    expect(screen.getByRole('combobox')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Normal' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByText('Puzzle rating')).toBeNull(); // hidden until the puzzle ends
  });

  it('marks a new player’s rating as provisional', async () => {
    const loader = createPuzzleLoader({ baseUrl: '/puzzles/', fetch: serve(files()) });
    render(<PuzzlesPage loader={loader} />);
    await waitFor(() => expect(screen.getByText(/^Find the best move/)).toBeTruthy());
    expect(screen.getByText(/Provisional \(\?\): it settles after about 10 more puzzles/)).toBeTruthy();
    expect(screen.getByTitle('Rank C (provisional)')).toBeTruthy();
  });

  it('focuses the new puzzle after Next, but not on the first load', async () => {
    const loader = createPuzzleLoader({ baseUrl: '/puzzles/', fetch: serve(files()) });
    render(<PuzzlesPage loader={loader} />);
    const first = await screen.findByText(/^Find the best move/);
    expect(document.activeElement).toBe(document.body);

    // Take a hint (it settles the puzzle as a miss), then go on.
    const hint = screen.getByRole('button', { name: 'Hint' });
    await waitFor(() => expect((hint as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(hint);
    fireEvent.click(screen.getByRole('button', { name: 'Next puzzle' }));
    await waitFor(() => expect(first.isConnected).toBe(false));
    const heading = await screen.findByText(/^Find the best move/);
    expect(document.activeElement).toBe(heading);
  });

  it('says clearly when the puzzle data is missing', async () => {
    const loader = createPuzzleLoader({ baseUrl: '/puzzles/', fetch: serve({}) });
    render(<PuzzlesPage loader={loader} />);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('/puzzles/index.json is missing'));
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});

describe('theme names', () => {
  it('has friendly names and only offers themes the data has', () => {
    expect(themeName('hangingPiece')).toBe('Hanging piece');
    expect(themeName('mateIn2')).toBe('Mate in 2');
    expect(themeName('someNewTheme')).toBe('Some new theme');
    const groups = themeOptions({ fork: 12, mateIn1: 3, crushing: 99, pin: 0 });
    expect(groups.flatMap((g) => g.options.map((o) => o.tag))).toEqual(['fork', 'mateIn1']);
  });

  it('covers the themes the trainer must offer', () => {
    const required = ['fork', 'pin', 'skewer', 'hangingPiece', 'discoveredAttack', 'mateIn1', 'mateIn2', 'backRankMate', 'trappedPiece', 'deflection', 'endgame'];
    const offered = themeOptions(Object.fromEntries(required.map((t) => [t, 1]))).flatMap((g) => g.options.map((o) => o.tag));
    expect(offered.sort()).toEqual([...required].sort());
  });
});
