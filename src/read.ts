// Turns a Search Console export into rows. Files are recognised by what is in them,
// because their names and headers change with the language and the dates.
import { unzipSync } from 'fflate';
import Papa from 'papaparse';
import { type Period, readPeriods } from './periods.ts';

/** One query or page. 0 is the period before, 1 the period after. */
export interface Row { k: string; c0: number; c1: number; i0: number; i1: number; p0: number; p1: number }
export interface Totals { c0: number; c1: number; i0: number; i1: number; from: 'devices' | 'countries' | 'chart' }
export interface Export {
  mode: 'compare' | 'two';
  /** Before, then after. */
  periods: [Period, Period];
  queries: Row[];
  pages: Row[];
  /** The whole site, with the clicks Google leaves out of the query list. */
  totals: Totals | null;
  /** Clicks per day. A compare export does not have this. */
  daily: Array<{ day: string; clicks: number }>;
  /** Filters that were on when the file was exported, other than the date. */
  filters: string[];
  /** In two separate exports, a list that Google cut at 1,000 rows. */
  cut: boolean;
}
export interface InputFile { name: string; bytes: Uint8Array; modified?: number }

/** A problem the visitor can fix. The message is shown as it is. */
export class ReadError extends Error {}

export const MAX_ZIP = 20 * 1024 * 1024;
const MAX_UNPACKED = 80 * 1024 * 1024;
export const ROW_LIMIT = 1000;
const AGAIN = 'In Search Console open Performance, choose the date filter, then Compare, then Export and Download CSV.';

// ----------------------------------------------------------------- numbers

