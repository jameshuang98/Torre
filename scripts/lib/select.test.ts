import { describe, expect, it } from 'vitest';
import { shareCap } from './motif.ts';
import { Shortlist, compareOutput, compareQuality, selectBand, targetSize, type Candidate, type SelectOptions } from './select.ts';

function candidate(id: string, motif: string, popularity: number, plays = 1000, rating = 1000): Candidate {
  return {
    id,
    motif,
    popularity,
    plays,
    rating,
    row: [id, '8/8/8/8/8/8/k7/4K3 w - - 0 1', 'e1d1 a2b2', rating, popularity, plays, motif, ''],
  };
}

/** A fixed-seed shuffle (mulberry32), so the tests are repeatable. */
function shuffled<T>(items: readonly T[], seed: number): T[] {
  const out = [...items];
  let s = seed;
  const random = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function group(candidates: readonly Candidate[]): Map<string, Candidate[]> {
  const byMotif = new Map<string, Candidate[]>();
  for (const c of candidates) byMotif.set(c.motif, [...(byMotif.get(c.motif) ?? []), c]);
  return byMotif;
}

const ids = (cs: readonly Candidate[]) => cs.map((c) => c.id);

describe('ordering', () => {
  it('ranks by popularity, then plays, then id', () => {
    const cs = [candidate('b', 'fork', 90, 5000), candidate('a', 'fork', 90, 5000), candidate('c', 'fork', 95, 1000), candidate('d', 'fork', 90, 9000)];
    expect(ids([...cs].sort(compareQuality))).toEqual(['c', 'd', 'a', 'b']);
  });

  it('writes rows by rating, then id', () => {
    const cs = [candidate('b', 'fork', 90, 1000, 700), candidate('a', 'fork', 90, 1000, 700), candidate('c', 'fork', 90, 1000, 650)];
    expect(ids([...cs].sort(compareOutput))).toEqual(['c', 'a', 'b']);
  });
});

describe('Shortlist', () => {
  it('keeps the best candidates whatever order they come in', () => {
    const all = Array.from({ length: 200 }, (_, i) => candidate(`p${String(i).padStart(3, '0')}`, 'fork', 85 + (i % 16), 1000 + ((i * 37) % 101)));
    const best = ids([...all].sort(compareQuality).slice(0, 25));
    for (const seed of [1, 2, 3]) {
      const list = new Shortlist(25);
      for (const c of shuffled(all, seed)) list.offer(c);
      expect(ids(list.items)).toEqual(best);
    }
  });
});

/** Motif counts named m0, m1, ... */
const counts = (...ns: number[]) => new Map(ns.map((n, i) => [`m${i}`, n]));

describe('targetSize', () => {
  it('is the largest size the motif cap allows', () => {
    expect(targetSize(counts(10, 10, 10, 10, 10), 100, 20)).toBe(50);
    expect(targetSize(counts(100), 10, 20)).toBe(1);
    expect(targetSize(counts(), 10, 20)).toBe(0);
    expect(targetSize(counts(...Array<number>(20).fill(1000)), 2500, 20)).toBe(2500);
  });

  it('also respects a group cap', () => {
    // m0..m2 (40 each) share a 30% cap; m3..m7 hold 12 each, 60 in all.
    // Size 85: the group gives 25 (30% of 85), 25 + 60 = 85. Size 86..100: the
    // group gives 25..30 and the others still 60, short of the size.
    const available = counts(40, 40, 40, 12, 12, 12, 12, 12);
    const group = { motifs: new Set(['m0', 'm1', 'm2']), capPercent: 30 };
    expect(targetSize(available, 100, 20, group)).toBe(85);
    // Without the group cap, the three give 20 each at size 100: 60 + 60 >= 100.
    expect(targetSize(available, 100, 20)).toBe(100);
  });

  it('never searches past the candidates it has', () => {
    // Counting down from a billion would hang; it starts at the 25 candidates.
    expect(targetSize(counts(5, 5, 5, 5, 5), 1e9, 20)).toBe(25);
  });

  it('caps at a share of the band, at least one puzzle', () => {
    expect(shareCap(2500, 20)).toBe(500);
    expect(shareCap(3, 20)).toBe(1);
  });
});

describe('selectBand', () => {
  const options: SelectOptions = { perBand: 100, capPercent: 20, floors: [['skewer', 5]] };

  // Six motifs of 40 candidates. Skewers are the least popular of all.
  const motifs = ['fork', 'pin', 'mateIn1', 'mateIn2', 'other', 'skewer'];
  const pool = motifs.flatMap((motif, m) =>
    Array.from({ length: 40 }, (_, i) =>
      candidate(`${motif}-${String(i).padStart(2, '0')}`, motif, motif === 'skewer' ? 85 : 100 - (i % 10), 1000 + m * 10 + i, 1000 + ((i * 7 + m) % 100)),
    ),
  );

  it('fills the band, caps every motif and honours the floor', () => {
    const picked = selectBand(group(pool), options);
    expect(picked).toHaveLength(100);
    const counts = new Map<string, number>();
    for (const c of picked) counts.set(c.motif, (counts.get(c.motif) ?? 0) + 1);
    for (const n of counts.values()) expect(n).toBeLessThanOrEqual(20);
    // The skewers lose every quality comparison, so only the floor (5% of 100) gets them in.
    expect(counts.get('skewer')).toBe(5);
    expect(ids(picked.filter((c) => c.motif === 'skewer'))).toEqual(
      ids(pool.filter((c) => c.motif === 'skewer').sort(compareQuality).slice(0, 5).sort(compareOutput)),
    );
  });

  it('picks the best puzzles of each motif', () => {
    const picked = selectBand(group(pool), options);
    for (const motif of motifs) {
      const mine = picked.filter((c) => c.motif === motif);
      const best = pool.filter((c) => c.motif === motif).sort(compareQuality).slice(0, mine.length);
      expect(new Set(ids(mine)), motif).toEqual(new Set(ids(best)));
    }
  });

  it('shrinks a band that is short on variety instead of breaking the cap', () => {
    const lopsided = [...pool.filter((c) => c.motif === 'fork'), ...pool.filter((c) => c.motif === 'pin').slice(0, 3)];
    // Every size from 3 up would need a third motif to stay under the cap; two motifs allow 2.
    expect(selectBand(group(lopsided), { ...options, floors: [] })).toHaveLength(2);
  });

  it('keeps a group of motifs under its shared cap, and gives the slots to the rest', () => {
    const mates = { motifs: new Set(['mateIn1', 'mateIn2']), capPercent: 30 };
    // Mates are the most popular here, so without the group cap they take 20 + 20.
    const popularMates = pool.map((c) => (c.motif.startsWith('mate') ? { ...c, popularity: 100, plays: 99999 } : c));
    const without = selectBand(group(popularMates), options);
    expect(without.filter((c) => c.motif.startsWith('mate'))).toHaveLength(40);
    const withCap = selectBand(group(popularMates), { ...options, group: mates });
    expect(withCap).toHaveLength(100);
    expect(withCap.filter((c) => c.motif.startsWith('mate'))).toHaveLength(30);
    // The 10 freed slots go to the best of the rest, up to their own cap.
    expect(withCap.filter((c) => !c.motif.startsWith('mate'))).toHaveLength(70);
  });

  it('applies floors in order, and the group cap to them too', () => {
    const mates = { motifs: new Set(['mateIn1', 'mateIn2']), capPercent: 30 };
    const floors = [['mateIn1', 25], ['mateIn2', 25], ['skewer', 5]] as const;
    const picked = selectBand(group(pool), { ...options, group: mates, floors });
    const count = (m: string) => picked.filter((c) => c.motif === m).length;
    expect(picked).toHaveLength(100);
    expect(count('mateIn1')).toBe(20); // Its floor of 25, cut to the motif cap of 20.
    expect(count('mateIn2')).toBe(10); // The group cap of 30 leaves 10 for its floor, and none for the fill.
    // fork, pin and other fill to their cap (60); the last 10 slots can only go to skewers.
    expect(count('skewer')).toBe(10);
  });

  it('gives the same rows, sorted by rating then id, whatever the input order', () => {
    const expected = ids(selectBand(group(pool), options));
    expect(expected).toEqual(ids(selectBand(group(pool), options).sort(compareOutput)));
    for (const seed of [7, 8]) expect(ids(selectBand(group(shuffled(pool, seed)), options))).toEqual(expected);
  });
});
