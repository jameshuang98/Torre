// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ThemeToggle } from '../components/ThemeToggle';
import indexHtml from '../../index.html?raw';
import { applyTheme, currentTheme, readTheme, setTheme } from './theme';

const KEY = 'torre:theme:v1';
const root = document.documentElement;
const themeColor = () => document.querySelector('meta[name="theme-color"]')?.getAttribute('content');

/** What a browser does here when another tab writes to storage. */
function changeInAnotherTab(value: string | null) {
  if (value === null) localStorage.clear();
  else localStorage.setItem(KEY, value);
  act(() => void window.dispatchEvent(new StorageEvent('storage', { key: value === null ? null : KEY })));
}

beforeEach(() => {
  document.head.innerHTML = '<meta name="theme-color" content="#121316">';
  localStorage.clear();
  applyTheme('classic');
});
afterEach(cleanup);

describe('theme', () => {
  it('is Classic by default, with no attribute', () => {
    applyTheme(readTheme());
    expect(currentTheme()).toBe('classic');
    expect(root.hasAttribute('data-theme')).toBe(false);
  });

  it('saves the theme you set and puts it on the page', () => {
    setTheme('citadel');
    expect(readTheme()).toBe('citadel');
    expect(root.dataset.theme).toBe('citadel');
    expect(themeColor()).toBe('#14161b');

    setTheme('classic');
    expect(readTheme()).toBe('classic');
    expect(root.hasAttribute('data-theme')).toBe(false);
    expect(themeColor()).toBe('#121316');
  });

  it.each(['dungeon', '', 'toString'])('falls back to Classic for the saved value "%s"', (value) => {
    localStorage.setItem(KEY, value);
    expect(readTheme()).toBe('classic');
  });
});

describe('the script in index.html', () => {
  const script = /<script>([\s\S]*?)<\/script>/.exec(indexHtml)![1]!;
  const runScript = () => new Function(script)();

  it('puts a saved Citadel on the page before the app loads', () => {
    localStorage.setItem(KEY, 'citadel');
    runScript();
    expect(currentTheme()).toBe('citadel');
  });

  it('leaves Classic alone', () => {
    runScript();
    expect(root.hasAttribute('data-theme')).toBe(false);
  });
});

describe('ThemeToggle', () => {
  it('switches the theme and names the current one', () => {
    render(<ThemeToggle />);
    const button = screen.getByRole('button', { name: 'Theme: Classic. Switch to Citadel.' });
    fireEvent.click(button);
    expect(button.getAttribute('aria-label')).toBe('Theme: Citadel. Switch to Classic.');
    expect(button.textContent).toBe('Theme: Citadel');
    expect(readTheme()).toBe('citadel');
    expect(root.dataset.theme).toBe('citadel');
  });

  it('follows a change made in another tab', () => {
    render(<ThemeToggle />);
    changeInAnotherTab('citadel');
    expect(screen.getByRole('button').textContent).toBe('Theme: Citadel');
    expect(root.dataset.theme).toBe('citadel');
    changeInAnotherTab(null);
    expect(screen.getByRole('button').textContent).toBe('Theme: Classic');
  });
});
