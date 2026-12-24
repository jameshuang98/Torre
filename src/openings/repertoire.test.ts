// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { resetRepertoireCache, useRepertoire } from './repertoire';

describe('useRepertoire', () => {
  const KEY = 'torre:repertoire:v1';
  beforeEach(() => {
    localStorage.clear();
    resetRepertoireCache();
  });

  it('toggles openings and saves them', () => {
    const { result } = renderHook(() => useRepertoire());
    act(() => result.current.toggle('italian-game'));
    expect(result.current.has('italian-game')).toBe(true);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(['italian-game']);
    act(() => result.current.toggle('italian-game'));
    expect(result.current.slugs).toEqual([]);
  });

  it('survives corrupted storage', () => {
    localStorage.setItem(KEY, '{not json');
    const { result } = renderHook(() => useRepertoire());
    expect(result.current.slugs).toEqual([]);
    localStorage.setItem(KEY, JSON.stringify(['a', 3, null, 'b']));
    resetRepertoireCache();
    const second = renderHook(() => useRepertoire());
    expect(second.result.current.slugs).toEqual(['a', 'b']);
  });

  it('picks up changes made in another tab', () => {
    const { result } = renderHook(() => useRepertoire());
    localStorage.setItem(KEY, JSON.stringify(['london-system']));
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: KEY })));
    expect(result.current.slugs).toEqual(['london-system']);
  });
});
