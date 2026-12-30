import { describe, expect, it } from 'vitest';
import { HOME, TOP, brandTest, folders } from '../src/brand.ts';
import { split } from '../src/split.ts';
import { row } from './helpers.ts';

describe('brand words', () => {
  it.each([
    ['Café Nord', 'cafe nord opening times', true], ['Café Nord', 'CAFÉ-NORD', true], ['Café Nord', 'cafenord menu', true], ['Café Nord', 'nord cafe', false], ['cafe nord', 'café nord', true],
    ['shedly', 'shed ly sale', true], ['shedly', 'garden shed', false], ['art', 'art shop', true], ['art', 'start a shop', false], ['a, Shed Co', 'shedco reviews', true],
    ['Müller', 'muller shop', true], ['木の家', '木の家 価格', true], ['r+k', 'r k tools', true],
  ])('%s in "%s": %s', (words, query, is) => expect(brandTest(words)!(query)).toBe(is));
  it('is off without words', () => { for (const w of ['', ' , ;', '!!']) expect(brandTest(w)).toBeNull(); });
});

describe('page groups', () => {
  const page = (url: string, before: number, after: number) => row(url, before, after, 1000, 1000, 3, 3);
  it('go by the first folder', () => {
    const g = folders(split([page('https://x.example/', 50, 40), page('https://x.example/blog/a', 100, 20), page('https://x.example/blog/', 10, 10), page('https://x.example/blog/b/c?x=1', 5, 5), page('https://x.example/about', 3, 3)]).rows);
    expect(g.map((x) => [x.name, x.before, x.after])).toEqual([['/blog/', 115, 35], [HOME, 50, 40], [TOP, 3, 3]]);
    expect(g[0]!.main).toBe('ctr');
  });
  it('keep hosts apart and survive a broken address', () => {
    const g = folders(split([page('https://a.example/x/1', 9, 1), page('https://b.example/x/1', 5, 1), page('https://%', 1, 1)]).rows);
    expect(g.map((x) => x.name)).toEqual(expect.arrayContaining(['a.example/x/', 'b.example/x/']));
    expect(g).toHaveLength(3);
  });
});
