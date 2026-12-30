import './style.css';
import { type Group, brandTest, folders } from './brand.ts';
import { FEWEST, LEAK, addsUp, badDates, coverage, errorsChecked, tooFew, warnings } from './checks.ts';
import { addDays } from './periods.ts';
import { type Export, type InputFile, MAX_ZIP, ReadError, readExport, swap } from './read.ts';
import { PILES, type Pile, type Split, type SplitRow, addUp, split, toWhole, topOf } from './split.ts';
import { flag, headline, largest, summary, verdict } from './summary.ts';
import { BUNDLED, type Overlap, type Update, getUpdates, overlaps } from './updates.ts';
import { LIMIT, MEANS, date, percent, pileName, signed, whole } from './words.ts';

type Attrs = Record<string, string | number | boolean | ((e: never) => void)>;
/** Text is always added as text, never as HTML: a search query can hold anything. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: Array<Node | string>): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, v] of Object.entries(attrs)) {
    if (typeof v === 'function') node.addEventListener(name, v as EventListener);
    else if (typeof v === 'boolean') node.toggleAttribute(name, v);
    // Set this way because the page's security policy blocks style attributes.
    else if (name === 'style') node.style.cssText = String(v);
    else node.setAttribute(name, String(v));
  }
  node.append(...kids);
  return node;
}
const link = (href: string, text: string) => el('a', { href, target: '_blank', rel: 'noopener' }, text);
const button = (text: string, look: string, click: () => void, more: Attrs = {}) => el('button', { type: 'button', class: look, click, ...more }, text);
const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// ------------------------------------------------------------------- state

let data: Export | null = null;
let isSample = false;
let by: 'queries' | 'pages' = 'queries';
let pile: Pile = 'ctr';
let who: 'all' | 'brand' | 'other' = 'all';
let brandWords = '';
let updates: { updates: Update[]; live: boolean } | null = null;

const result = byId('result');
const problem = byId('problem');

// -------------------------------------------------------------------- load

function start(files: InputFile[], sample = false): void {
  problem.textContent = '';
  try {
    data = readExport(files);
  } catch (e) {
    // The last good result stays on the page.
    problem.textContent = e instanceof ReadError ? e.message : 'Something in this file stopped me. Export it again and leave it as it is.';
    if (!(e instanceof ReadError)) console.error(e);
    return;
  }
  isSample = sample;
  by = data.queries.length ? 'queries' : 'pages';
  brandWords = sample ? 'fern and spade' : '';
  who = 'all';
  pile = largest(current(data)) ?? 'ctr';
  result.hidden = false;
  draw();
  result.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  result.focus({ preventScroll: true });
  if (!updates) void getUpdates().then((u) => { updates = u; drawDates(); drawSummary(); });
}
async function open(list: FileList | null | undefined): Promise<void> {
  if (!list?.length) return;
  const files = [...list];
  const large = files.find((f) => f.size > MAX_ZIP);
  if (large) { problem.textContent = `${large.name} is larger than 20 MB. A Search Console export is much smaller, so this is probably another file.`; return; }
  try {
    start(await Promise.all(files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()), modified: f.lastModified }))));
  } catch {
    problem.textContent = 'The browser could not read this file. If you dropped a folder, drop the zip instead.';
  }
}
const input = byId<HTMLInputElement>('file');
input.addEventListener('change', () => { void open(input.files).then(() => { input.value = ''; }); });
const zone = document.querySelector<HTMLElement>('.drop')!;
for (const type of ['dragover', 'dragleave', 'drop'] as const) {
  addEventListener(type, (e) => {
    if (!e.dataTransfer?.types.includes('Files')) return;
    e.preventDefault();
    zone.classList.toggle('over', type === 'dragover');
    if (type === 'drop') void open(e.dataTransfer.files);
  });
}
byId('sample').addEventListener('click', async () => {
  const names = ['queries', 'pages', 'devices'];
  const texts = await Promise.all([import('./data/sample-queries.csv?raw'), import('./data/sample-pages.csv?raw'), import('./data/sample-devices.csv?raw')]);
  start(texts.map((t, i) => ({ name: `${names[i]}.csv`, bytes: new TextEncoder().encode(t.default) })), true);
});

// ------------------------------------------------------------------ result

const current = (e: Export): Split => (by === 'pages' ? split(e.pages) : split(e.queries, e.totals));
const known = (e: Export) => e.periods.every((p) => p.from && p.to);
/** Why there is no split, or an empty list when there is one. */
function stopped(e: Export, s: Split): string[] {
  if (!known(e)) return ['Fill in the dates above first. Google reported wrong impressions for almost a year, so I have to know whether your periods touch it.'];
  const bad = badDates(e.periods);
  if (bad.length) return [...bad.map((b) => b.text), 'At least one of your periods touches those days, so a split would put clicks in the wrong piles. Here are the clicks only.'];
  if (tooFew(s)) return [`Too few clicks to split honestly. With under ${FEWEST} clicks in a period, a handful of visitors can change every pile. Try a longer period.`];
  return [];
}

