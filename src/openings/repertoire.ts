import { useCallback, useSyncExternalStore } from 'react';

/**
 * The openings you've added to your repertoire, saved in localStorage.
 * Later the drills and Ascent's opening floors will read from this.
 */
const KEY = 'torre:repertoire:v1';
const EMPTY: readonly string[] = [];
const listeners = new Set<() => void>();
let cache: readonly string[] | null = null;

function read(): readonly string[] {
  if (cache) return cache;
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    cache = Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === 'string') : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache;
}

function notify() {
  for (const listener of listeners) listener();
}

function write(next: readonly string[]) {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked (e.g. private mode): keep the in-memory copy.
  }
  notify();
}

/** Another tab changed (or cleared, key === null) storage: re-read on next access. */
function onStorage(e: StorageEvent) {
  if (e.key === KEY || e.key === null) {
    cache = null;
    notify();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
}

/** Test helper: forget the cached value so the next read comes from localStorage. */
export function resetRepertoireCache() {
  cache = null;
}

export function useRepertoire() {
  const slugs = useSyncExternalStore(subscribe, read, () => EMPTY);
  const toggle = useCallback((slug: string) => {
    const current = read();
    write(current.includes(slug) ? current.filter((s) => s !== slug) : [...current, slug]);
  }, []);
  const has = useCallback((slug: string) => slugs.includes(slug), [slugs]);
  return { slugs, has, toggle };
}
