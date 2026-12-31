// Three invented sites. Each loses a fifth of its clicks for a different reason, and the
// real engine has to find that reason. tests/demo.test.ts checks it.
import type { Row } from '../src/read.ts';
import type { Pile } from '../src/split.ts';

export interface Site {
  name: string;
  before: number;
  after: number;
  /** The pile that must come out largest. */
  main: Pile;
  /** What was done to the invented numbers. */
  did: string;
  /** Where the owner of such a site would look first. */
  look: string;
  /** Clicks for each of eight weeks, four before and four after. */
  weeks: number[];
  rows: Row[];
}

const SLOPE = -1.2;
/** The same "random" number every time, so the page never changes. */
const wave = (n: number) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };

/** Whole numbers with exactly this sum. */
export function share(total: number, weights: number[]): number[] {
  const all = weights.reduce((a, b) => a + b, 0);
  const exact = weights.map((w) => (total * w) / all);
  const out = exact.map(Math.floor);
  const order = exact.map((e, i) => [e - out[i]!, i] as const).sort((a, b) => b[0] - a[0]);
  for (let i = 0, left = total - out.reduce((a, b) => a + b, 0); i < left; i++) out[order[i]![1]]!++;
  return out;
}

interface Plan { seed: number; things: string[]; names: string[]; from: [number, number]; searches: number; clicks: number; /** Every fifth name falls this many places. */ falls?: { names: number[]; by: number } }
type Told = Pick<Site, 'name' | 'before' | 'after' | 'main' | 'did' | 'look'>;

function site(told: Told, p: Plan): Site {
  const vary = (n: number, by: number) => 1 + by * (2 * wave(p.seed + n) - 1);
  const list = p.things.flatMap((thing, t) => p.names.map((name, n) => ({ k: name.replace('{}', thing), falls: !!p.falls?.names.includes(n), weight: 1 / (t + 1.5) / (n + 2) })));
  const place = list.map((_, i) => p.from[0] + (p.from[1] - p.from[0]) * wave(p.seed + i * 3));
  const next = list.map((q, i) => place[i]! + (q.falls ? p.falls!.by * vary(i * 5, 0.15) : 0.2 * (2 * wave(p.seed + i * 7) - 1)));
  const c0 = share(told.before, list.map((q, i) => q.weight * vary(i * 11, 0.3)));
  const i0 = c0.map((c, i) => Math.max(1, Math.round(c / (0.3 * place[i]! ** SLOPE * vary(i * 13, 0.12)))));
  const i1 = i0.map((n, i) => Math.round(n * p.searches * vary(i * 17, 0.04)));
  const c1 = share(told.after, c0.map((c, i) => (c / i0[i]!) * i1[i]! * p.clicks * (list[i]!.falls ? (next[i]! / place[i]!) ** SLOPE : 1) * vary(i * 19, 0.03)));
  const two = (n: number) => Math.round(n * 100) / 100;
  const four = (total: number, n: number) => share(total, [0, 1, 2, 3].map((w) => vary(w + n, 0.05)));
  return {
    ...told,
    weeks: [...four(told.before, 100), ...four(told.after, 200)],
    rows: list.map((q, i) => ({ k: q.k, c0: c0[i]!, c1: c1[i]!, i0: i0[i]!, i1: i1[i]!, p0: two(place[i]!), p1: two(next[i]!) })),
  };
}

export const SITES: [Site, Site, Site] = [
  site({
    name: 'Garden shop', before: 6900, after: 5520, main: 'demand',
    did: 'I took away a fifth of the searches, as the end of summer would. Its places in Google stayed the same. Nobody outranked this shop.',
    look: 'Look first at the same weeks last year. If they fell too, it is the season.',
  }, { seed: 3, things: ['garden shed', 'patio set', 'parasol', 'hose reel', 'raised bed', 'lawn mower', 'bird bath', 'trellis'], names: ['{}', '{} sale', 'best {}', 'small {}', '{} delivery'], from: [1.6, 7], searches: 0.8, clicks: 1 }),
  site({
    name: 'Recipe blog', before: 7200, after: 5760, main: 'ctr',
    did: 'Same searches, same places. I only took away a fifth of the clicks. An AI answer above the results can do that. So can ads, or a weaker title.',
    look: 'Look first at the results page itself. Search for your best queries and see what sits above you now.',
  }, { seed: 41, things: ['lentil soup', 'banana bread', 'chicken curry', 'flatbread', 'rice pudding', 'tomato pasta', 'potato salad', 'oat biscuits'], names: ['{} recipe', 'easy {}', 'how long to cook {}', 'can you freeze {}', '{} calories'], from: [1.6, 7], searches: 1, clicks: 0.8 }),
  site({
    name: 'Repair service', before: 1500, after: 1200, main: 'rank',
    did: 'Same searches. I moved two in every five queries down, from about position 3 to about position 5. This is the one that was outranked.',
    look: 'Look first at the pages that now sit above yours, and at what changed on your own page.',
  }, { seed: 77, things: ['washing machine', 'boiler', 'dishwasher', 'fridge', 'oven', 'tumble dryer', 'cooker hood', 'freezer'], names: ['{} repair', '{} repair cost', '{} not working', 'emergency {} repair', '{} spare parts'], from: [2.6, 3.4], searches: 1, clicks: 1, falls: { names: [0, 3], by: 1.8 } }),
];

/** The garden shop, with the three sliders applied. */
export function move(rows: Row[], change: { searches: number; places: number; clicks: number }): Row[] {
  return rows.map((r) => {
    const i1 = Math.round(r.i0 * (1 + change.searches));
    const p1 = r.p0 + change.places;
    return { ...r, i1, p1, c1: Math.min(i1, Math.round((r.c0 / r.i0) * i1 * (p1 / r.p0) ** SLOPE * (1 + change.clicks))) };
  });
}
