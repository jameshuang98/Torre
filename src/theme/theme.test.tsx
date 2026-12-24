// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

const headScript = new Function(/<script>([\s\S]*?)<\/script>/.exec(indexHtml)![1]!);

beforeEach(() => {
  document.head.innerHTML = '<meta name="theme-color" content="#121316">';
  localStorage.clear();
  applyTheme('classic');
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('theme', () => {
  it('is Classic by default, with no attribute', () => {
    applyTheme(readTheme());
    expect(currentTheme()).toBe('classic');
    expect(root.hasAttribute('data-theme')).toBe(false);
  });

  it('saves the theme you set and puts it on the page', () => {
    setTheme('wayfarer');
    expect(readTheme()).toBe('wayfarer');
    expect(root.dataset.theme).toBe('wayfarer');
    expect(themeColor()).toBe('#3a2a38');

    setTheme('classic');
    expect(readTheme()).toBe('classic');
    expect(root.hasAttribute('data-theme')).toBe(false);
    expect(themeColor()).toBe('#121316');
  });

  it.each(['dungeon', '', 'toString'])('falls back to Classic for the saved value "%s"', (value) => {
    localStorage.setItem(KEY, value);
    expect(readTheme()).toBe('classic');
  });

  it('reads a saved Citadel as Wayfarer, which replaced it', () => {
    localStorage.setItem(KEY, 'citadel');
    expect(readTheme()).toBe('wayfarer');
  });

  it('still switches when storage is blocked', () => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    expect(() => headScript()).not.toThrow();
    expect(readTheme()).toBe('classic');
    setTheme('wayfarer');
    expect(currentTheme()).toBe('wayfarer');
  });
});

describe('the script in index.html', () => {
  it.each(['wayfarer', 'citadel'])('puts Wayfarer on the page before the app loads for a saved "%s"', (value) => {
    localStorage.setItem(KEY, value);
    headScript();
    expect(currentTheme()).toBe('wayfarer');
  });

  it('leaves Classic alone', () => {
    headScript();
    expect(root.hasAttribute('data-theme')).toBe(false);
  });
});

describe('ThemeToggle', () => {
  it('switches the theme and names the current one', () => {
    render(<ThemeToggle />);
    const button = screen.getByRole('button', { name: 'Theme: Classic. Switch to Wayfarer.' });
    fireEvent.click(button);
    expect(button.getAttribute('aria-label')).toBe('Theme: Wayfarer. Switch to Classic.');
    expect(button.textContent).toBe('Theme: Wayfarer');
    expect(readTheme()).toBe('wayfarer');
    expect(root.dataset.theme).toBe('wayfarer');
  });

  it('follows a change made in another tab', () => {
    render(<ThemeToggle />);
    changeInAnotherTab('wayfarer');
    expect(screen.getByRole('button').textContent).toBe('Theme: Wayfarer');
    expect(root.dataset.theme).toBe('wayfarer');
    changeInAnotherTab(null);
    expect(screen.getByRole('button').textContent).toBe('Theme: Classic');
  });
});
