// Writes the sample export: an invented garden shop with invented numbers. npm run sample
import { writeFileSync } from 'node:fs';
import { readExport } from '../src/read.ts';
import { split } from '../src/split.ts';
import { random } from '../tests/simulate.ts';

const r = random(20);
const [AFTER, BEFORE] = ['11/30/26 - 12/27/26', '11/2/26 - 11/29/26'];
const TOTAL = [6900, 5660] as const;
type Kind = 'idea' | 'season' | 'fell' | 'steady' | 'gone' | 'new';
const things = ['shed', 'greenhouse', 'compost bin', 'raised bed', 'garden bench', 'water butt', 'cold frame', 'log store', 'bird feeder', 'trellis', 'potting bench', 'garden arch'];
const ideas: Array<[string, string, Kind, number]> = [
  ['{} ideas', 'blog/{}-ideas', 'idea', 1], ['how to build a {}', 'guides/build-a-{}', 'idea', 0.8], ['what size {} do i need', 'guides/{}-size', 'idea', 0.55], ['best {}', 'blog/best-{}', 'idea', 0.45],
  ['{} for winter', 'guides/{}-winter', 'season', 0.9], ['{} sale', 'shop/{}', 'season', 0.7], ['{} black friday', 'shop/{}', 'season', 0.5],
  ['cheap {}', 'shop/{}', 'fell', 0.4], ['wooden {}', 'shop/{}', 'steady', 0.75], ['{} delivered', 'shop/{}', 'steady', 0.3], ['small {}', 'shop/{}', 'steady', 0.6], ['{} spare parts', 'shop/{}-parts', 'gone', 0.09], ['second hand {}', 'blog/second-hand-{}', 'new', 0.04],
];
const brand: Array<[string, string, Kind, number]> = [['fern and spade', '', 'steady', 0], ['fern & spade garden shop', '', 'steady', 0], ['fernandspade', '', 'steady', 0], ['fern and spade opening times', 'contact', 'steady', 0]];

interface Line { key: string; page: string; c: [number, number]; i: [number, number]; p: [number, number] }
const lines: Line[] = [];
const vary = (by: number) => 1 + by * (2 * r() - 1);
const near = (n: number) => Math.max(0, Math.round(n));
things.forEach((thing, t) => ideas.forEach(([name, page, kind, size]) => {
  const seen = (3750 * size * vary(0.35)) / (t + 1.6) ** 0.8;
  const place = 1.6 + 7 * r() ** 1.3;
  const rate = 0.23 * place ** -1.15 * vary(0.2);
  const move = kind === 'fell' ? 1.4 + r() : 0.25 * (2 * r() - 1);
  const searches = kind === 'season' ? 0.68 * vary(0.12) : kind === 'fell' ? 0.8 * vary(0.1) : vary(0.03);
  const taste = kind === 'idea' ? 0.66 * vary(0.12) : vary(0.03);
  const i: [number, number] = [kind === 'new' ? 0 : near(seen), kind === 'gone' ? 0 : near(seen * searches)];
  const p: [number, number] = [i[0] ? place : 0, i[1] ? place + move : 0];
  const c: [number, number] = [near(i[0] * rate), near(i[1] * rate * ((place + move) / place) ** -1.15 * taste)];
  lines.push({ key: name.replace('{}', thing), page: page.replace('{}', thing.replace(/ /g, '-')), c, i, p });
}));
brand.forEach(([key, page], n) => {
  const i: [number, number] = [near(1100 / (n + 1)), near(1085 / (n + 1))];
  lines.push({ key, page, c: [near(i[0] * 0.46), near(i[1] * 0.46)], i, p: [1.04, 1.05] });
});

const two = (n: number) => String(Math.round(n * 100) / 100);
const rate = (c: number, i: number) => (i ? `${two((100 * c) / i)}%` : '0%');
const csv = (head: string, rows: Line[]) => [
  [head, ...['Clicks', 'Impressions', 'CTR', 'Position'].flatMap((m) => [`${AFTER} ${m}`, `${BEFORE} ${m}`])].join(','),
  ...rows.sort((a, b) => b.c[1] - a.c[1] || b.c[0] - a.c[0]).map(({ key, c, i, p }) => [key, c[1], c[0], i[1], i[0], rate(c[1], i[1]), rate(c[0], i[0]), two(p[1]), two(p[0])].join(',')),
].join('\n');

const add = (rows: Line[], what: 'c' | 'i', n: 0 | 1) => rows.reduce((s, l) => s + l[what][n], 0);
const pages = new Map<string, Line>();
for (const l of lines) {
  const old = pages.get(l.page) ?? { key: `https://www.fernandspade.example/${l.page}${l.page ? '/' : ''}`, page: l.page, c: [0, 0], i: [0, 0], p: [0, 0] };
  for (const n of [0, 1] as const) {
    old.p[n] = old.i[n] + l.i[n] ? (old.p[n] * old.i[n] + l.p[n] * l.i[n]) / (old.i[n] + l.i[n]) : 0;
    old.c[n] += l.c[n];
    old.i[n] += l.i[n];
  }
  pages.set(l.page, old);
}
// Pages hold the clicks of the queries that Google does not list too.
const factor = ([0, 1] as const).map((n) => (TOTAL[n] * 1.01) / add(lines, 'c', n)) as [number, number];
for (const p of pages.values()) for (const n of [0, 1] as const) {
  const by = p.page ? factor[n] : factor[0];
  p.c[n] = near(p.c[n] * by);
  p.i[n] = near(p.i[n] * by);
}
const seen = [0, 1].map((n) => near(add(lines, 'i', n as 0 | 1) * 1.12)) as [number, number];
const device = (key: string, share: number, p: [number, number]): Line => ({ key, page: '', c: [near(TOTAL[0] * share), near(TOTAL[1] * share)], i: [near(seen[0] * share), near(seen[1] * share)], p });
const devices = [device('Mobile', 0.61, [4.9, 5.1]), device('Tablet', 0.03, [5.2, 5.3])];
devices.push({ key: 'Desktop', page: '', c: [TOTAL[0] - add(devices, 'c', 0), TOTAL[1] - add(devices, 'c', 1)], i: [near(seen[0] * 0.36), near(seen[1] * 0.36)], p: [6.1, 6.2] });

const files = { queries: csv('Top queries', lines), pages: csv('Top pages', [...pages.values()]), devices: csv('Device', devices) };
for (const [name, text] of Object.entries(files)) writeFileSync(`src/data/sample-${name}.csv`, `${text}\n`);
const e = readExport(Object.entries(files).map(([name, text]) => ({ name: `${name}.csv`, bytes: new TextEncoder().encode(text) })));
const show = (s: ReturnType<typeof split>) => console.log(s.before, s.after, s.change, s.listed, s.piles, s.curve);
show(split(e.queries, e.totals));
show(split(e.pages));
