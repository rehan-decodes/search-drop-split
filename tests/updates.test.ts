import { describe, expect, it } from 'vitest';
import type { Period } from '../src/periods.ts';
import { BUNDLED, FEED, fromFeed, getUpdates, join, overlaps } from '../src/updates.ts';

const incident = (id: string, begin: string, end?: string, title = 'Ranking') => ({ id, begin, ...(end ? { end } : {}), external_desc: `${id} update`, affected_products: [{ title }] });
const p = (from: string, to: string): Period => ({ label: '', from, to, sure: 'stated' });

describe('update dates', () => {
  it('keeps ranking updates and uses Pacific days', () => {
    expect(fromFeed([incident('a', '2026-02-25T03:55:00+00:00', '2026-02-27T10:00:00+00:00'), incident('b', '2026-01-01T00:00:00+00:00', undefined, 'Serving'), null, { id: 1 }]))
      .toEqual([{ id: 'a', name: 'a update', from: '2026-02-24', to: '2026-02-27' }]);
    expect(() => fromFeed({})).toThrow();
  });
  it('works without the network, from the bundled list', async () => {
    const off = async () => { throw new TypeError('offline'); };
    expect(await getUpdates(off as never)).toEqual({ updates: BUNDLED.updates, live: false });
    expect((await getUpdates((async () => new Response('<html>')) as never)).live).toBe(false);
    expect((await getUpdates((async () => new Response('no', { status: 503 })) as never)).live).toBe(false);
  });
  it('adds what is new in the live feed, and end dates', async () => {
    const asked: string[] = [];
    const get = async (url: string) => { asked.push(url); return new Response(JSON.stringify([incident('new', '2027-02-01T18:00:00+00:00')])); };
    const { updates, live } = await getUpdates(get as never);
    expect([live, updates[0]!.id, updates.length, asked]).toEqual([true, 'new', BUNDLED.updates.length + 1, [FEED]]);
    expect(join([{ id: 'a', name: 'a', from: '2026-01-01' }], [{ id: 'a', name: 'a', from: '2026-01-01', to: '2026-01-09' }])).toEqual([{ id: 'a', name: 'a', from: '2026-01-01', to: '2026-01-09' }]);
  });
  it('finds overlaps in either period, and counts the days', () => {
    const periods: [Period, Period] = [p('2026-11-01', '2026-11-28'), p('2026-11-29', '2026-12-26')];
    const u = (id: string, from: string, to?: string) => ({ id, name: id, from, to });
    expect(overlaps(periods, [u('both', '2026-11-24', '2026-12-18'), u('running', '2026-12-26'), u('early', '2026-10-01', '2026-10-31'), u('late', '2026-12-27')]).map((o) => [o.update.id, o.before, o.after])).toEqual([['both', 5, 20], ['running', 0, 1]]);
    expect(overlaps([{ label: '', sure: 'unknown' }, periods[1]], [u('x', '2026-11-01', '2026-11-02')])).toEqual([]);
  });
  it('ships a list in date order with nothing missing', () => {
    const { updates, checked } = BUNDLED;
    expect(updates.length).toBeGreaterThan(20);
    expect(updates.map((x) => x.from)).toEqual(updates.map((x) => x.from).toSorted().reverse());
    expect(updates.filter((x) => !x.to && x.from < '2026-12-01')).toEqual([]);
    expect(checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
