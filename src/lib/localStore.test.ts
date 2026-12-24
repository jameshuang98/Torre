// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createLocalStore } from './localStore';

describe('createLocalStore', () => {
  // The other rules (caching, other tabs, blocked storage) are tested through src/puzzles/store.test.ts.
  it('re-reads storage when the browser’s Back brings a frozen page to life', () => {
    const store = createLocalStore({ key: 'test', parse: (raw) => Number(raw ?? 0) });
    const { result } = renderHook(() => store.use());
    act(() => store.set(1));

    localStorage.setItem('test', '2'); // by a later visit, while this page was frozen
    const back = (persisted: boolean) => Object.assign(new Event('pageshow'), { persisted });
    act(() => void window.dispatchEvent(back(false)));
    expect(result.current).toBe(1);
    act(() => void window.dispatchEvent(back(true)));
    expect(result.current).toBe(2);
  });
});
