import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ReadError, count, decimal, readExport, swap } from '../src/read.ts';
import { PLAIN, compareFiles, file, nineHead, zip } from './helpers.ts';

const NAME = 'https___shop.example_-Performance-on-Search-2026-12-28.zip';
const message = (run: () => unknown) => { try { run(); } catch (e) { expect(e).toBeInstanceOf(ReadError); return (e as Error).message; } return 'no error'; };

describe('numbers', () => {
  it.each([['1234', 1234], ['1,234', 1234], ['1.234', 1234], ['1 234', 1234], ['1\u202f234', 1234], ['12.345.678', 12345678], ['1,234,567', 1234567], ['7.0', 7], ['~', 0], ['-', 0], ['', 0], [undefined, 0]])('count %s', (s, n) => expect(count(s)).toBe(n));
  it.each([['3.44%', 3.44], ['3,44%', 3.44], ['3,44 %', 3.44], ['100%', 100], ['0%', 0], ['1.234,5', 1234.5], ['1,234.5', 1234.5], ['12.07', 12.07], ['~', 0], ['-', 0], ['', 0]])('decimal %s', (s, n) => expect(decimal(s)).toBe(n));
});

describe('a compare export', () => {
  it('reads the plan\'s example row, with the current period first', () => {
    const e = readExport([zip(NAME, compareFiles())]);
    expect(e.mode).toBe('compare');
    expect(e.queries[0]).toEqual({ k: 'garden shed ideas', c0: 210, c1: 120, i0: 6100, i1: 6000, p0: 3.1, p1: 3.2 });
    expect(e.pages).toHaveLength(1);
  });
  it('takes the site total from the devices, because there is no chart file', () => {
    expect(readExport([zip(NAME, compareFiles())]).totals).toEqual({ c0: 290, c1: 160, i0: 8300, i1: 7300, from: 'devices' });
    const { 'Devices.csv': _, ...rest } = compareFiles();
    expect(readExport([zip(NAME, rest)]).totals).toMatchObject({ c0: 290, c1: 160, from: 'countries' });
    expect(readExport([file('Queries.csv', compareFiles()['Queries.csv'])]).totals).toBeNull();
  });
  it('works out the dates from the export date in the file name', () => {
    const { periods } = readExport([zip(NAME, compareFiles())]);
    expect(periods).toMatchObject([{ from: '2026-11-01', to: '2026-11-28', sure: 'worked out' }, { from: '2026-11-29', to: '2026-12-26', sure: 'worked out' }]);
  });
  it('uses the file date when the name has none, and says so when there is nothing to go on', () => {
    expect(readExport([zip('export.zip', compareFiles('Last 3 months', 'Previous 3 months'), Date.UTC(2026, 11, 30))]).periods).toMatchObject([{ from: '2026-06-29', to: '2026-09-28' }, { from: '2026-09-29', to: '2026-12-28' }]);
    expect(readExport([zip('export.zip', compareFiles())]).periods[1].sure).toBe('unknown');
  });
  it('puts the later dates last, whichever column they are in', () => {
    const uk = (a: string, b: string) => readExport([zip('x.zip', compareFiles(a, b))]);
    const older = '06/11/2026 - 15/11/2026';
    const newer = '16/11/2026 - 25/11/2026';
    expect(uk(older, newer).periods).toMatchObject([{ from: '2026-11-06', to: '2026-11-15', sure: 'stated' }, { from: '2026-11-16', to: '2026-11-25' }]);
    expect(uk(older, newer).queries[0]).toMatchObject({ c0: 120, c1: 210 });
    expect(uk(newer, older).periods[0].from).toBe('2026-11-06');
    expect(uk(newer, older).queries[0]).toMatchObject({ c0: 210, c1: 120 });
    expect(uk(older, newer).totals).toMatchObject({ c0: 160, c1: 290 });
  });
  it('reads American dates', () => {
    expect(readExport([zip('x.zip', compareFiles('7/15/26 - 8/11/26', '8/12/26 - 9/8/26'))]).periods).toMatchObject([{ from: '2026-07-15', to: '2026-08-11' }, { from: '2026-08-12', to: '2026-09-08', sure: 'stated' }]);
  });
  it('asks for a second look when day and month could be either way round', () => {
    const { periods } = readExport([zip('x.zip', compareFiles('01/02/2026 - 07/02/2026', '08/02/2026 - 12/02/2026'))]);
    expect(periods[0].from).toBe('2026-02-01');
    expect(readExport([zip('x.zip', compareFiles('5/6/26 - 5/6/26', '6/6/26 - 6/6/26'))]).periods[0].sure).toBe('worked out');
  });
  it('finds the files in a language it has no names for', () => {
    const f = compareFiles();
    const e = readExport([zip(NAME, {
      'a.csv': f['Devices.csv'].replace('Mobile', 'Appareil mobile').replace('Desktop', 'Ordinateur'), 'b.csv': f['Search appearance.csv'].replace('Translated results', 'Résultats traduits'),
      'c.csv': f['Countries.csv'].replace('United Kingdom', 'Royaume-Uni').replace('Ireland', 'Irlande'), 'd.csv': f['Pages.csv'], 'e.csv': f['Queries.csv'], 'f.csv': f['Filters.csv'],
    })]);
    expect(e.queries.map((q) => q.k)).toEqual(['garden shed ideas', 'shed roof felt']);
    expect(e.totals).toMatchObject({ c0: 290, c1: 160, from: 'devices' });
  });
  it('reads a file that was saved again with semicolons and decimal commas', () => {
    const text = `${nineHead('Häufigste Suchanfragen', 'Letzte 28 Tage', 'Vorherige 28 Tage', ['Klicks', 'Impressionen', 'CTR', 'Position']).replaceAll(',', ';')}\nrechnung vorlage;1.234;2.345;45.678;50.000;2,7 %;4,69 %;3,4;3,2`;
    const e = readExport([file('Suchanfragen.csv', text, Date.UTC(2026, 11, 28))]);
    expect(e.queries[0]).toEqual({ k: 'rechnung vorlage', c0: 2345, c1: 1234, i0: 50000, i1: 45678, p0: 3.2, p1: 3.4 });
    expect(e.periods[1]).toMatchObject({ label: 'Letzte 28 Tage', from: '2026-11-29' });
  });
  it('lists the filters that were on', () => {
    const f = { ...compareFiles(), 'Filters.csv': 'Filter,Value\nSearch type,Web\nDate,Last 28 days\nQuery,+(shed|roof)\n' };
    expect(readExport([zip(NAME, f)]).filters).toEqual(['Query: +(shed|roof)']);
    expect(readExport([zip(NAME, compareFiles())]).filters).toEqual([]);
  });
  it('joins a query that is there twice, and keeps an emoji query', () => {
    const head = nineHead('Top queries', 'Last 28 days', 'Previous 28 days');
    const e = readExport([file('Queries.csv', `${head}\nshed,1,2,100,100,1%,2%,4,2\nshed,3,4,300,100,1%,4%,8,4\n🌱 seeds,5,9,50,60,10%,15%,1,1`)]);
    expect(e.queries).toEqual([{ k: 'shed', c0: 6, c1: 4, i0: 200, i1: 400, p0: 3, p1: 7 }, { k: '🌱 seeds', c0: 9, c1: 5, i0: 60, i1: 50, p0: 1, p1: 1 }]);
  });
  it('swaps the periods and everything in them', () => {
    const e = readExport([zip(NAME, compareFiles())]);
    expect(swap(e).queries[0]).toMatchObject({ c0: 120, c1: 210 });
    expect(swap(e).totals).toMatchObject({ c0: 160, c1: 290 });
    expect(swap(swap(e))).toEqual(e);
  });
});