const periodBox = el('div');
const bar = el('section', { class: 'card', 'aria-labelledby': 'h-bar' });
const details = el('section', { class: 'card', 'aria-labelledby': 'h-rows' });
const groups = el('section', { class: 'card', 'aria-labelledby': 'h-brand' });
const datesBox = el('section', { class: 'card', 'aria-labelledby': 'h-dates' });
const summaryBox = el('section', { class: 'card', 'aria-labelledby': 'h-sum' });
result.append(periodBox, bar, details, groups, datesBox, summaryBox);

function draw(): void {
  drawPeriods();
  drawResult();
}
/** Everything that depends on the dates, but not the date boxes, so typing in them is not interrupted. */
function drawResult(): void {
  drawBar();
  drawDetails();
  drawGroups();
  drawDates();
  drawSummary();
}

function drawPeriods(): void {
  const e = data!;
  const box = (i: 0 | 1, name: string) => {
    const p = e.periods[i];
    const wrong = el('p', { class: 'problem', role: 'status' });
    const field = (end: 'from' | 'to', label: string) => {
      const pick = el('input', { type: 'date', id: `d-${i}-${end}`, value: p[end] ?? '', min: '2004-01-01', max: addDays(new Date().toISOString().slice(0, 10), 1) });
      // Safari only sends "change" when the box is left. A year that is half typed, such as 0202, is not a date yet.
      pick.addEventListener('input', () => {
        p[end] = pick.value >= '2004' ? pick.value : undefined;
        const odd = !!p.from && !!p.to && p.from > p.to;
        wrong.textContent = odd ? 'The first day is after the last day.' : '';
        if (odd) return;
        p.sure = 'stated';
        note.hidden = e.periods.every((x) => x.sure === 'stated');
        drawResult();
      });
      return el('span', {}, el('label', { for: `d-${i}-${end}` }, label), pick);
    };
    return el('fieldset', {}, el('legend', {}, name), el('p', { class: 'hint' }, /\d[./-]\d/.test(p.label) ? '' : p.label), el('div', { class: 'days' }, field('from', 'First day'), field('to', 'Last day')), wrong);
  };
  const note = el('p', { class: 'warn' }, e.periods.some((p) => p.sure === 'unknown')
    ? 'This file does not say which days it covers. Fill them in.'
    : 'The file does not state these dates in full, so I worked them out. They can be a day or two off. Compare them with Search Console.');
  note.hidden = e.periods.every((p) => p.sure === 'stated');
  periodBox.replaceChildren(el('section', { class: 'card', 'aria-labelledby': 'h-periods' },
    el('div', { class: 'head' }, el('h2', { id: 'h-periods' }, 'The two periods'), isSample ? el('span', { class: 'tag' }, 'Sample data, an invented shop') : ''),
    el('div', { class: 'periods' }, box(0, 'Before'), box(1, 'After'),
      button('Swap', 'plain', () => { data = swap(data!); draw(); periodBox.querySelector<HTMLElement>('.periods > button')?.focus(); })),
    note, ...warnings(e).map((w) => el('p', { class: 'warn' }, w))));
}

