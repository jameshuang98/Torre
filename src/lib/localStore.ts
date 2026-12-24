import { useSyncExternalStore } from 'react';

export interface LocalStore<T> {
  /** The current value. The same object until something changes, as useSyncExternalStore needs. */
  get(): T;
  /** Saves a new value and tells every subscriber. */
  set(next: T): void;
  /** The current value, as a hook. */
  use(): T;
  /** Test helper: forget the cached value so the next read comes from localStorage. */
  resetCache(): void;
}

interface LocalStoreOptions<T> {
  key: string;
  /** Turns whatever is stored (null when nothing is) into a valid value. Must not throw. */
  parse: (raw: string | null) => T;
}

/** One value kept in localStorage, cached in memory and kept in step with other tabs. Create it once, at module level. */
export function createLocalStore<T>({ key, parse }: LocalStoreOptions<T>): LocalStore<T> {
  const listeners = new Set<() => void>();
  let cache: { value: T } | null = null;

  function storageGet(): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null; // storage blocked
    }
  }

  function get(): T {
    cache ??= { value: parse(storageGet()) };
    return cache.value;
  }

  function notify() {
    for (const listener of listeners) listener();
  }

  function set(next: T) {
    cache = { value: next };
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Storage full or blocked (e.g. private mode): keep the in-memory copy.
    }
    notify();
  }

  function resetCache() {
    cache = null;
  }

  /** Storage changed behind our back: re-read on next access. */
  function refresh() {
    resetCache();
    notify();
  }

  // Listen for as long as the module is loaded, not only while a page is subscribed:
  // otherwise a page that comes back would see (and then save over) an out-of-date copy.
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (e.key === key || e.key === null) refresh(); // another tab changed (or cleared, key === null) storage
    });
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) refresh(); // the browser's Back brought a frozen page to life, and it may have missed changes
    });
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  return { get, set, use: () => useSyncExternalStore(subscribe, get, get), resetCache };
}
