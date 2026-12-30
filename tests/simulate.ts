// Made-up sites where the reason for the loss is known. Does the split find it?
// npm run simulate prints the table in docs/method.md.
import type { Row } from '../src/read.ts';
import { type Parts, PILES, split } from '../src/split.ts';

export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Click rates by position, falling harder near the top than the engine assumes. Invented. */
const RATE = [0.28, 0.15, 0.105, 0.075, 0.055, 0.042, 0.033, 0.026, 0.021, 0.018];
function rateAt(p: number): number {
  const i = Math.floor(p) - 1;
  if (i >= 9) return 0.018 * (10 / p) ** 1.8;
  return RATE[i]! + (RATE[i + 1]! - RATE[i]!) * (p - i - 1);
}
function normal(r: () => number): number {
  return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
}
const chance = (mean: number, r: () => number) => Math.max(0, Math.round(mean + Math.sqrt(mean) * normal(r)));

export interface Truth { demand?: number; position?: number; rate?: number; queries?: number; /** Reported impressions in the period before, as a factor. */ wrong?: number }
export function site(seed: number, truth: Truth = {}): Row[] {
  const r = random(seed);
  return Array.from({ length: truth.queries ?? 300 }, (_, n) => {
    const volume = 9000 / (n + 4) ** 0.75;
    const place = 1 + 14 * r() ** 1.4;
    const taste = Math.exp(0.35 * normal(r));
    const period = (demand: number, move: number, rate: number) => {
      const p = Math.max(1, place + move + 0.25 * normal(r));
      const i = chance(volume * demand, r);
      return { i, p: Math.round(p * 100) / 100, c: Math.min(i, chance(i * Math.min(0.9, rateAt(p) * taste * rate), r)) };
    };
    const a = period(1, 0, 1);
    const b = period(truth.demand ?? 1, truth.position ?? 0, truth.rate ?? 1);
    return { k: `query ${n}`, c0: a.c, c1: b.c, i0: Math.round(a.i * (truth.wrong ?? 1)), i1: b.i, p0: a.i ? a.p : 0, p1: b.i ? b.p : 0 };
  });
}
export function average(truth: Truth, runs = 50): Parts & { change: number; before: number } {
  const t = { change: 0, before: 0, ...Object.fromEntries(PILES.map((p) => [p, 0])) } as Parts & { change: number; before: number };
  for (let seed = 1; seed <= runs; seed++) {
    const s = split(site(seed, truth));
    t.change += s.change / runs;
    t.before += s.before / runs;
    for (const p of PILES) t[p] += s.exact[p] / runs;
  }
  return t;
}
/** What a separate export of each period would show: the top 1,000 of each, and nothing about the rest. */
export function twoLists(rows: Row[], limit = 1000): Row[] {
  const top = (c: 'c0' | 'c1', i: 'i0' | 'i1') => new Set([...rows].sort((a, b) => b[c] - a[c] || b[i] - a[i]).slice(0, limit).map((r) => r.k));
  const [before, after] = [top('c0', 'i0'), top('c1', 'i1')];
  return rows.filter((r) => before.has(r.k) || after.has(r.k)).map((r) => ({ ...r, ...(before.has(r.k) ? {} : { c0: 0, i0: 0, p0: 0 }), ...(after.has(r.k) ? {} : { c1: 0, i1: 0, p1: 0 }) }));
}

export const CASES: Array<[string, Truth]> = [
  ['None', {}],
  ['Demand 30% lower', { demand: 0.7 }],
  ['All positions 3 lower', { position: 3 }],
  ['All positions 3 better', { position: -3 }],
  ['Click rate 40% lower, same position', { rate: 0.6 }],
];
if (import.meta.main) {
  const n = (x: number) => (Math.round(x) || 0).toLocaleString('en-US');
  console.log('| True change | Clicks before | Total | Demand | Impressions, position moved | Position | Same-position clicks | Worst single leak |\n|---|---|---|---|---|---|---|---|');
  for (const [name, truth] of CASES) {
    const t = average(truth);
    // What landed in the wrong one of the two piles that are hard to tell apart, on the worst of 50 sites.
    const worst = Math.max(...Array.from({ length: 50 }, (_, i) => { const s = split(site(i + 1, truth)); return Math.abs(truth.position ? s.exact.ctr : s.exact.rank) / s.before; }));
    console.log(`| ${name} | ${[t.before, t.change, t.demand, t.unproven, t.rank, t.ctr].map(n).join(' | ')} | ${(100 * worst).toFixed(1)}% of the clicks before |`);
  }
  console.log();
  const two = split(twoLists(site(1, { queries: 3000 })));
  const gone = two.rows.filter((r) => !r.row.i1);
  const fresh = two.rows.filter((r) => !r.row.i0);
  const add = (rows: typeof gone) => n(rows.reduce((s, r) => s + r.change, 0));
  console.log(`Trap 1, two separate exports of 3,000 queries, nothing changed: ${gone.length} queries "lost" (${add(gone)} clicks), ${fresh.length} "new" (${add(fresh)}).`);
  const wrong = average({ wrong: 1.25 });
  console.log(`Trap 2, impressions 25% too high before, nothing changed: demand ${n(wrong.demand)}, same-position clicks ${n(wrong.ctr)}.`);
}
