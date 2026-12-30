import { describe, expect, it } from 'vitest';
import { addsUp, badDates, coverage, isChance, tooClose, tooFew, warnings } from '../src/checks.ts';
import type { Period } from '../src/periods.ts';
import type { Export } from '../src/read.ts';
import { split } from '../src/split.ts';
import { headline, summary, verdict } from '../src/summary.ts';
import { row } from './helpers.ts';
import { CASES, average, site, twoLists } from './simulate.ts';

const p = (from?: string, to?: string): Period => ({ label: 'x', from, to, sure: from ? 'stated' : 'unknown' });
const good: [Period, Period] = [p('2026-11-01', '2026-11-28'), p('2026-11-29', '2026-12-26')];
const pack = (more: Partial<Export> = {}): Export => ({ mode: 'compare', periods: good, queries: [], pages: [], totals: { c0: 1, c1: 1, i0: 1, i1: 1, from: 'devices' }, daily: [], filters: [], cut: false, ...more });

describe('sites where the answer is known', () => {
  const [none, demand, position, better, rate] = CASES.map(([, t]) => average(t));
  const near = (x: number, y: number, by: number) => expect(Math.abs(x - y), `${Math.round(x)} should be within ${by} of ${Math.round(y)}`).toBeLessThanOrEqual(by);
  it('nothing changed', () => { for (const k of ['demand', 'unproven', 'rank', 'ctr'] as const) near(none![k], 0, 290); });
  it('30% less demand', () => { near(demand!.demand, demand!.change, 100); near(demand!.rank, 0, 290); near(demand!.ctr, 0, 290); });
  it('three places lower', () => { near(position!.rank, position!.change, 290); near(position!.demand, 0, 50); near(position!.unproven, 0, 50); });
  it('three places better: too high, but by no more than a quarter', () => { near(better!.rank, better!.change, better!.change / 4); near(better!.demand, 0, 50); });
  it('40% fewer clicks at the same place', () => { near(rate!.ctr, rate!.change, 290); near(rate!.rank, 0, 290); });
});

describe('checks', () => {
  it('stop under 100 clicks in either period', () => {
    expect(tooFew(split([], { c0: 99, c1: 500 }))).toBe(true);
    expect(tooFew(split([], { c0: 500, c1: 99 }))).toBe(true);
    expect(tooFew(split([], { c0: 100, c1: 100 }))).toBe(false);
  });
  it('hide the split when a period touches the days with wrong impressions', () => {
    expect(badDates(good)).toEqual([]);
    expect(badDates([p('2026-04-27', '2026-05-24'), p('2026-05-25', '2026-06-21')])).toHaveLength(1);
    expect(badDates([p('2026-04-28', '2026-05-25'), p('2026-05-26', '2026-06-22')])).toEqual([]);
    expect(badDates([p('2025-04-15', '2025-05-12'), p('2026-04-28', '2026-05-25')])).toEqual([]);
    expect(badDates([p('2025-12-01', '2025-12-28'), p('2026-12-01', '2026-12-28')])).toHaveLength(1);
  });
  it('would be fooled by those days, which is why they are hidden (trap 2)', () => {
    const t = average({ wrong: 1.25 }, 20);
    expect(t.demand).toBeLessThan(-1500);
    expect(t.ctr).toBeGreaterThan(1500);
  });
  it('warn about two separate exports (trap 1)', () => {
    const s = split(twoLists(site(1, { queries: 3000 })));
    expect(s.rows.filter((r) => !r.row.i1).length).toBeGreaterThan(150);
    expect(warnings(pack({ mode: 'two', cut: true }))[0]).toMatch(/cut at least one list at 1,000 rows/);
    expect(warnings(pack({ mode: 'two' }))[0]).toMatch(/^You dropped two separate exports\. If Google cut/);
    expect(warnings(pack())).toEqual([]);
  });
  it('warn about uneven periods, filters and a missing total', () => {
    expect(warnings(pack({ periods: [p('2026-10-01', '2026-10-31'), p('2026-11-01', '2026-11-30')] }))[0]).toMatch(/31 days and 30 days/);
    expect(warnings(pack({ filters: ['Query: +shed'] }))[0]).toMatch(/Query: \+shed/);
    expect(warnings(pack({ totals: null }))[0]).toMatch(/no device or country file/);
  });
  it('tell chance from a change', () => {
    expect(isChance(split([], { c0: 1000, c1: 960 }))).toBe(true);
    expect(isChance(split([], { c0: 1000, c1: 800 }))).toBe(false);
  });
  it('call small position and same-position piles too close', () => {
    const s = split([row('a', 1000, 960, 9000, 9000, 3, 3)]);
    expect(tooClose(s, 'ctr')).toBe(true);
    expect(tooClose(s, 'demand')).toBe(false);
    expect(tooClose(split([row('a', 1000, 500, 9000, 9000, 3, 3)]), 'ctr')).toBe(false);
  });
  it('stay inside the band on most made-up sites', () => {
    let out = 0;
    for (let seed = 1; seed <= 200; seed++) if (!tooClose(split(site(seed, { demand: 0.7 })), 'rank')) out++;
    expect(out).toBeLessThanOrEqual(12);
  });
  it('know how much of the traffic is listed', () => {
    expect(coverage(split([row('a', 30, 20, 100, 100, 3, 3)], { c0: 60, c1: 100 }))).toBe(0.2);
    expect(coverage(split([row('a', 30, 20, 100, 100, 3, 3)]))).toBe(1);
  });
});

describe('the words', () => {
  it('change with the direction', () => {
    expect(headline({ before: 6900, after: 5660, change: -1240 })).toBe('Clicks fell by 1,240, from 6,900 to 5,660.');
    expect(headline({ before: 100, after: 150, change: 50 })).toBe('Clicks grew by 50, from 100 to 150.');
    expect(headline({ before: 5, after: 5, change: 0 })).toMatch(/did not change/);
    expect(verdict(split([row('a', 500, 900, 9000, 9000, 3, 3)]))).toBe('Largest pile: more clicks at the same position, +400, or 100% of the change.');
    expect(verdict(split([row('a', 500, 510, 9000, 9000, 3, 3)]))).toMatch(/can be chance/);
  });
  it('put the sum and the limits in the summary', () => {
    const s = split([row('a', 1000, 600, 9000, 9000, 3, 3)], { c0: 1200, c1: 700 });
    const text = summary(pack(), s, s, ['A note.'], [{ update: { id: 'x', name: 'Test update', from: '2026-12-01' }, before: 0, after: 9 }]);
    expect(addsUp(s)).toBe(true);
    expect(text).toContain('   -500  Sum. Matches the total.');
    expect(text).toContain('   -100  Clicks Google does not list');
    expect(text).toContain('Test update, 1 Dec 2026 to now');
    expect(text).toContain('A note.');
    expect(text).toContain('What this cannot tell you');
    expect(summary(pack(), s, null, [], [])).not.toContain('Sum');
  });
});
