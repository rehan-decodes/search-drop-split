import { describe, expect, it } from 'vitest';
import { curve } from '../src/curve.ts';
import { row } from './helpers.ts';

const site = (b: number, n = 40) => Array.from({ length: n }, (_, i) => {
  const p = 1 + i / 3;
  return row(`q${i}`, 100_000 * 0.3 * p ** b, 0, 100_000, 0, p, 0);
});

describe('the click curve', () => {
  it('finds the slope of the site', () => {
    expect(curve(site(-1)).b).toBeCloseTo(-1, 6);
    expect(curve(site(-1))).toMatchObject({ own: true, rows: 40 });
  });
  it('falls back to -1.2 with too few rows or a slope no site has', () => {
    for (const rows of [[], site(-1, 19), site(-0.1), site(-3.5), site(1), Array.from({ length: 30 }, (_, i) => row(`q${i}`, 10, 0, 100, 0, 3, 0))]) expect(curve(rows)).toMatchObject({ b: -1.2, own: false });
  });
  it('leaves out rows with few impressions, no clicks or no position', () => {
    expect(curve([row('a', 5, 0, 49, 0, 2, 0), row('b', 0, 0, 900, 0, 2, 0), row('c', 5, 0, 900, 0, 0, 0)]).rows).toBe(0);
  });
});