const seg = (name: string, options: Array<[string, string]>, now: string, pick: (v: string) => void) => el('div', { class: 'seg', role: 'group', 'aria-label': name },
  ...options.map(([value, label]) => el('button', { type: 'button', 'aria-pressed': String(value === now), click: (ev: Event) => {
    const box = (ev.currentTarget as HTMLElement).closest('section')!;
    pick(value);
    [...box.querySelectorAll<HTMLElement>(`.seg[aria-label="${name}"] button`)][options.findIndex(([v]) => v === value)]?.focus();
  } }, label)));

function drawBar(): void {
  const e = data!;
  const s = current(e);
  const why = stopped(e, s);
  const pages = by === 'pages';
  const heading = el('h2', { id: 'h-bar', class: 'big' }, headline(s));
  const choice = e.queries.length && e.pages.length ? seg('Split by', [['queries', 'By query'], ['pages', 'By page']], by, (v) => {
    by = v as typeof by;
    pile = largest(current(e)) ?? pile;
    drawResult();
  }) : '';
  if (why.length) {
    bar.replaceChildren(el('div', { class: 'head' }, heading), ...why.map((w, i) => el('p', { class: i ? '' : 'stop' }, w)));
    if (known(e) && badDates(e.periods).length) bar.append(el('p', { class: 'hint' }, 'Source: ', link(errorsChecked.source, 'Google\'s list of data errors'), `, checked ${date(errorsChecked.checked)}.`));
    return;
  }
  const part = coverage(s);
  bar.replaceChildren(
    el('div', { class: 'head' }, heading, choice),
    el('p', { class: 'lead' }, verdict(s, pages)),
    ...(pages ? [el('p', { class: 'hint' }, 'Google counts a click once per page here, so this total differs a little from the total by query. A page ranks for many queries, so its average position is a rougher guide.')] : []),
    ...(part < 0.5 && !pages ? [el('p', { class: 'warn' }, `Google names the query for only ${percent(part)} of your clicks in at least one period. The rest sit in "Clicks Google does not list".`, e.pages.length ? ' Split by page to see more of them.' : '')] : []),
    chart(s, pages),
    el('p', { class: 'sum' }, `Sum ${signed(PILES.reduce((n, p) => n + s.piles[p], 0))}. ${addsUp(s) ? 'Matches the total.' : 'Does not match the total. Please report this.'}`),
    el('div', { class: 'limit' }, el('h3', {}, 'What this cannot tell you'), el('p', {}, LIMIT)),
    el('p', { class: 'hint' }, s.curve.own
      ? `Measured on ${whole(s.curve.rows)} of your own ${by}: when position goes from 3 to 4, clicks per impression fall by about ${percent(1 - (4 / 3) ** s.curve.b)}.`
      : `Your list is too short to measure how fast clicks fall with position, so I used a general guess: from position 3 to 4 they fall by about ${percent(1 - (4 / 3) ** s.curve.b)}.`,
    ` Position and same-position clicks can leak into each other, usually by less than ${percent(LEAK)} of the clicks before. Smaller piles are marked "too close to call".`));
}

