// The Claude artifact: three invented sites, three sliders, and the visitor's own rows.
// Reading, splitting, wording and the chart are the tool's own code.
import '../src/style.css';
import './style.css';
import { chart } from '../src/chart.ts';
import { FEWEST, addsUp, badDates, tooFew } from '../src/checks.ts';
import sample from '../src/data/sample-queries.csv?raw';
import { button, el } from '../src/dom.ts';
import { ReadError, readExport } from '../src/read.ts';
import { type Split, split } from '../src/split.ts';
import { headline, summary, verdict } from '../src/summary.ts';
import { BUNDLED, overlaps } from '../src/updates.ts';
import { LIMIT, date, signed, span, whole } from '../src/words.ts';
import { SITES, type Site, move } from './demo.ts';

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const sum = (s: Split) => el('p', { class: 'sum' }, `Sum ${signed(s.change)}. ${addsUp(s) ? 'Matches the total.' : 'Does not match the total.'}`);

// ------------------------------------------------------------- the guess

const NS = 'http://www.w3.org/2000/svg';
function line(site: Site): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 240 96');
  svg.setAttribute('aria-hidden', 'true');
  const add = (tag: string, more: Record<string, string>, text = '') => {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(more)) node.setAttribute(k, v);
    node.textContent = text;
    svg.append(node);
  };
  const top = Math.max(...site.weeks) * 1.15;
  const x = (i: number) => 6 + (228 * i) / (site.weeks.length - 1);
  const y = (v: number) => 76 - (70 * v) / top;
  add('path', { class: 'base', d: 'M0 76H240' });
  add('path', { class: 'cut', d: 'M120 6V76' });
  add('polyline', { class: 'run', points: site.weeks.map((v, i) => `${x(i)},${y(v)}`).join(' ') });
  site.weeks.forEach((v, i) => add('circle', { class: 'dot', cx: String(x(i)), cy: String(y(v)), r: '3.2' }));
  add('text', { x: '60', y: '92', 'text-anchor': 'middle' }, 'before');
  add('text', { x: '180', y: '92', 'text-anchor': 'middle' }, 'after');
  return svg;
}

const outranked = SITES.find((s) => s.main === 'rank')!;
const answer = byId('answer');
let shown = outranked;

byId('sites').append(...SITES.map((site) =>
  el('button', { type: 'button', class: 'site', 'aria-pressed': false, click: (e: Event) => {
    for (const b of document.querySelectorAll('.site')) b.setAttribute('aria-pressed', String(b === e.currentTarget));
    shown = outranked;
    drawAnswer(site);
    answer.hidden = false;
    const heading = byId('h-answer');
    heading.focus({ preventScroll: true });
    answer.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  } },
  el('b', {}, site.name), line(site),
  el('span', { class: 'hint' }, `${whole(site.before)} clicks, then ${whole(site.after)}. ${Math.round((100 * (site.after - site.before)) / site.before)}%`))));
for (const b of document.querySelectorAll('.site')) b.setAttribute('aria-pressed', 'false');

function drawAnswer(guess: Site): void {
  const box = el('div', { class: 'own' });
  const tabs = el('div', { class: 'seg', role: 'group', 'aria-label': 'Site' }, ...SITES.map((site) =>
    el('button', { type: 'button', click: () => { shown = site; draw(); } }, site.name)));
  const draw = () => {
    [...tabs.children].forEach((b, i) => b.setAttribute('aria-pressed', String(SITES[i] === shown)));
    const s = split(shown.rows);
    box.replaceChildren(
      el('p', { class: 'big' }, headline(s)),
      el('p', {}, shown.did), el('p', {}, shown.look),
      chart(s), sum(s));
  };
  answer.replaceChildren(
    el('h2', { id: 'h-answer', tabindex: '-1' }, guess === outranked ? 'Yes, the repair service. Now see why.' : `No, not the ${guess.name.toLowerCase()}. It was the repair service.`),
    el('p', { class: 'lead' }, 'Split the lost clicks by what changed for each search query, and the three sites stop looking alike. Switch between them.'),
    tabs, box);
  draw();
}

// ----------------------------------------------------------- the sliders

const at = { searches: 0, places: 0, clicks: 0 };
const moved = byId('moved');
const percentOf = (n: number) => (n ? `${n > 0 ? '+' : '-'}${Math.round(Math.abs(n) * 100)}%` : 'no change');
const placesOf = (n: number) => (n ? `${n} ${n === 1 ? 'place' : 'places'} lower` : 'no change');
const SLIDERS = [
  { key: 'searches', name: 'Searches', min: -50, max: 20, step: 5, by: 100, say: percentOf },
  { key: 'places', name: 'Position', min: 0, max: 5, step: 0.5, by: 1, say: placesOf },
  { key: 'clicks', name: 'Clicks at the same position', min: -50, max: 20, step: 5, by: 100, say: percentOf },
] as const;