describe('two separate exports', () => {
  const one = (start: string, clicks: number, query = 'shed') => ({
    'Queries.csv': `${PLAIN}\n${query},${clicks},1000,5%,3\n`, 'Devices.csv': `Device,Clicks,Impressions,CTR,Position\nMobile,${clicks + 10},2000,5%,3\n`,
    'Chart.csv': `Date,Clicks,Impressions,CTR,Position\n${start}-01,${clicks + 10},2000,5%,3\n${start}-28,0,0,,\n`, 'Filters.csv': 'Filter,Value\nSearch type,Web\nDate,Custom\n',
  });
  it('orders them by date and joins the queries', () => {
    const e = readExport([zip('b.zip', one('2026-11', 50)), zip('a.zip', one('2026-10', 80, 'roof'))]);
    expect(e.mode).toBe('two');
    expect(e.periods).toMatchObject([{ from: '2026-10-01', to: '2026-10-28', sure: 'stated' }, { from: '2026-11-01', to: '2026-11-28' }]);
    expect(e.queries).toEqual([{ k: 'roof', c0: 80, c1: 0, i0: 1000, i1: 0, p0: 3, p1: 0 }, { k: 'shed', c0: 0, c1: 50, i0: 0, i1: 1000, p0: 0, p1: 3 }]);
    expect(e.totals).toMatchObject({ c0: 90, c1: 60, from: 'devices' });
    expect(e.daily).toHaveLength(4);
    expect(e.cut).toBe(false);
  });
  it('takes two loose CSV files', () => {
    const e = readExport([file('Queries (1).csv', one('2026-11', 50)['Queries.csv'], 2), file('Queries.csv', one('2026-10', 80)['Queries.csv'], 1)]);
    expect(e.queries[0]).toMatchObject({ c0: 80, c1: 50 });
    expect(e.periods[0].sure).toBe('unknown');
  });
  it('knows when Google cut a list at 1,000 rows', () => {
    const long = `${PLAIN}\n${Array.from({ length: 1000 }, (_, i) => `query ${i},1,10,10%,3`).join('\n')}`;
    expect(readExport([file('Queries.csv', long, 1), file('Queries (1).csv', long, 2)]).cut).toBe(true);
  });
});

