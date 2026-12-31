import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { nine } from '../src/read.ts';
import { PILES, split, toWhole, topOf } from '../src/split.ts';
import { row } from './helpers.ts';

const sum = (p: Record<string, number>) => PILES.reduce((s, k) => s + p[k]!, 0);

describe('the piles', () => {
  it('put the plan\'s example mostly in "same position"', () => {
    const s = split(nine(['garden shed ideas,120,210,6000,6100,2%,3.44%,3.2,3.1'.split(',')]));
    expect(s.change).toBe(-90);
    expect(s.piles.ctr).toBeLessThan(-75);
    expect(sum(s.piles)).toBe(-90);
  });
  it('match a sum done by hand', () => {
    // 100 of 1,000 at position 2 became 40 of 800 at position 4, with the assumed slope of -1.2.
    // Impressions: -200 x (0.10 + 0.05) / 2 = -15. Rate: 900 x (0.05 - 0.10) = -45.
    // Position: 900 x (0.10 x 2^-1.2 - 0.10) = -50.825. The rest of the rate part: +5.825.
    const s = split([row('a', 100, 40, 1000, 800, 2, 4)]);
    expect(s.curve).toEqual({ b: -1.2, own: false, rows: 1 });
    expect(s.exact.unproven).toBeCloseTo(-15, 9);
    expect(s.exact.rank).toBeCloseTo(-50.8248, 3);
    expect(s.exact.ctr).toBeCloseTo(5.8248, 3);
    expect(s.exact.demand).toBe(0);
    expect(sum(s.piles)).toBe(-60);
  });
  it('treat a gain as the mirror of a drop', async () => {
    const n = fc.integer({ min: 1, max: 9000 });
    const pos = fc.double({ min: 1, max: 100, noNaN: true });
    await fc.assert(fc.property(n, n, n, n, pos, pos, (c0, c1, i0, i1, p0, p1) => {
      // One row, so both ways use the assumed slope.
      const [a, b] = [split([row('a', c0, c1, i0, i1, p0, p1)]).exact, split([row('a', c1, c0, i1, i0, p1, p0)]).exact];
      for (const p of PILES) expect(a[p] + b[p]).toBeCloseTo(0, 6);
    }));
  });
  it('call fewer impressions demand only when the position moved by less than 1', () => {
    expect(split([row('a', 100, 50, 1000, 500, 3, 3.9)]).piles).toMatchObject({ demand: -50, unproven: 0 });
    expect(split([row('a', 100, 50, 1000, 500, 3, 4)]).piles).toMatchObject({ demand: 0 });
    expect(split([row('a', 100, 50, 1000, 500, 3, 4)]).exact.unproven).toBeCloseTo(-50);
  });
  it('put a query that is in one period only in its own pile', () => {
    expect(split([row('gone', 30, 0, 400, 0, 3, 0), row('new', 0, 10, 0, 90, 0, 5)]).piles).toEqual({ demand: 0, unproven: 0, rank: 0, ctr: 0, list: -20, hidden: 0 });
  });
  it('put the difference with the site total in "not listed"', () => {
    const s = split([row('a', 100, 90, 1000, 1000, 3, 3)], { c0: 500, c1: 400 });
    expect(s).toMatchObject({ before: 500, after: 400, change: -100, listed: [100, 90] });
    expect(s.piles).toMatchObject({ ctr: -10, hidden: -90 });
  });
  it('say nothing about ranking when there is no position', () => {
    const s = split([row('a', 10, 5, 100, 100, 0, 3)]);
    expect(s.piles).toMatchObject({ rank: 0, ctr: -5 });
  });
  it('work for growth, for one row, and for no rows', () => {
    expect(split([row('a', 50, 120, 1000, 1000, 5, 5)]).piles.ctr).toBe(70);
    expect(split([row('a', 0, 0, 0, 0, 0, 0)]).change).toBe(0);
    expect(sum(split([]).piles)).toBe(0);
    expect(split([], { c0: 10, c1: 4 }).piles.hidden).toBe(-6);
  });
  it('always add up to the total, exactly', async () => {
    const n = fc.nat({ max: 100_000 });
    const pos = fc.oneof(fc.constant(0), fc.double({ min: 1, max: 120, noNaN: true }));
    const any = fc.record({ k: fc.string(), c0: n, c1: n, i0: n, i1: n, p0: pos, p1: pos });
    await fc.assert(fc.property(fc.array(any, { maxLength: 60 }), fc.option(fc.record({ c0: n, c1: n })), (rows, total) => {
      const s = split(rows, total);
      expect(sum(s.piles)).toBe(s.change);
      expect(Object.values(s.piles).every(Number.isInteger)).toBe(true);
      for (const p of PILES) expect(Math.abs(s.piles[p] - s.exact[p])).toBeLessThanOrEqual(1.001);
      for (const r of s.rows) expect(Math.abs(sum(r.parts) - r.change)).toBeLessThan(1e-6);
    }), { numRuns: 5000 });
  });
  it('round without losing a click', () => {
    const exact = { demand: -0.4, unproven: -0.4, rank: -0.4, ctr: -0.4, list: -0.4, hidden: 0 };
    const w = toWhole(exact, -2);
    expect(sum(w)).toBe(-2);
    expect(w.hidden).toBe(0);
  });
});

describe('the rows behind a pile', () => {
  const rows = split([row('small', 20, 10, 1000, 1000, 3, 3), row('big', 90, 20, 1000, 1000, 3, 3), row('up', 10, 30, 1000, 1000, 3, 3), row('flat', 5, 5, 100, 100, 3, 3)]).rows;
  it('are the largest ones in the direction the pile moved', () => expect(topOf(rows, 'ctr').map((r) => r.row.k)).toEqual(['big', 'small']));
  it('are none for an empty pile', () => expect(topOf(rows, 'list')).toEqual([]));
  it('mark what could be chance', () => expect(rows.map((r) => r.clear)).toEqual([false, true, true, false]));
});

it('a move of exactly one place is never called steady, whatever the decimals do', () => {
  for (let p = 1.01; p < 9; p += 0.01) {
    const p0 = Math.round(p * 100) / 100;
    const p1 = Math.round((p0 + 1) * 100) / 100;
    expect(split([{ k: 'q', c0: 50, c1: 20, i0: 500, i1: 300, p0, p1 }]).piles.demand).toBe(0);
  }
});