/** The whole bar on top, then the part that changed, enlarged, with one step for each pile. */
function chart(s: Split, pages: boolean): HTMLElement {
  const top = Math.max(s.before, s.after);
  const kept = Math.min(s.before, s.after);
  const steps: Array<[number, number]> = [];
  let at = s.before;
  for (const p of PILES) { steps.push([at, at + s.piles[p]]); at += s.piles[p]; }
  const all = steps.flat();
  const [low, high] = [Math.min(...all, kept), Math.max(...all, top)];
  const x = (v: number) => (100 * (v - low)) / (high - low || 1);
  const [a, b] = [(100 * Math.max(0, low)) / Math.max(high, 1), 100];
  const ns = 'http://www.w3.org/2000/svg';
  const funnel = document.createElementNS(ns, 'svg');
  funnel.setAttribute('viewBox', '0 0 100 100');
  funnel.setAttribute('preserveAspectRatio', 'none');
  funnel.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS(ns, 'polygon');
  shape.setAttribute('points', `${a},0 ${b},0 100,100 0,100`);
  funnel.append(shape);
  const whole100 = (n: number) => `${(100 * n) / Math.max(high, 1)}%`;
  const total = el('div', { class: 'total' },
    el('div', { class: 'ends' }, el('span', {}, el('b', {}, whole(s.before)), ' before'), el('span', {}, el('b', {}, whole(s.after)), ' after')),
    el('div', { class: 'whole' },
      el('i', { class: 'kept', style: `width:${whole100(kept)}` }),
      el('i', { class: 'moved', style: `width:${whole100(top - kept)}` })),
    funnel);
  const list = el('ul', { class: 'steps' }, ...PILES.map((p, i) => {
    const n = s.piles[p];
    const [from, to] = steps[i]!;
    const mark = flag(s, p);
    return el('li', { class: n ? '' : 'zero' },
      el('div', { class: 'name' },
        el('button', { type: 'button', class: 'pile', 'data-pile': p, 'aria-label': `${pileName(p, n, pages)}, show the ${by}`, click: () => { pile = p; drawDetails(); details.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); details.querySelector('select')?.focus({ preventScroll: true }); } }, pileName(p, n, pages)),
        mark ? el('span', { class: 'mark' }, mark) : '',
        el('p', {}, pages && p === 'hidden' ? 'Pages do not have this pile. Google lists almost every page.' : MEANS[p])),
      el('div', { class: 'track', 'aria-hidden': 'true' },
        el('i', { class: `fill ${p}`, style: `left:${x(Math.min(from, to))}%;width:${x(Math.max(from, to)) - x(Math.min(from, to))}%` }),
        el('i', { class: 'edge', style: `left:${x(to)}%` })),
      el('b', { class: 'n' }, signed(n)));
  }));
  return el('div', { class: 'chart' }, total, list);
}

const mine = (rows: SplitRow[]): SplitRow[] => {
  const test = brandTest(brandWords);
  return !test || who === 'all' || by === 'pages' ? rows : rows.filter((r) => test(r.row.k) === (who === 'brand'));
};
const cell = (label: string, ...kids: Array<Node | string>) => el('td', { 'data-label': label }, ...kids);
const table = (caption: string, heads: string[], rows: HTMLElement[]) => el('table', {}, el('caption', { class: 'sr' }, caption), el('thead', {}, el('tr', {}, ...heads.map((h) => el('th', { scope: 'col' }, h)))), el('tbody', {}, ...rows));
const arrow = (from: string, to: string) => [from, el('span', { class: 'sr' }, ' to '), el('span', { 'aria-hidden': 'true' }, ' \u2192 '), to];

