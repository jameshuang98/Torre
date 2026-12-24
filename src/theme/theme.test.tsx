// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeToggle } from '../components/ThemeToggle';
import indexHtml from '../../index.html?raw';
import { applyTheme, currentTheme, readTheme, setTheme, THEMES } from './theme';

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
  it('is Wayfarer by default', () => {
    applyTheme(readTheme());
    expect(currentTheme()).toBe('wayfarer');
    expect(root.dataset.theme).toBe('wayfarer');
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

  // 'citadel' is a theme that Wayfarer replaced. Some browsers still have it saved.
  it.each(['citadel', 'dungeon', '', 'toString'])('falls back to Wayfarer for the saved value "%s"', (value) => {
    localStorage.setItem(KEY, value);
    expect(readTheme()).toBe('wayfarer');
  });

  it('still switches when storage is blocked', () => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    expect(() => headScript()).not.toThrow();
    expect(currentTheme()).toBe('wayfarer');
    expect(readTheme()).toBe('wayfarer');
    setTheme('classic');
    expect(currentTheme()).toBe('classic');
  });
});

describe('the script in index.html', () => {
  it.each([null, 'wayfarer', 'classic', 'citadel', 'dungeon'])('picks the same theme as the app when "%s" is saved', (value) => {
    if (value !== null) localStorage.setItem(KEY, value);
    headScript();
    expect(currentTheme()).toBe(readTheme());
  });

  it('comes with the default theme’s color', () => {
    expect(indexHtml).toContain(`<meta name="theme-color" content="${THEMES[readTheme()].color}" />`);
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
    changeInAnotherTab('classic');
    expect(screen.getByRole('button').textContent).toBe('Theme: Classic');
    changeInAnotherTab(null);
    expect(screen.getByRole('button').textContent).toBe('Theme: Wayfarer');
  });
});
