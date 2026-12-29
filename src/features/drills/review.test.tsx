// @vitest-environment happy-dom
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { resetAscentCache } from '../../ascent/store';
import { openingPositions } from '../../drills/positions';
import { getDrillProgress, recordReview, resetDrillCache, STORAGE_KEY } from '../../drills/store';
import { resetRepertoireCache, STORAGE_KEY as REPERTOIRE_KEY } from '../../openings/repertoire';
import { resetPuzzleProgressCache } from '../../puzzles/store';
import AscentPage from '../ascent/AscentPage';
import LibraryPage from '../library/LibraryPage';
import OpeningPage from '../library/OpeningPage';
import ReviewPage from './ReviewPage';

const caro = openingPositions('caro-kann');
const DAY = 24 * 3600_000;

function open(path = '/library/review') {
  return render(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/library/review" element={<ReviewPage />} />
          <Route path="/library/:slug" element={<OpeningPage />} />
          <Route path="/library" element={<LibraryPage />} />
          <Route path="/ascent" element={<AscentPage />} />
        </Routes>
      </MemoryRouter>
    </StrictMode>,
  );
}
/** The page loads again: everything not saved is gone. */
function refresh() {
  cleanup();
  resetDrillCache();
  resetRepertoireCache();
  return open();
}
const repertoire = (...slugs: string[]) => {
  localStorage.setItem(REPERTOIRE_KEY, JSON.stringify(slugs));
  resetRepertoireCache();
};
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const heading = () => screen.getByRole('heading', { level: 2 }).textContent;
const yourTurn = () => waitFor(() => expect(button('Hint').disabled).toBe(false), { timeout: 2000 });
function move(from: string, to: string) {
  for (const square of [from, to]) fireEvent.click(document.querySelector(`[data-square="${square}"]`)!);
}
const saved = () => Object.values((JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{"cards":{}}') as { cards: object }).cards);
/** Answers the first `n` Caro-Kann positions, so the next one is on the board. */
const answered = (n: number, right = true, at?: number) => caro.slice(0, n).forEach((p) => recordReview(p.key, right, at));

beforeEach(() => {
  localStorage.clear();
  resetDrillCache();
  resetRepertoireCache();
  resetPuzzleProgressCache();
  resetAscentCache();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the review page', () => {
  it('asks for your move after the opponent’s, without naming the opening', async () => {
    repertoire('caro-kann');
    answered(1);
    const { container } = open();
    await yourTurn();
    expect(heading()).toBe('Your move as White');
    expect(screen.getByText('Black played 1... c6.')).toBeTruthy();
    expect(screen.getByText('A wrong move or a hint counts as a miss.')).toBeTruthy();
    expect(container.textContent).not.toMatch(/Caro|Advance/);
    expect(saved()).toHaveLength(1);
  });

  it('passes a move that’s right first time, and keeps it on the board until you go on', async () => {
    repertoire('caro-kann');
    open();
    await yourTurn();
    expect(screen.queryByText(/played/)).toBeNull(); // the game starts here
    move('e2', 'e4');
    expect(heading()).toBe('1. e4');
    expect(screen.getByText('Caro-Kann Defense')).toBeTruthy();
    expect(screen.getByText('Right first time. It comes back in 3 days.')).toBeTruthy();
    expect(screen.getByText(/^Takes space in the center and opens lines/)).toBeTruthy();
    expect(screen.queryByText('Also right in your repertoire')).toBeNull();
    expect(getDrillProgress().cards[caro[0]!.key]).toMatchObject({ right: true, interval: 3 });
    click('Next position');
    expect(screen.getByText('Black played 1... c6.')).toBeTruthy();
    expect(screen.getByText('1 / 10')).toBeTruthy();
  });

  it('counts a wrong move as a miss, whatever comes after it', async () => {
    repertoire('caro-kann');
    open();
    await yourTurn();
    expect(screen.queryByRole('button', { name: 'Show move' })).toBeNull();
    move('a2', 'a3');
    expect(saved()).toMatchObject([{ right: false, interval: 1 }]);
    expect(screen.getByText('That isn’t a move in your repertoire. Try again.')).toBeTruthy();
    expect(button('Show move')).toBeTruthy();
    move('e2', 'e4');
    expect(screen.getByText('Now you know it. It comes back tomorrow.')).toBeTruthy();
    expect(saved()).toMatchObject([{ right: false, interval: 1 }]);
  });

  it('counts a hint as a miss, and can show the move', async () => {
    repertoire('caro-kann');
    open();
    await yourTurn();
    click('Hint');
    expect(saved()).toMatchObject([{ right: false }]);
    expect(screen.getByText('Move the highlighted piece.')).toBeTruthy();
    click('Show move');
    expect(heading()).toBe('1. e4');
    expect(document.activeElement?.textContent).toBe('1. e4');
    expect(screen.getByText('Now you know it. It comes back tomorrow.')).toBeTruthy();
  });

  it('takes any right move in your repertoire, and shows the others with their notes', async () => {
    repertoire('caro-kann');
    answered(2);
    open();
    await yourTurn();
    move('e4', 'd5');
    expect(heading()).toBe('3. exd5');
    expect(screen.getByText(/Right first time/)).toBeTruthy();
    const others = () => screen.getAllByRole('button').map((b) => b.textContent).filter((t) => t?.startsWith('3.'));
    expect(others()).toEqual(['3. e5 Advance Variation (Short System)', '3. Nc3 Trap: smothered mate on d6']);
    click(/^3\. e5/);
    expect(heading()).toBe('3. e5');
    expect(screen.getByText(/takes the f6 square away/)).toBeTruthy();
    expect(others()).toEqual(['3. exd5 Exchange Variation', '3. Nc3 Trap: smothered mate on d6']);
    expect(saved()).toHaveLength(3);
  });

  it('names the openings when the right moves come from different ones', async () => {
    repertoire('caro-kann', 'italian-game', 'london-system');
    open();
    await yourTurn();
    move('d2', 'd4');
    expect(screen.getByText('London System')).toBeTruthy();
    expect(button('1. e4 Caro-Kann Defense and 1 more')).toBeTruthy();
  });

  it('keeps a miss you’ve made through a refresh, and counts nothing else', async () => {
    repertoire('caro-kann');
    open();
    await yourTurn();
    refresh();
    await yourTurn();
    expect(saved()).toHaveLength(0);
    move('a2', 'a3');
    refresh();
    expect(saved()).toMatchObject([{ right: false }]);
    expect(screen.getByText('Black played 1... c6.')).toBeTruthy();
    expect(screen.getByRole('img', { name: '1 of 10 done today: 0 right first time, 1 missed' })).toBeTruthy();
  });

  it('says so when you already answered this position in another tab', async () => {
    repertoire('caro-kann');
    open();
    await yourTurn();
    act(() => void recordReview(caro[0]!.key, true));
    move('a2', 'a3');
    expect(screen.getByText('You already had this one right today.')).toBeTruthy();
    move('e2', 'e4');
    expect(screen.getByText('You had it right earlier today. It comes back in 3 days.')).toBeTruthy();
    expect(saved()).toMatchObject([{ right: true }]);
  });

  it('brings the new day’s reviews to a page left open overnight', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 24, 23, 30) });
    repertoire('sicilian-alapin');
    openingPositions('sicilian-alapin').slice(0, 10).forEach((p) => recordReview(p.key, false));
    open();
    expect(heading()).toBe('Done for today');
    act(() => vi.advanceTimersByTime(29 * 60_000));
    expect(heading()).toBe('Done for today');
    act(() => vi.advanceTimersByTime(2 * 60_000));
    expect(heading()).toBe('Your move as White');
    expect(screen.getByText('0 / 15')).toBeTruthy();
  });

  it('turns the board to your side', async () => {
    repertoire('queens-gambit-declined');
    const { container } = open();
    await yourTurn();
    expect(heading()).toBe('Your move as Black');
    expect(container.querySelector('[data-square]')?.getAttribute('data-square')).toBe('h1');
  });

  it('ends after today’s positions, and says what comes next', async () => {
    repertoire('caro-kann');
    answered(9);
    recordReview('elsewhere', false); // from an opening you've taken out since
    open();
    expect(heading()).toBe('Done for today');
    expect(screen.getByText('You reviewed 10 positions: 9 right first time, 1 missed.')).toBeTruthy();
    expect(screen.getByText('Your next review is in 3 days. 8 new positions wait for tomorrow.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Back to the Library' }).getAttribute('href')).toBe('/library');
  });

  it('sends you to the Library when your repertoire is empty', () => {
    open();
    expect(heading()).toBe('Your repertoire is empty');
    expect(screen.getByRole('link', { name: 'Go to the Library' })).toBeTruthy();
  });
});