const inputs = SLIDERS.map((s) => {
  const range = el('input', { type: 'range', id: `s-${s.key}`, min: s.min, max: s.max, step: s.step, value: '0', 'aria-valuetext': s.say(0) });
  const now = el('output', { for: `s-${s.key}` }, s.say(0));
  const set = (value: number) => {
    range.value = String(value);
    at[s.key] = Number(range.value) / s.by;
    now.textContent = s.say(at[s.key]);
    range.setAttribute('aria-valuetext', s.say(at[s.key]));
  };
  range.addEventListener('input', () => { set(Number(range.value)); drawMoved(); });
  byId('sliders').append(el('div', { class: 'slider' }, el('label', { for: `s-${s.key}` }, s.name), now, range));
  return set;
});
byId('sliders').append(button('Put them back', 'plain', () => { for (const set of inputs) set(0); drawMoved(); }));

function drawMoved(): void {
  const s = split(move(SITES[0].rows, at));
  const said = s.change ? verdict(s) : 'Move a slider to lose some clicks.';
  const both = at.searches && at.places >= 1;
  moved.replaceChildren(
    el('p', { class: 'big' }, headline(s)), el('p', { class: 'lead' }, said),
    ...(both ? [el('p', { class: 'warn' }, 'You know that searches changed, because you moved the slider. From the file alone nobody could: when the position moves a place or more, showing less can come from either. So those clicks are marked "not proven".')] : []),
    chart(s), sum(s));
}
drawMoved();

// --------------------------------------------------------- your own rows

const rows = byId<HTMLTextAreaElement>('rows');
const problem = byId('problem');
const own = byId('own');

byId('example').addEventListener('click', () => { rows.value = sample.trim(); run(true); });
byId('split').addEventListener('click', () => run(rows.value.trim() === sample.trim()));

function run(isSample: boolean): void {
  problem.textContent = '';
  own.hidden = true;
  if (!rows.value.trim()) { problem.textContent = 'Paste your rows first, or fill in the example.'; rows.focus(); return; }
  let e;
  try {
    e = readExport([{ name: 'what you pasted', bytes: new TextEncoder().encode(rows.value), modified: Date.now() }]);
  } catch (x) {
    problem.textContent = x instanceof ReadError ? x.message : 'Something in these rows stopped me. Copy the whole file again, with its first line.';
    return;
  }
  if (e.periods.some((p) => !p.from || !p.to)) {
    problem.textContent = 'I could not read the dates. Copy the first line of the file too. It says which clicks belong to which period.';
    return;
  }
  const pages = !e.queries.length;
  const s = split(pages ? e.pages : e.queries);
  const bad = badDates(e.periods);
  const why = [
    ...bad.map((b) => b.text),
    ...(tooFew(s) ? [`Too few clicks to split honestly. With under ${FEWEST} clicks in a period, a handful of visitors can change every pile. Try a longer period.`] : []),
  ];
  const text = summary(e, s, why.length ? null : s, why, overlaps(e.periods, BUNDLED.updates), pages);
  const guessed = e.periods.some((p) => p.sure === 'worked out');
  own.replaceChildren(
    ...(isSample ? [el('span', { class: 'tag' }, 'Sample data, an invented shop')] : []),
    el('p', { class: 'big' }, headline(s)),
    el('p', { class: 'hint' }, `Before: ${span(e.periods[0])}. After: ${span(e.periods[1])}.${guessed ? ' The file does not give these dates in full, so I worked them out from today. Check them.' : ''}`),
    ...(why.length ? why.map((w) => el('p', { class: 'warn' }, w)) : [el('p', { class: 'lead' }, verdict(s, pages)), chart(s, pages), sum(s)]),
    el('p', { class: 'hint' }, `These are only the clicks Google lists by ${pages ? 'page' : 'query'}. The full tool reads the whole zip, so it can also show the clicks Google leaves out of the list.`),
    el('div', { class: 'limit' }, el('h3', {}, 'What this cannot tell you'), el('p', {}, LIMIT)),
    copyBox(text));
  own.hidden = false;
  own.focus({ preventScroll: true });
  own.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

function copyBox(text: string): HTMLElement {
  const said = el('p', { class: 'hint', role: 'status' });
  const box = el('textarea', { rows: 12, readonly: true, 'aria-label': 'Summary to copy', hidden: true });
  box.value = text;
  return el('div', { class: 'field wide' },
    button('Copy the summary', 'main', async () => {
      try {
        await navigator.clipboard.writeText(text);
        said.textContent = 'Copied.';
      } catch {
        box.hidden = false;
        box.focus();
        box.select();
        said.textContent = 'Your browser blocked copying. The text is selected, so copy it from the box.';
      }
    }), said, box,
    el('p', { class: 'hint' }, `The list of Google updates in the summary was last checked on ${date(BUNDLED.checked)}.`));
}
