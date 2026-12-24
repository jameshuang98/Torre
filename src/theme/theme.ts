/** Each theme's name in the UI, and its `<meta name="theme-color">`, which matches the page background. */
export const THEMES = {
  classic: { label: 'Classic', color: '#121316' },
  wayfarer: { label: 'Wayfarer', color: '#3a2a38' },
} as const;

export type Theme = keyof typeof THEMES;

/** index.html reads this key too, to set the theme before the first paint. */
const KEY = 'torre:theme:v1';
const listeners = new Set<() => void>();

function parseTheme(value: string | null | undefined): Theme {
  if (value === 'citadel') return 'wayfarer'; // the theme it replaced, still saved in some browsers
  return value != null && Object.hasOwn(THEMES, value) ? (value as Theme) : 'classic';
}

/** The saved theme. */
export function readTheme(): Theme {
  try {
    return parseTheme(localStorage.getItem(KEY));
  } catch {
    return 'classic';
  }
}

/** The theme on screen. The attribute holds it, so it still works when storage is blocked. */
export function currentTheme(): Theme {
  return parseTheme(document.documentElement.dataset.theme);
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
