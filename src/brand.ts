import type { Row } from './read.ts';
import { type Pile, PILES, type SplitRow, addUp } from './split.ts';

const plain = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const closed = (s: string) => s.replace(/ /g, '');

/** "Café Nord, nordcafe" becomes a test for one query. */
export function brandTest(typed: string): ((query: string) => boolean) | null {
  const words = typed.split(/[,;\n]+/).map(plain).filter(Boolean);
  if (!words.length) return null;
  return (query) => {
    const q = plain(query);
    // Short names must stand alone, or "art" would match "start". Longer ones may be glued or split.
    return words.some((w) => ` ${q} `.includes(` ${w} `) || (closed(w).length >= 5 && closed(q).includes(closed(w))));
  };
}

export interface Group { name: string; before: number; after: number; change: number; main: Pile | null }
function group(name: string, rows: SplitRow[]): Group {
  const before = rows.reduce((s, r) => s + r.row.c0, 0);
  const after = rows.reduce((s, r) => s + r.row.c1, 0);
  const parts = addUp(rows);
  const way = Math.sign(after - before);
  const main = PILES.filter((p) => Math.round(parts[p] * way) > 0).sort((a, b) => way * (parts[b] - parts[a]))[0] ?? null;
  return { name, before, after, change: after - before, main };
}

export const HOME = 'Home page';
export const TOP = 'Pages without a folder';
/** Pages by their first folder, largest change first. */
export function folders(rows: SplitRow[]): Group[] {
  const seen = rows.map((r) => {
    let url: URL | null = null;
    try { url = new URL(r.row.k); } catch { /* kept as it is */ }
    const parts = url?.pathname.split('/').filter(Boolean) ?? [];
    return { r, host: url?.host ?? '', first: parts[0], deep: parts.length > 1 };
  });
  const hosts = new Set(seen.map((s) => s.host)).size;
  const real = new Set(seen.filter((s) => s.deep).map((s) => `${s.host}/${s.first}`));
  const groups = new Map<string, SplitRow[]>();
  for (const { r, host, first, deep } of seen) {
    const name = !first ? HOME : deep || real.has(`${host}/${first}`) ? `/${first}/` : TOP;
    const key = hosts > 1 && host ? (name.startsWith('/') ? host + name : `${host}: ${name.toLowerCase()}`) : name;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups].map(([name, list]) => group(name, list)).sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || b.before - a.before);
}
export type { Row };
