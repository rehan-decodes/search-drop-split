import { type Curve, curve } from './curve.ts';
import type { Row } from './read.ts';

export const PILES = ['demand', 'unproven', 'rank', 'ctr', 'list', 'hidden'] as const;
export type Pile = (typeof PILES)[number];
export type Parts = Record<Pile, number>;
export interface SplitRow { row: Row; change: number; parts: Parts; /** Larger than chance alone would usually make it. */ clear: boolean }
export interface Split {
  before: number;
  after: number;
  change: number;
  /** Clicks in the listed rows, before and after. */
  listed: [number, number];
  /** Exact, with fractions. */
  exact: Parts;
  /** Whole clicks that add up to `change`. */
  piles: Parts;
  rows: SplitRow[];
  curve: Curve;
}

const none = (): Parts => ({ demand: 0, unproven: 0, rank: 0, ctr: 0, list: 0, hidden: 0 });

/** Clicks come and go by chance. Twice the square root is about what luck does to a steady count. */
export const beyondChance = (c0: number, c1: number) => Math.abs(c1 - c0) > 2 * Math.sqrt(c0 + c1);

function splitRow(row: Row, b: number): SplitRow {
  const { c0, c1, i0, i1, p0, p1 } = row;
  const change = c1 - c0;
  const parts = none();
  if (!i0 || !i1) parts.list = change;
  else {
    const [r0, r1] = [c0 / i0, c1 / i1];
    const seen = (i0 + i1) / 2;
    const impressions = ((i1 - i0) * (r0 + r1)) / 2;
    // Without a position there is nothing to say about ranking.
    // The step always goes from the better place down to the worse one, so a gain is the mirror of a drop.
    // Stretching a small click rate upwards instead overshot by 71% in the simulator.
    if (p0 > 0 && p1 > 0) parts.rank = p1 >= p0 ? seen * (r0 * (p1 / p0) ** b - r0) : seen * (r1 - r1 * (p0 / p1) ** b);
    parts.ctr = change - impressions - parts.rank;
    // The small margin is for decimals: 3.35 - 2.35 is a hair under 1 on a computer.
    parts[p0 > 0 && p1 > 0 && Math.abs(p1 - p0) < 1 - 1e-9 ? 'demand' : 'unproven'] = impressions;
  }
  return { row, change, parts, clear: beyondChance(c0, c1) };
}

/** Rounds every part, and gives the clicks lost in rounding to the parts that were cut the most. */
export function toWhole(exact: Parts, total: number): Parts {
  const whole = none();
  for (const p of PILES) whole[p] = Math.floor(exact[p]);
  let left = Math.round(total - PILES.reduce((s, p) => s + whole[p], 0));
  const order = [...PILES].filter((p) => exact[p] !== 0).sort((x, y) => (exact[y] - whole[y]) - (exact[x] - whole[x]));
  for (let i = 0; left > 0 && order.length; i++, left--) whole[order[i % order.length]!]++;
  return whole;
}

export function addUp(rows: SplitRow[], hidden = 0): Parts {
  const exact = none();
  for (const r of rows) for (const p of PILES) exact[p] += r.parts[p];
  exact.hidden += hidden;
  return exact;
}

/** `total` is the whole site. Without it the listed rows are all there is. */
export function split(rows: Row[], total?: { c0: number; c1: number } | null): Split {
  const slope = curve(rows);
  const out = rows.map((r) => splitRow(r, slope.b));
  const listed: [number, number] = [rows.reduce((s, r) => s + r.c0, 0), rows.reduce((s, r) => s + r.c1, 0)];
  const { c0: before, c1: after } = total ?? { c0: listed[0], c1: listed[1] };
  const change = after - before;
  const exact = addUp(out, change - (listed[1] - listed[0]));
  return { before, after, change, listed, exact, piles: toWhole(exact, change), rows: out, curve: slope };
}

/** The rows that moved a pile most, in the direction the pile moved. */
export function topOf(rows: SplitRow[], pile: Pile, n = 10): SplitRow[] {
  const way = Math.sign(rows.reduce((s, r) => s + r.parts[pile], 0)) || -1;
  return rows.filter((r) => Math.round(r.parts[pile] * way) > 0).sort((a, b) => way * (b.parts[pile] - a.parts[pile])).slice(0, n);
}