describe('the Library', () => {
  const card = () => screen.getByRole('region', { name: 'Opening reviews' }).textContent;

  it('says what there is to review', () => {
    const { unmount } = open('/library');
    expect(card()).toContain('Add an opening to your repertoire');
    expect(screen.queryByRole('link', { name: 'Start review' })).toBeNull();
    unmount();

    repertoire('caro-kann');
    answered(4, true, Date.now() - 5 * DAY);
    open('/library').unmount();
    open('/library');
    expect(card()).toContain('4 due, 10 new');
    expect(screen.getByRole('link', { name: 'Start review' }).getAttribute('href')).toBe('/library/review');
    cleanup();

    answered(14);
    open('/library');
    expect(card()).toContain('Nothing due.');
    expect(card()).toContain('3 new positions wait for tomorrow.');
    expect(screen.queryByRole('link', { name: 'Start review' })).toBeNull();
  });

  it('shows each opening’s level', () => {
    repertoire('caro-kann', 'sicilian-alapin');
    openingPositions('sicilian-alapin').forEach((p) => recordReview(p.key, true));
    open('/library');
    const tags = (name: string) => within(screen.getByRole('link', { name: new RegExp(name) })).queryByText(/^(Seen|Studied|Drilled|Mastered)$/)?.textContent;
    expect(tags('Caro-Kann')).toBe('Seen');
    expect(tags('Alapin')).toBe('Drilled');
    expect(tags('Italian')).toBeUndefined();
  });

  it('marks an opening Seen when you open it, and Studied when you practice its main line to the end', async () => {
    vi.useFakeTimers();
    open('/library/sicilian-alapin?line=alapin-2-nf6');
    const next = () => screen.getByRole('region', { name: 'Mastery' }).querySelector('.mastery__next')?.textContent;
    const practice = () => {
      fireEvent.click(screen.getAllByRole('button', { name: 'Practice this line' })[0]!);
      while (!screen.queryAllByText('Line complete').length) {
        const show = screen.getAllByRole<HTMLButtonElement>('button', { name: 'Show move' })[0]!;
        if (show.disabled) act(() => vi.advanceTimersByTime(600));
        else fireEvent.click(show);
      }
    };
    expect(getDrillProgress().openings).toEqual({ 'sicilian-alapin': 'seen' });
    expect(next()).toBe('Practice the main line to the end.');
    practice();
    expect(getDrillProgress().openings).toEqual({ 'sicilian-alapin': 'seen' });
    fireEvent.click(button(/^Main line/));
    practice();
    expect(getDrillProgress().openings).toEqual({ 'sicilian-alapin': 'studied' });
    expect(next()).toBe('Add it to your repertoire and get every position right once: 0 of 15.');
    click('+ Add to repertoire');
    expect(next()).toBe('Get every position right once: 0 of 15.');
    act(() => openingPositions('sicilian-alapin').forEach((p) => void recordReview(p.key, true)));
    expect(next()).toBe('Get every position scheduled 3 or more weeks out: 0 of 15.');
    click('✓ In your repertoire');
    expect(next()).toBe('Add it to your repertoire and get every position scheduled 3 or more weeks out: 0 of 15.');
  });
});

describe('the Daily Quest', () => {
  const quest = () => screen.getByRole('region', { name: 'Daily Quest' });

  it('links to today’s reviews until they’re done', () => {
    repertoire('caro-kann');
    answered(9);
    const { unmount } = open('/ascent');
    expect(quest().textContent).toContain('9 / 10');
    expect(within(quest()).getByRole('link', { name: 'Review 10 opening moves' }).getAttribute('href')).toBe('/library/review');
    unmount();
    answered(10);
    open('/ascent');
    expect(quest().textContent).toContain('10 / 10');
    expect(within(quest()).queryByRole('link')).toBeNull();
  });

  it('has nothing to review when nothing is due', () => {
    open('/ascent');
    expect(quest().textContent).toContain('No openings due');
    expect(quest().textContent).not.toContain('NaN');
  });
});
