import { describe, expect, test } from 'vitest';
import { SITES, move, share } from '../artifact/demo.ts';
import { addsUp, isChance, tooClose } from '../src/checks.ts';
import { PILES, split } from '../src/split.ts';
import { largest } from '../src/summary.ts';

describe('the three invented sites', () => {
  test.each(SITES)('$name: the engine finds what was done to it', (site) => {
    const s = split(site.rows);
    expect(site.rows).toHaveLength(40);
    expect(new Set(site.rows.map((r) => r.k)).size).toBe(40);
    expect([s.before, s.after]).toEqual([site.before, site.after]);
    expect(site.after / site.before).toBe(0.8);
    expect(site.weeks.slice(0, 4).reduce((a, b) => a + b)).toBe(site.before);
    expect(site.weeks.slice(4).reduce((a, b) => a + b)).toBe(site.after);
    expect(largest(s)).toBe(site.main);
    // Not only the largest: nearly the whole loss.
    expect(s.piles[site.main] / s.change).toBeGreaterThan(0.85);
    for (const p of PILES) if (p !== site.main) expect(Math.abs(s.piles[p]) < 0.1 * -s.change).toBe(true);
    expect(tooClose(s, site.main)).toBe(false);
    expect(isChance(s)).toBe(false);
    expect(addsUp(s)).toBe(true);
    expect(s.curve.own).toBe(true);
    for (const r of site.rows) { expect(r.c0).toBeLessThan(r.i0); expect(r.c1).toBeLessThan(r.i1); expect(r.p1).toBeGreaterThanOrEqual(1); }
  });
});

describe('the sliders', () => {
  const rows = SITES[0].rows;
  const at = (searches: number, places: number, clicks: number) => split(move(rows, { searches, places, clicks }));
  test('nothing moved, nothing lost', () => expect(at(0, 0, 0).change).toBe(0));
  test('one slider fills one pile', () => {
    expect(largest(at(-0.3, 0, 0))).toBe('demand');
    expect(largest(at(0, 2, 0))).toBe('rank');
    expect(largest(at(0, 0, -0.3))).toBe('ctr');
    expect(Math.abs(at(-0.3, 0, 0).piles.ctr)).toBeLessThan(60);
  });
  test('fewer searches and a fall of a place or more is not proven', () => {
    expect(at(-0.3, 0.75, 0).piles.unproven).toBe(0);
    expect(at(-0.3, 1, 0).piles.unproven).toBeLessThan(0);
    expect(at(-0.3, 1, 0).piles.demand).toBe(0);
  });
  test('the piles add up at every setting', () => {
    for (const a of [-0.5, -0.1, 0.2]) for (const b of [0, 0.5, 3, 5]) for (const c of [-0.5, 0, 0.2]) expect(addsUp(at(a, b, c))).toBe(true);
  });
});

test('share: whole numbers with the exact sum', () => {
  expect(share(10, [1, 1, 1])).toEqual([4, 3, 3]);
  expect(share(7, [0.2, 0.5, 0.3]).reduce((a, b) => a + b)).toBe(7);
});