/** A count: 1234, 1,234, 1.234 and "1 234" are all the same number. */
export function count(text: string | undefined): number {
  const s = (text ?? '').replace(/[\s\u00a0\u202f'\u2019]/g, '');
  const whole = /^\d{1,3}([.,]\d{3})+$/.test(s) ? s.replace(/[.,]/g, '') : s.replace(/[.,]0+$/, '');
  return /^\d+$/.test(whole) ? Number(whole) : 0;
}
/** A click rate or position: 3.44%, 3,44 % and 3.44 are read the same way. */
export function decimal(text: string | undefined): number {
  let s = (text ?? '').replace(/[%\s\u00a0\u202f]/g, '');
  const mark = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'));
  if (mark >= 0) s = `${s.slice(0, mark).replace(/[.,]/g, '')}.${s.slice(mark + 1)}`;
  const n = Number(s);
  return s && Number.isFinite(n) && n > 0 ? n : 0;
}
/** "~", "-" and an empty cell are fine: Google writes them for "almost nothing". */
const isNumber = (s: string | undefined) => /^[~\-\u2013\u2014]?$|^<?\s*[\d.,\s\u00a0\u202f'\u2019]+\s*%?$/.test((s ?? '').trim());

// ------------------------------------------------------------------ tables

type Kind = 'queries' | 'pages' | 'devices' | 'countries' | 'days' | 'other';
interface Table { name: string; head: string[]; rows: string[][]; kind: Kind; modified?: number }

const decode = (b: Uint8Array) => new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8').decode(b);

function parseCsv(file: InputFile): string[][] {
  return Papa.parse<string[]>(decode(file.bytes), { skipEmptyLines: 'greedy', delimitersToGuess: [',', ';', '\t'] }).data;
}
const DAY = /^\d{4}-\d{2}-\d{2}(T[\d:]+)?$/;
const URL_KEY = /^(https?|android-app|ios-app):\/\//i;
const share = (rows: string[][], test: (k: string) => boolean) => rows.filter((r) => test(r[0] ?? '')).length / (rows.length || 1);
const plainName = (name: string) => name.normalize('NFC').replace(/^.*[\\/]/, '').replace(/\.csv$/i, '').replace(/\s*\(\d+\)$/, '').toLowerCase();

// Names seen in real English, German and Spanish exports. Other languages are told apart by content.
const NAMES: Record<string, Kind> = {
  queries: 'queries', suchanfragen: 'queries', consultas: 'queries',
  devices: 'devices', 'geräte': 'devices', dispositivos: 'devices',
  countries: 'countries', 'länder': 'countries', 'países': 'countries',
  'search appearance': 'other', 'darstellung in der suche': 'other', 'aparición en búsquedas': 'other',
};
const LANGUAGES = ['en', 'de', 'es', 'fr', 'it', 'pt', 'nl', 'pl', 'sv', 'da', 'nb', 'fi', 'cs', 'hu', 'ro', 'tr', 'el', 'ru', 'uk', 'ar', 'he', 'hi', 'th', 'vi', 'id', 'ja', 'ko', 'zh-CN', 'zh-TW'];
let countries: Set<string> | null = null;
function isCountry(name: string): boolean {
  if (!countries) {
    countries = new Set();
    for (const lang of LANGUAGES) {
      const names = new Intl.DisplayNames([lang], { type: 'region', fallback: 'none' });
      for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) {
        const n = names.of(String.fromCharCode(a, b));
        if (n) countries.add(n);
      }
    }
  }
  return countries.has(name);
}

function kindOf(name: string, rows: string[][]): Kind | null {
  if (share(rows, (k) => URL_KEY.test(k)) > 0.5) return 'pages';
  if (share(rows, (k) => DAY.test(k)) > 0.9) return 'days';
  const known = NAMES[plainName(name)];
  if (known) return known;
  return share(rows, isCountry) > 0.5 ? 'countries' : null;
}

/** Null when this is not a report table, for example the list of filters. */
function readTable(file: InputFile, strict: boolean): Table | null {
  const [head, ...rows] = parseCsv(file);
  if (!head || head.length < 3) {
    if (strict) throw new ReadError(`I could not find a table in ${file.name}. ${AGAIN}`);
    return null;
  }
  const n = head.length;
  if (n !== 5 && n !== 9) {
    if (!strict) return null;
    throw new ReadError(`This file has ${n} columns. I can read 5 or 9. ${n === 4 || n === 7 ? 'It may come from the AI answers report, which has no queries. ' : ''}${AGAIN}`);
  }
  const good = rows.filter((r) => r.length === n);
  const rate = n === 9 ? [5, 6] : [3];
  const wrong = good.length < rows.length || good.some((r) => r.some((v, i) => i > 0 && (!isNumber(v) || (v.includes('%') && !rate.includes(i)))));
  if (wrong) throw new ReadError(`The columns in ${file.name} are not in the order Search Console uses: clicks, impressions, CTR, position. If you changed the file, export it again and leave it as it is.`);
  return { name: file.name, head: head.map((h) => h.trim()), rows: good, kind: kindOf(file.name, good) ?? 'other', modified: file.modified };
}

/** Finds the query and device tables among the ones that have no known name. */
function sortKinds(tables: Table[]): void {
  const open = tables.filter((t) => t.kind === 'other' && NAMES[plainName(t.name)] !== 'other');
  const has = (k: Kind) => tables.some((t) => t.kind === k);
  if (!has('queries') && open.length) {
    // Search Console writes queries in lower case. Devices and search features start with a capital in most languages.
    const lower = (t: Table) => share(t.rows, (k) => k === k.toLowerCase());
    open.sort((a, b) => Number(lower(b) > 0.5) - Number(lower(a) > 0.5) || b.rows.length - a.rows.length);
    open.shift()!.kind = 'queries';
  }
  if (!has('devices')) {
    const seen = (t: Table) => t.rows.reduce((s, r) => s + count(r[t.head.length === 9 ? 3 : 2]) + (t.head.length === 9 ? count(r[4]) : 0), 0);
    const device = open.filter((t) => t.kind === 'other' && t.rows.length && t.rows.length <= 3).sort((a, b) => seen(b) - seen(a))[0];
    if (device) device.kind = 'devices';
  }
}

// ----------------------------------------------------------------- bundles

interface Bundle { name: string; modified?: number; tables: Table[]; filters: string[][] }

function readFilters(rows: string[][]): string[][] {
  return rows.slice(1).filter((r) => r.length >= 2).map((r) => [r[0]!.trim(), r.slice(1).join(',').trim()]);
}

function unzip(file: InputFile): Bundle {
  if (file.bytes.length > MAX_ZIP) throw new ReadError(`${file.name} is larger than 20 MB. A Search Console export is much smaller, so this is probably another file.`);
  let size = 0;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(file.bytes, {
      filter: (f) => {
        const wanted = /\.csv$/i.test(f.name) && !/(^|\/)(__MACOSX|\._)/.test(f.name);
        if (wanted && (size += f.originalSize) > MAX_UNPACKED) throw new RangeError('too large');
        return wanted;
      },
    });
  } catch (e) {
    throw new ReadError(e instanceof RangeError ? `${file.name} unpacks to more than a Search Console export ever holds, so I stopped.` : `${file.name} could not be opened as a zip. Export it again and drop it here unchanged.`);
  }
  const bundle: Bundle = { name: file.name, modified: file.modified, tables: [], filters: [] };
  const odd: ReadError[] = [];
  for (const [name, bytes] of Object.entries(files)) {
    const inner = { name, bytes, modified: file.modified };
    try {
      const table = readTable(inner, false);
      if (table) bundle.tables.push(table);
      else {
        const rows = parseCsv(inner);
        if (rows[0]?.length === 2) bundle.filters = readFilters(rows);
        else if (rows[0]?.length) odd.push(new ReadError(`${name} has ${rows[0].length} columns. I can read 5 or 9. ${AGAIN}`));
      }
    } catch (e) {
      odd.push(e as ReadError);
    }
  }
  sortKinds(bundle.tables);
  if (!bundle.tables.some((t) => (t.kind === 'queries' || t.kind === 'pages') && t.rows.length)) {
    throw odd[0] ?? new ReadError(Object.keys(files).length ? `There are no queries or pages in ${file.name}. ${AGAIN}` : `There are no CSV files in ${file.name}. Choose Download CSV, not Excel or Google Sheets.`);
  }
  return bundle;
}

function looseFiles(files: InputFile[]): Bundle[] {
  const tables: Table[] = [];
  let filters: string[][] = [];
  for (const file of files) {
    const rows = parseCsv(file);
    if (rows[0]?.length === 2 && files.length > 1) filters = readFilters(rows);
    else tables.push(readTable(file, true)!);
  }
  const filled = tables.filter((t) => t.rows.length);
  if (!filled.length) throw new ReadError(`There are no rows in ${files[0]!.name}, so there is nothing to split.`);
  if (filled.every((t) => t.head.length === 9)) {
    sortKinds(filled);
    return [{ name: files[0]!.name, modified: files[0]!.modified, tables: filled, filters }];
  }
  // Two separate exports of 5 columns: the first and second file of each kind belong together.
  const bundles: Bundle[] = [];
  for (const kind of new Set(filled.map((t) => t.kind))) {
    filled.filter((t) => t.kind === kind).forEach((t, i) => {
      (bundles[i] ??= { name: t.name, modified: t.modified, tables: [], filters: [] }).tables.push(t);
    });
  }
  bundles.forEach((b) => sortKinds(b.tables));
  return bundles;
}

// -------------------------------------------------------------------- rows

/** The same query twice becomes one row. Positions are averaged by impressions. */
function merge(rows: Row[]): Row[] {
  const seen = new Map<string, Row>();
  for (const r of rows) {
    const old = seen.get(r.k);
    if (!old) { seen.set(r.k, { ...r }); continue; }
    old.p0 = r.i0 + old.i0 ? (old.p0 * old.i0 + r.p0 * r.i0) / (old.i0 + r.i0) : 0;
    old.p1 = r.i1 + old.i1 ? (old.p1 * old.i1 + r.p1 * r.i1) / (old.i1 + r.i1) : 0;
    old.c0 += r.c0; old.c1 += r.c1; old.i0 += r.i0; old.i1 += r.i1;
  }
  return [...seen.values()];
}
const swapRow = (r: Row): Row => ({ k: r.k, c0: r.c1, c1: r.c0, i0: r.i1, i1: r.i0, p0: r.p1, p1: r.p0 });

/** Nine columns, with the first of each pair as "after". */
export const nine = (rows: string[][]): Row[] => merge(rows.map((r) => ({
  k: r[0]!, c1: count(r[1]), c0: count(r[2]), i1: count(r[3]), i0: count(r[4]), p1: decimal(r[7]), p0: decimal(r[8]),
})));
const five = (rows: string[][], after: boolean): Row[] => rows.map((r) => {
  const [c, i, p] = [count(r[1]), count(r[2]), decimal(r[4])];
  return after ? { k: r[0]!, c0: 0, c1: c, i0: 0, i1: i, p0: 0, p1: p } : { k: r[0]!, c0: c, c1: 0, i0: i, i1: 0, p0: p, p1: 0 };
});
function sum(rows: Row[], from: Totals['from']): Totals {
  const t: Totals = { c0: 0, c1: 0, i0: 0, i1: 0, from };
  for (const r of rows) { t.c0 += r.c0; t.c1 += r.c1; t.i0 += r.i0; t.i1 += r.i1; }
  return t;
}
export const swapTotals = (t: Totals): Totals => ({ c0: t.c1, c1: t.c0, i0: t.i1, i1: t.i0, from: t.from });

/** The first line is the search type and the second the dates. Only a real filter comes after that. */
const activeFilters = (b: Bundle) => b.filters.slice(2).map(([name, value]) => `${name}: ${value}`);
const searchType = (b: Bundle) => b.filters[0]?.[1];

// -------------------------------------------------------------------- open

export function readExport(files: InputFile[]): Export {
  const isZip = (f: InputFile) => f.bytes[0] === 0x50 && f.bytes[1] === 0x4b;
  const sheet = files.find((f) => /\.(xlsx?|ods|numbers)$/i.test(f.name));
  if (sheet) throw new ReadError(`${sheet.name} is a spreadsheet. Export again and choose Download CSV.`);
  const zips = files.filter(isZip).map(unzip);
  const loose = files.filter((f) => !isZip(f));
  const bundles = [...zips, ...(loose.length ? looseFiles(loose) : [])];
  const width = (b: Bundle) => b.tables.find((t) => t.kind === 'queries' || t.kind === 'pages')?.head.length ?? b.tables[0]!.head.length;

  const compare = bundles.filter((b) => width(b) === 9);
  if (compare.length) {
    if (bundles.length > 1) throw new ReadError('A compare export already holds both periods. Drop that one alone.');
    return fromCompare(compare[0]!);
  }
  if (bundles.length === 1) throw new ReadError(`This export holds one period. To see a change I need two. The best way: ${AGAIN} You can also drop two exports together, one for each period.`);
  if (bundles.length > 2) throw new ReadError('Drop two exports at most, one for each period.');
  return fromTwo(bundles as [Bundle, Bundle]);
}

function fromCompare(b: Bundle): Export {
  const find = (k: Kind) => b.tables.find((t) => t.kind === k && t.head.length === 9);
  const main = find('queries') ?? find('pages');
  if (!main) throw new ReadError(`There are no queries or pages in ${b.name}. ${AGAIN}`);
  const { periods, flip } = readPeriods(main.head, b.name, b.modified);
  const rows = (t: Table | undefined) => (t ? nine(t.rows).map((r) => (flip ? swapRow(r) : r)) : []);
  const devices = find('devices');
  const lands = find('countries');
  return {
    mode: 'compare', periods, queries: rows(find('queries')), pages: rows(find('pages')),
    totals: devices ? sum(rows(devices), 'devices') : lands ? sum(rows(lands), 'countries') : null,
    daily: [], filters: note(b), cut: false,
  };
}
const note = (b: Bundle) => {
  const type = searchType(b);
  return [...(type && !/^web/i.test(type) ? [`Search type: ${type}`] : []), ...activeFilters(b)];
};

function fromTwo(given: [Bundle, Bundle]): Export {
  const dated = given.map((b) => {
    const days = b.tables.find((t) => t.kind === 'days')?.rows.map((r) => r[0]!.slice(0, 10)).sort() ?? [];
    return { b, days };
  }) as [{ b: Bundle; days: string[] }, { b: Bundle; days: string[] }];
  const start = (d: { b: Bundle; days: string[] }) => d.days[0] ?? '';
  const later = start(dated[0]) && start(dated[1]) ? start(dated[0]) > start(dated[1]) : (given[0].modified ?? 0) > (given[1].modified ?? 0);
  const [x, y] = later ? [dated[1], dated[0]] : dated;
  const find = (b: Bundle, k: Kind) => b.tables.find((t) => t.kind === k);
  const join = (k: Kind) => merge([...five(find(x.b, k)?.rows ?? [], false), ...five(find(y.b, k)?.rows ?? [], true)]);
  const both = (k: Kind) => find(x.b, k) && find(y.b, k);
  const period = (d: { b: Bundle; days: string[] }): Period => ({ label: d.b.filters[1]?.[1] ?? plainName(d.b.name), from: d.days[0], to: d.days.at(-1), sure: d.days.length ? 'stated' : 'unknown' });
  if (!both('queries') && !both('pages')) throw new ReadError('These two files do not hold the same kind of rows. Drop the same report twice, once for each period.');
  const from = (['devices', 'countries', 'chart'] as const).find((k) => both(k === 'chart' ? 'days' : k));
  const queries = both('queries') ? join('queries') : [];
  const rowsOf = (d: { b: Bundle }, k: Kind) => find(d.b, k)?.rows.length ?? 0;
  return {
    mode: 'two', periods: [period(x), period(y)], queries, pages: both('pages') ? join('pages') : [],
    totals: from ? sum(join(from === 'chart' ? 'days' : from), from) : null,
    daily: [x, y].flatMap((d) => (find(d.b, 'days')?.rows ?? []).map((r) => ({ day: r[0]!, clicks: count(r[1]) }))).filter((d) => d.day.length === 10).sort((a, b) => a.day.localeCompare(b.day)),
    filters: [...new Set([...note(x.b), ...note(y.b)])],
    cut: [x, y].some((d) => rowsOf(d, 'queries') >= ROW_LIMIT || rowsOf(d, 'pages') >= ROW_LIMIT),
  };
}

export function swap(e: Export): Export {
  return { ...e, periods: [e.periods[1], e.periods[0]], queries: e.queries.map(swapRow), pages: e.pages.map(swapRow), totals: e.totals && swapTotals(e.totals) };
}
