import { strToU8, zipSync } from 'fflate';
import type { InputFile, Row } from '../src/read.ts';

export const file = (name: string, text: string, modified?: number): InputFile => ({ name, bytes: strToU8(text), modified });
export const zip = (name: string, files: Record<string, string>, modified?: number): InputFile => ({
  name, modified, bytes: zipSync(Object.fromEntries(Object.entries(files).map(([n, t]) => [n, strToU8(t)]))),
});
export const row = (k: string, c0: number, c1: number, i0: number, i1: number, p0: number, p1: number): Row => ({ k, c0, c1, i0, i1, p0, p1 });

/** Headers as Search Console writes them for two periods. */
export const nineHead = (key: string, a: string, b: string, metrics = ['Clicks', 'Impressions', 'CTR', 'Position']) =>
  [key, ...metrics.flatMap((m) => [`${a} ${m}`, `${b} ${m}`])].join(',');
export const PLAIN = 'Top queries,Clicks,Impressions,CTR,Position';

/** The layout of a real compare export: six files, no chart. Every row is invented. */
export function compareFiles(a = 'Last 28 days', b = 'Previous 28 days') {
  return {
    'Queries.csv': `${nineHead('Top queries', a, b)}\ngarden shed ideas,120,210,6000,6100,2%,3.44%,3.2,3.1\nshed roof felt,0,40,0,900,0%,4.44%,0,5.5\n`,
    'Pages.csv': `${nineHead('Top pages', a, b)}\nhttps://shop.example/blog/shed-ideas/,130,220,6400,6500,2.03%,3.38%,3.3,3.2\n`,
    'Countries.csv': `${nineHead('Country', a, b)}\nUnited Kingdom,150,270,7000,7900,2.14%,3.42%,4,4.1\nIreland,10,20,300,400,3.33%,5%,5,5\n`,
    'Devices.csv': `${nineHead('Device', a, b)}\nMobile,100,190,5000,5900,2%,3.22%,4,4\nDesktop,60,100,2300,2400,2.61%,4.17%,4.2,4.3\n`,
    'Search appearance.csv': `${nineHead('Search Appearance', a, b)}\nTranslated results,1,2,30,40,3.33%,5%,8,8\n`,
    'Filters.csv': 'Filter,Value\nSearch type,Web (text-based)\nDate,Last 28 days\n',
  };
}