describe('files it cannot use', () => {
  it.each([
    ['7 columns', [file('Pages.csv', 'Top pages,a,b,c,d,e,f\nhttps://x.example/,1,2,3,4,1%,1%')], /has 7 columns\. I can read 5 or 9/],
    ['one period', [file('Queries.csv', `${PLAIN}\nshed,1,10,10%,3`)], /holds one period/],
    ['another column order', [file('Queries.csv', 'Top queries,a,b,c,d,e,f,g,h\nshed,130,2400,5.42%,7.0,98,2100,4.67%,8.1')], /not in the order/],
    ['words where numbers belong', [file('people.csv', 'Name,City,Job,Age,Pet\nAda,London,maths,36,cat')], /not in the order/],
    ['a spreadsheet', [file('report.xlsx', 'PK')], /Download CSV/],
    ['a broken zip', [file('x.zip', 'PK broken')], /could not be opened/],
    ['an empty zip', [zip('x.zip', { 'readme.txt': 'hi' })], /no CSV files/],
    ['no rows', [file('Queries.csv', nineHead('Top queries', 'Last 28 days', 'Previous 28 days'))], /no rows/],
    ['three periods', [1, 2, 3].map((n) => file(`Queries ${n}.csv`, `${PLAIN}\nshed,1,10,10%,3`, n)), /two exports at most/],
    ['plain text', [file('notes.csv', 'hello')], /could not find a table/],
  ])('%s', (_, files, say) => expect(message(() => readExport(files))).toMatch(say));
  it('refuses a zip over 20 MB', () => {
    const big = new Uint8Array(20 * 1024 * 1024 + 1);
    big.set([0x50, 0x4b]);
    expect(message(() => readExport([{ name: 'big.zip', bytes: big }]))).toMatch(/larger than 20 MB/);
  });
  it('never fails with anything but a clear message', async () => {
    const cell = fc.oneof(fc.string(), fc.constantFrom('1,234', '"1,2"', '5%', '~', '-', '"', '\n', ';', '\t', '\u0000'));
    await fc.assert(fc.property(fc.array(fc.array(cell, { minLength: 1, maxLength: 10 }), { maxLength: 8 }), fc.string({ maxLength: 12 }), (rows, name) => {
      try { readExport([file(name, rows.map((r) => r.join(',')).join('\n'))]); } catch (e) { expect(e).toBeInstanceOf(ReadError); }
    }), { numRuns: 2000 });
  });
});
