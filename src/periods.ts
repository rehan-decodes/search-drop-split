// Which dates do the two periods cover? A compare export has no date column, so the
// headers have to say it: "8/12/26 - 9/8/26 Clicks" does, "Last 28 days Clicks" only half does.

export interface Period {
  label: string;
  /** First and last day, as 2026-11-30. */
  from?: string;
  to?: string;
  /** "stated": the file says it. "worked out": from the export date. "unknown": the visitor has to say. */
  sure: 'stated' | 'worked out' | 'unknown';
}

const MS = 86_400_000;
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * MS).toISOString().slice(0, 10);
export const daysIn = (p: { from?: string; to?: string }) => (p.from && p.to ? Math.round((Date.parse(p.to) - Date.parse(p.from)) / MS) + 1 : 0);
export function addMonths(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}
function iso(y: number, m: number, d: number): string | null {
  const day = `${String(y < 100 ? 2000 + y : y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const t = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === day ? day : null;
}

/** The part of the header that is the same for clicks, impressions, CTR and position. */
export function labelOf(heads: string[]): string {
  const trim = (s: string) => s.replace(/^[\s:\-,]+|[\s:\-,]+$/g, '');
  let a = 0;
  while (heads[0]![a] !== undefined && heads.every((h) => h[a] === heads[0]![a])) a++;
  let b = 0;
  while (heads[0]!.at(-1 - b) !== undefined && b < heads[0]!.length && heads.every((h) => h.at(-1 - b) === heads[0]!.at(-1 - b))) b++;
  return trim(a >= b ? heads[0]!.slice(0, a) : heads[0]!.slice(heads[0]!.length - b));
}

const DATE = /(\d{1,4})[./-]\s?(\d{1,2})[./-]\s?(\d{1,4})/g;
type Order = 'ymd' | 'dmy' | 'mdy';
function datesIn(label: string, order: Order): [string, string] | null {
  const found = [...label.matchAll(DATE)].map((m) => {
    const [a, b, c] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (m[1]!.length === 4) return iso(a, b, c);
    return order === 'dmy' ? iso(c, b, a) : order === 'mdy' ? iso(c, a, b) : null;
  });
  const [from, to = from] = found;
  return found.length && found.length <= 2 && from && to && from <= to ? [from, to] : null;
}

/** Day and month can be either way round. Two periods together usually leave one reading. */
function stated(labels: [string, string]): { spans: [[string, string], [string, string]]; clear: boolean } | null {
  const readings = (['ymd', 'mdy', 'dmy'] as const)
    .map((o) => labels.map((l) => datesIn(l, o)))
    .filter((s): s is [[string, string], [string, string]] => !!s[0] && !!s[1]);
  const length = (s: [string, string]) => daysIn({ from: s[0], to: s[1] });
  const uneven = (s: [[string, string], [string, string]]) => Math.abs(length(s[0]) - length(s[1])) + (s[0][0] <= s[1][1] && s[1][0] <= s[0][1] ? 1000 : 0);
  const best = readings.sort((a, b) => uneven(a) - uneven(b));
  if (!best[0]) return null;
  const rival = best.find((r) => JSON.stringify(r) !== JSON.stringify(best[0]));
  return { spans: best[0], clear: !rival || uneven(rival) > uneven(best[0]) + 3 };
}

/** Search Console leaves out the newest days. In the exports checked, "last 7 days" ended two days before the export. */
const LAG = 2;

function exportDay(name: string, modified?: number): string | null {
  const inName = name.match(/\d{4}-\d{2}-\d{2}/g)?.at(-1);
  if (inName && !Number.isNaN(Date.parse(inName))) return inName;
  return modified ? new Date(modified).toISOString().slice(0, 10) : null;
}

/** Reads both periods from the nine headers. "flip" means the first column of each pair is the older one. */
export function readPeriods(head: string[], fileName: string, modified?: number): { periods: [Period, Period]; flip: boolean } {
  const first = labelOf([1, 3, 5, 7].map((i) => head[i]!));
  const second = labelOf([2, 4, 6, 8].map((i) => head[i]!));
  const dates = stated([first, second]);
  if (dates) {
    const sure = dates.clear ? 'stated' : 'worked out';
    const [a, b] = [first, second].map((label, i) => ({ label, from: dates.spans[i]![0], to: dates.spans[i]![1], sure })) as [Period, Period];
    // With dates of your own, Search Console keeps the order you picked them in.
    return a.from! < b.from! ? { periods: [a, b], flip: true } : { periods: [b, a], flip: false };
  }
  const flip = /\b(previous|prior)\b/i.test(first) && !/\b(previous|prior)\b/i.test(second);
  const [now, before] = flip ? [second, first] : [first, second];
  const after: Period = { label: now, sure: 'unknown' };
  const old: Period = { label: before, sure: 'unknown' };
  const n = Number(/\d+/.exec(now)?.[0]);
  const day = exportDay(fileName, modified);
  const unit = [7, 28].includes(n) ? 'days' : [3, 6, 12, 16].includes(n) ? 'months' : null;
  if (day && unit) {
    after.to = addDays(day, -LAG);
    after.from = unit === 'days' ? addDays(after.to, 1 - n) : addDays(addMonths(after.to, -n), 1);
    if (/year/i.test(before)) {
      old.from = addMonths(after.from, -12);
      old.to = addMonths(after.to, -12);
    } else {
      old.to = addDays(after.from, -1);
      old.from = unit === 'days' ? addDays(old.to, 1 - n) : addDays(addMonths(old.to, -n), 1);
    }
    after.sure = old.sure = 'worked out';
  }
  return { periods: [old, after], flip };
}