function drawDetails(): void {
  const e = data!;
  const s = current(e);
  const why = stopped(e, s);
  details.hidden = !!why.length && !badDates(e.periods).length;
  if (details.hidden) return;
  const one = by === 'pages' ? 'Page' : 'Query';
  const rows = mine(s.rows);
  const only = why.length > 0;
  const way = Math.sign(s.change) || -1;
  const top = only ? rows.filter((r) => r.change * way > 0).sort((a, b) => way * (b.change - a.change)).slice(0, 10) : topOf(rows, pile);
  const name = pileName(pile, s.piles[pile], by === 'pages');
  const brand = brandTest(brandWords) && by === 'queries' ? seg('Show', [['all', 'All'], ['brand', 'Brand'], ['other', 'Not brand']], who, (v) => { who = v as typeof who; drawDetails(); }) : '';
  const pick = el('select', { id: 'pile' }, ...PILES.filter((p) => p !== 'hidden').map((p) => el('option', { value: p, selected: p === pile }, pileName(p, s.piles[p], by === 'pages'))));
  if (pile === 'hidden') pick.prepend(el('option', { value: 'hidden', selected: true }, name));
  pick.addEventListener('change', () => { pile = pick.value as Pile; drawDetails(); details.querySelector('select')!.focus(); });
  const choice = only && e.queries.length && e.pages.length ? seg('List', [['queries', 'Queries'], ['pages', 'Pages']], by, (v) => { by = v as typeof by; drawResult(); }) : '';
  const position = (n: number) => (n ? n.toFixed(1) : 'none');
  details.replaceChildren(
    el('div', { class: 'head' }, el('h2', { id: 'h-rows' }, only ? `${by === 'pages' ? 'Pages' : 'Queries'} that changed most` : 'What to look at'), choice),
    el('div', { class: 'filters' }, only ? '' : el('div', { class: 'field' }, el('label', { for: 'pile' }, 'Pile'), pick), brand),
    ...(top.length ? [
      table(`The 10 largest in ${only ? 'clicks' : name}`, [one, ...(only ? [] : ['In this pile']), 'Clicks', ...(only ? ['Change'] : ['Impressions', 'Position'])], top.map((r) => el('tr', {},
        el('th', { scope: 'row' }, r.row.k, r.clear ? '' : el('span', { class: 'why' }, 'Could be chance')),
        ...(only ? [] : [cell('In this pile', el('b', {}, signed(r.parts[pile])))]),
        cell('Clicks', ...arrow(whole(r.row.c0), whole(r.row.c1))),
        ...(only ? [cell('Change', el('b', {}, signed(r.change)))] : [cell('Impressions', ...arrow(whole(r.row.i0), whole(r.row.i1))), cell('Position', ...arrow(position(r.row.p0), position(r.row.p1)))]),
      ))),
      ...(only ? [] : [el('p', { class: 'hint' }, `One ${one.toLowerCase()} can have clicks in several piles. The numbers in the pile column are rounded.`)]),
    ] : [el('p', { class: 'empty' }, pile === 'hidden' && !only ? 'Google does not say which queries these are, so there is no list.' : `No ${by} in this pile.`)]));
}

function drawGroups(): void {
  const e = data!;
  const s = split(e.queries, e.totals);
  groups.hidden = stopped(e, current(e)).length > 0;
  if (groups.hidden) return;
  const box = el('input', { type: 'text', id: 'brand', value: brandWords, autocomplete: 'off', spellcheck: 'false', 'aria-describedby': 'brand-help' });
  const out = el('div', { class: 'groupbody', 'aria-live': 'polite' });
  const fill = () => {
    const test = brandTest(brandWords);
    if (!test) { out.replaceChildren(el('p', { class: 'empty' }, 'Type your brand words to see brand searches apart from the rest.')); return; }
    const sides = [s.rows.filter((r) => test(r.row.k)), s.rows.filter((r) => !test(r.row.k))] as const;
    const ends = sides.map((rows) => [rows.reduce((n, r) => n + r.row.c0, 0), rows.reduce((n, r) => n + r.row.c1, 0)] as const);
    const parts = sides.map((rows, i) => toWhole(addUp(rows), ends[i]![1] - ends[i]![0]));
    out.replaceChildren(
      table('Brand and other searches', ['Pile', 'Brand', 'Not brand'], [
        el('tr', {}, el('th', { scope: 'row' }, 'Clicks'), ...ends.map((x, i) => cell(i ? 'Not brand' : 'Brand', ...arrow(whole(x[0]), whole(x[1]))))),
        ...PILES.filter((p) => p !== 'hidden').map((p) => el('tr', {}, el('th', { scope: 'row' }, pileName(p, s.piles[p])), ...parts.map((x, i) => cell(i ? 'Not brand' : 'Brand', signed(x[p]))))),
        el('tr', { class: 'last' }, el('th', { scope: 'row' }, 'Change'), ...ends.map((x, i) => cell(i ? 'Not brand' : 'Brand', el('b', {}, signed(x[1] - x[0]))))),
      ]),
      el('p', { class: 'hint' }, 'Clicks Google does not list are in neither column, because their queries are hidden.'));
  };
  let wait = 0;
  box.addEventListener('input', () => {
    brandWords = box.value;
    clearTimeout(wait);
    wait = window.setTimeout(() => { if (!brandTest(brandWords)) who = 'all'; fill(); drawDetails(); }, 250);
  });
  fill();
  const parts: Node[] = [];
  if (e.queries.length) parts.push(el('div', { class: 'part' }, el('h2', { id: 'h-brand' }, 'Brand and other searches'), el('div', { class: 'field' }, el('label', { for: 'brand' }, 'Brand words'), box, el('p', { class: 'hint', id: 'brand-help' }, 'Your name and the ways people misspell it, with commas between them.')), out));
  if (e.pages.length) {
    const g = folders(split(e.pages).rows);
    parts.push(el('div', { class: 'part' }, el('h2', parts.length ? {} : { id: 'h-brand' }, 'Pages by folder'),
      table('Clicks by first folder', ['Folder', 'Clicks', 'Change', 'Largest pile'], g.slice(0, 10).map((x: Group) => el('tr', {}, el('th', { scope: 'row' }, x.name), cell('Clicks', ...arrow(whole(x.before), whole(x.after))), cell('Change', el('b', {}, signed(x.change))), cell('Largest pile', x.main ? pileName(x.main, x.change, true) : 'none')))),
      ...(g.length > 10 ? [el('p', { class: 'hint' }, `The 10 largest changes of ${g.length} folders.`)] : [])));
  }
  groups.replaceChildren(...parts);
}

