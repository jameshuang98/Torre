import { useCallback } from 'react';
import { createLocalStore } from '../lib/localStore';

/** The slugs of the openings you've added to your repertoire, oldest first, saved in localStorage. */
export const STORAGE_KEY = 'torre:repertoire:v1';

function parse(raw: string | null): readonly string[] {
  try {
    const data: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(data) ? data.filter((s): s is string => typeof s === 'string') : [];
  } catch {
    return [];
  }
}

const store = createLocalStore({ key: STORAGE_KEY, parse });

export const getRepertoire = store.get;
/** Test helper: forget the cached value so the next read comes from localStorage. */
export const resetRepertoireCache = store.resetCache;

export function useRepertoire() {
  const slugs = store.use();
  const toggle = useCallback((slug: string) => {
    const current = store.get();
    store.set(current.includes(slug) ? current.filter((s) => s !== slug) : [...current, slug]);
  }, []);
  const has = useCallback((slug: string) => slugs.includes(slug), [slugs]);
  return { slugs, has, toggle };
}
