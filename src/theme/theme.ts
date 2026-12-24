/** Each theme's name in the UI, and its `<meta name="theme-color">`, which matches the page background. */
export const THEMES = {
  classic: { label: 'Classic', color: '#121316' },
  wayfarer: { label: 'Wayfarer', color: '#3a2a38' },
} as const;

export type Theme = keyof typeof THEMES;

/** index.html has this key and this default too, to set the theme before the first paint. */
const KEY = 'torre:theme:v1';
const DEFAULT: Theme = 'wayfarer';
const listeners = new Set<() => void>();

function isTheme(value: string | null | undefined): value is Theme {
  return value != null && Object.hasOwn(THEMES, value);
}

/** The saved theme, or the default. */
export function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(KEY);
    return isTheme(saved) ? saved : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

/** The theme on screen. The attribute holds it, so it still works when storage is blocked. */
export function currentTheme(): Theme {
  const shown = document.documentElement.dataset.theme;
  return isTheme(shown) ? shown : 'classic';
}

/** Puts a theme on screen without saving it. Classic is the page with no attribute. */
export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  if (theme === 'classic') delete root.dataset.theme;
  else root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEMES[theme].color);
  for (const listener of listeners) listener();
}

export function setTheme(theme: Theme) {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Storage full or blocked (e.g. private mode): the theme lasts until the page closes.
  }
  applyTheme(theme);
}

/** Another tab changed (or cleared, key === null) storage. */
function onStorage(e: StorageEvent) {
  if (e.key === KEY || e.key === null) applyTheme(readTheme());
}

export function subscribeTheme(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
}