function found(): Overlap[] {
  return known(data!) ? overlaps(data!.periods, (updates ?? BUNDLED).updates) : [];
}
let daily: { destroy: () => void } | null = null;
function drawDates(): void {
  const e = data!;
  const list = found();
  datesBox.hidden = !known(e);
  if (datesBox.hidden) return;
  const days = (n: number, name: string) => (n ? `${n} ${n === 1 ? 'day' : 'days'} of the period ${name}` : '');
  const plot = el('div', { class: 'plot' });
  datesBox.replaceChildren(
    el('h2', { id: 'h-dates' }, 'Google updates in these dates'),
    el('p', { class: 'hint' }, 'An update that overlaps your dates is not proof that it moved your clicks.'),
    list.length
      ? el('ul', { class: 'updates' }, ...list.map(({ update: u, before, after }) => el('li', {},
        el('b', {}, u.name), el('span', {}, `${date(u.from)} to ${u.to ? date(u.to) : 'now, still running'}`),
        el('span', { class: 'why' }, `Overlaps ${[days(before, 'before'), days(after, 'after')].filter(Boolean).join(' and ')}`))))
      : el('p', { class: 'empty' }, 'No ranking update overlaps these dates.'),
    ...(e.daily.length ? [plot] : []),
    el('p', { class: 'hint', role: 'status' }, !updates ? 'Asking Google for the newest list.' : updates.live ? 'From Google\'s live list.' : `Google's live list did not answer, so this is the list from ${date(BUNDLED.checked)}.`, ' ', link('https://status.search.google.com/products/rGHU1u87FJnkP6W2GwMi/history', 'See it at Google')));
  daily?.destroy();
  daily = null;
  if (e.daily.length) void import('./daily.ts').then((m) => { if (plot.isConnected) daily = m.drawDaily(plot, e, list.map((o) => o.update)); });
}

function drawSummary(): void {
  const e = data!;
  const s = current(e);
  const why = stopped(e, s);
  const text = summary(e, s, why.length ? null : s, [...why, ...warnings(e)], found(), by === 'pages');
  const pre = el('pre', { tabindex: 0, 'aria-label': 'Summary' }, text);
  const copy = button('Copy the summary', 'main', async () => {
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = 'Copied';
    } catch {
      getSelection()?.selectAllChildren(pre);
      copy.textContent = 'Selected. Press Ctrl or Cmd and C';
    }
    setTimeout(() => { copy.textContent = 'Copy the summary'; }, 2500);
  });
  summaryBox.replaceChildren(el('div', { class: 'head' }, el('h2', { id: 'h-sum' }, 'Summary'), copy), pre);
}
