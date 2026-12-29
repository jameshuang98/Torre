import { describe, expect, it } from 'vitest';
import { normalizeSearch } from './LibraryPage';

describe('normalizeSearch', () => {
  it('matches common ways of typing opening names and moves', () => {
    const target = normalizeSearch('Queen’s Gambit Declined');
    for (const q of ["queen's gambit", 'queens gambit', 'Queen’s']) expect(target).toContain(normalizeSearch(q));
    expect(normalizeSearch('Caro-Kann')).toContain(normalizeSearch('caro kann'));
    expect(normalizeSearch('1. e4 e5')).toContain(normalizeSearch('1.e4'));
  });
});
