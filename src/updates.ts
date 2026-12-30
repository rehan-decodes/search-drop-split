import bundled from './data/updates.json' with { type: 'json' };
import type { Period } from './periods.ts';

export interface Update { id: string; name: string; from: string; /** Missing while it runs. */ to?: string }
export interface Overlap { update: Update; before: number; after: number }
export const FEED = 'https://status.search.google.com/incidents.json';
export const BUNDLED: { checked: string; updates: Update[] } = bundled;

interface Incident { id?: unknown; begin?: unknown; end?: unknown; external_desc?: unknown; affected_products?: Array<{ title?: unknown }> }
// Search Console counts days in Pacific time and the feed gives UTC.
const pacific = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' });
const day = (v: unknown) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? pacific.format(new Date(v)) : undefined);

export function fromFeed(json: unknown): Update[] {
  if (!Array.isArray(json)) throw new TypeError('not a list');
  return (json as Incident[]).flatMap((i) => {
    const from = day(i?.begin);
    const ranking = Array.isArray(i?.affected_products) && i.affected_products.some((p) => p?.title === 'Ranking');
    if (!ranking || !from || typeof i.id !== 'string' || typeof i.external_desc !== 'string') return [];
    const to = day(i.end);
    return [{ id: i.id, name: i.external_desc.slice(0, 120), from, ...(to ? { to } : {}) }];
  });
}
/** Newer facts win, for example the end date of an update that was still running. */
export function join(old: Update[], fresh: Update[]): Update[] {
  return [...new Map([...old, ...fresh].map((u) => [u.id, u])).values()].sort((a, b) => b.from.localeCompare(a.from));
}
/** Google's live list, or the one that came with the page. Never fails. */
export async function getUpdates(get: typeof fetch = fetch, wait = 6000): Promise<{ updates: Update[]; live: boolean }> {
  try {
    const answer = await get(FEED, { signal: AbortSignal.timeout(wait), credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!answer.ok) throw new Error(String(answer.status));
    return { updates: join(BUNDLED.updates, fromFeed(await answer.json())), live: true };
  } catch {
    return { updates: BUNDLED.updates, live: false };
  }
}

const shared = (p: Period, from: string, to: string) => (p.from && p.to ? Math.max(0, Math.round((Math.min(Date.parse(p.to), Date.parse(to)) - Math.max(Date.parse(p.from), Date.parse(from))) / 86_400_000) + 1) : 0);
/** Updates that ran during one of the periods. That is all this says. */
export function overlaps(periods: [Period, Period], updates: Update[]): Overlap[] {
  return updates
    .map((update) => ({ update, before: shared(periods[0], update.from, update.to ?? '9999-12-31'), after: shared(periods[1], update.from, update.to ?? '9999-12-31') }))
    .filter((o) => o.before || o.after);
}
