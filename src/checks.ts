// What stands in the way of an honest answer: too few clicks, bad dates, uneven periods, chance.
import known from './data/known-errors.json' with { type: 'json' };
import { type Period, daysIn } from './periods.ts';
import type { Export } from './read.ts';
import { PILES, type Pile, type Split, beyondChance } from './split.ts';

export const FEWEST = 100;
/** Of the clicks before. 98% of made-up sites without a change stayed inside it, and 82% of very small ones. See docs/method.md. */
export const LEAK = 0.07;

export const addsUp = (s: Split) => PILES.reduce((sum, p) => sum + s.piles[p], 0) === s.change;
export const tooFew = (s: Split) => Math.min(s.before, s.after) < FEWEST;
export const isChance = (s: Split) => !beyondChance(s.before, s.after);

const touches = (p: Period, from: string, to: string) => !!p.from && !!p.to && p.from <= to && p.to >= from;
/** Known faults in Google's own impression data that fall in one of the periods. */
export const badDates = (periods: [Period, Period]) => known.errors.filter((e) => periods.some((p) => touches(p, e.from, e.to)));
export const errorsChecked = known;

/** Position and same-position clicks leak into each other. This tells when a pile is too small to trust. */
export function tooClose(s: Split, pile: Pile): boolean {
  if (pile !== 'rank' && pile !== 'ctr') return false;
  const { rank, ctr } = s.exact;
  if (!s.piles[pile]) return false;
  const base = LEAK * s.before;
  // A site can have a steeper or flatter curve than the one line drawn through it, so a large move leaks more.
  return pile === 'rank' ? Math.abs(rank) <= base : Math.abs(ctr) <= Math.max(base, 0.3 * Math.abs(rank));
}

/** Plain warnings about this export, most important first. */
export function warnings(e: Export): string[] {
  const out: string[] = [];
  const [a, b] = e.periods.map(daysIn) as [number, number];
  if (a && b && a !== b) out.push(`The periods are not the same length: ${a} days and ${b} days. A longer period has more clicks, so this comparison is not fair. Export two periods of the same length.`);
  if (e.mode === 'two') {
    out.push(`You dropped two separate exports. ${e.cut ? 'Google cut at least one list at 1,000 rows, so many' : 'If Google cut a list at 1,000 rows,'} queries can look new or lost when they only moved on or off the list. A compare export avoids this.`);
  }
  if (e.filters.length) out.push(`A filter was on when you exported: ${e.filters.join('; ')}. The numbers cover only that part. With a query filter, Google also leaves its hidden queries out of the total.`);
  if (!e.totals) out.push('There was no device or country file, so I only know the clicks in the list. Drop the whole zip to see the clicks Google does not list.');
  return out;
}
/** Clicks in the list as a share of all clicks, in the weaker period. */
export const coverage = (s: Split) => Math.min(s.before ? s.listed[0] / s.before : 1, s.after ? s.listed[1] / s.after : 1, 1);
