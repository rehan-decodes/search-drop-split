import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';
import { PLAIN, compareFiles, file, zip } from '../tests/helpers.ts';

const FEED = 'https://status.search.google.com/incidents.json';
const NAME = 'https___shop.example_-Performance-on-Search-2026-12-28.zip';
const upload = (f: { name: string; bytes: Uint8Array }) => ({ name: f.name, mimeType: 'application/octet-stream', buffer: Buffer.from(f.bytes) });
const bar = (page: Page) => page.getByRole('region', { name: /^Clicks (fell|grew|did)/ });

test.beforeEach(async ({ page }) => {
  await page.route(FEED, (r) => r.fulfill({ json: [{ id: 'live1', begin: '2026-12-20T18:00:00+00:00', external_desc: 'Test core update', affected_products: [{ title: 'Ranking' }] }], headers: { 'access-control-allow-origin': '*' } }));
  await page.goto('./');
});

test('the sample: piles add up, and the summary matches the screen', async ({ page, context, browserName }) => {
  const asked: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith('http://localhost')) asked.push(r.url()); });
  await page.getByRole('button', { name: 'Try the sample' }).click();
  await expect(page.getByRole('heading', { name: 'Clicks fell by 1,240, from 6,900 to 5,660.' })).toBeVisible();
  const numbers = (await page.locator('.steps .n').allTextContents()).map((t) => Number(t.replace(',', '')));
  expect(numbers).toHaveLength(6);
  expect(numbers.reduce((a, b) => a + b)).toBe(-1240);
  await expect(page.getByText('Sum -1,240. Matches the total.')).toBeVisible();
  await expect(page.getByText('What this cannot tell you', { exact: true })).toBeVisible();
  await expect(page.getByText('From Google\'s live list.')).toBeVisible();
  await expect(page.getByText('20 Dec 2026 to now, still running')).toBeVisible();

  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const text = await page.locator('pre').innerText();
  for (const n of await page.locator('.steps > li').all()) {
    const [name, value] = [await n.locator('.pile').innerText(), await n.locator('.n').innerText()];
    expect(text).toContain(`${value}  ${name}`);
  }
  await page.getByRole('button', { name: 'Copy the summary' }).click();
  if (browserName === 'chromium') expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, '').trim()).toBe(text.trim());
  expect(asked).toEqual([FEED]);
});

test('a compare zip: the row from the plan, a pile, pages, brand and swap', async ({ page }) => {
  await page.locator('#file').setInputFiles(upload(zip(NAME, compareFiles())));
  await expect(bar(page)).toContainText('Clicks fell by 130, from 290 to 160.');
  await expect(page.getByText('I worked them out')).toBeVisible();
  await expect(page.locator('#d-1-to')).toHaveValue('2026-12-26');
  const rows = page.getByRole('region', { name: 'What to look at' });
  await expect(rows.getByRole('row').nth(1)).toContainText('garden shed ideas');
  await rows.getByLabel('Pile').selectOption({ label: 'Queries that vanished or appeared' });
  await expect(rows.getByLabel('Pile')).toBeFocused();
  await expect(rows.getByRole('row').nth(1)).toContainText('shed roof felt');
  await page.getByRole('button', { name: 'Clicks Google does not list, show the queries' }).click();
  await expect(rows).toContainText('Google does not say which queries these are');
  await rows.getByLabel('Pile').selectOption({ index: 5 });

  await page.getByLabel('Brand words').fill('roof felt');
  await expect(page.getByRole('row', { name: /^Clicks/ })).toContainText('40');
  await rows.getByRole('button', { name: 'Not brand' }).click();
  await expect(rows).toContainText('No queries in this pile.');

  await page.getByRole('button', { name: 'By page' }).click();
  await expect(bar(page)).toContainText('from 220 to 130');
  await page.getByRole('button', { name: 'Swap' }).click();
  await expect(bar(page)).toContainText('Clicks grew by 90, from 130 to 220.');
  await expect(bar(page)).toContainText('More clicks at the same position');
  await expect(page.locator('#d-1-from')).toHaveValue('2026-11-01');
});

test('dates with wrong impressions hide the split', async ({ page }) => {
  await page.locator('#file').setInputFiles(upload(zip(NAME, compareFiles('01/12/2026 - 28/12/2026', '01/12/2025 - 28/12/2025'))));
  await expect(bar(page)).toContainText('Google reported wrong impressions from 13 May 2025 to 27 April 2026.');
  await expect(page.locator('.steps')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Queries that changed most' })).toContainText('garden shed ideas');
  await expect(page.locator('pre')).not.toContainText('Sum');
  await page.locator('#d-0-from').fill('2026-11-02');
  await expect(page.getByText('The first day is after the last day.')).toBeVisible();
  await page.locator('#d-0-to').fill('2026-11-29');
  await expect(page.getByText('The first day is after the last day.')).toHaveCount(0);
  await expect(page.locator('.steps > li')).toHaveCount(6);
});

test('too few clicks stop, and a file it cannot read keeps the last result', async ({ page }) => {
  const few = Object.fromEntries(Object.entries(compareFiles()).map(([n, t]) => [n, t.replace('Mobile,100,190', 'Mobile,10,20').replace('Desktop,60,100', 'Desktop,6,10')]));
  await page.locator('#file').setInputFiles(upload(zip(NAME, few)));
  await expect(bar(page)).toContainText('Too few clicks to split honestly.');
  await expect(page.locator('.steps')).toHaveCount(0);
  await page.locator('#file').setInputFiles(upload(file('ai.csv', 'Top pages,a,b,c,d,e,f\nhttps://x.example/,1,2,3,4,1%,1%')));
  await expect(page.getByRole('alert')).toContainText('This file has 7 columns. I can read 5 or 9.');
  await expect(bar(page)).toContainText('Too few clicks to split honestly.');
});

test('two separate exports: warning and daily chart. Hostile text stays text', async ({ page }) => {
  const one = (month: number, clicks: number) => zip(`e${month}.zip`, {
    'Queries.csv': `${PLAIN}\n<img src=x onerror=alert(1)>,${clicks * 28},9000,5%,3\n🌱 seeds,20,300,6%,2\n`,
    'Chart.csv': `Date,Clicks,Impressions,CTR,Position\n${Array.from({ length: 28 }, (_, i) => `2026-${month}-${String(i + 1).padStart(2, '0')},${clicks + (i % 5)},400,5%,3`).join('\n')}`,
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let popup = false;
  page.on('dialog', (d) => { popup = true; void d.dismiss(); });
  await page.locator('#file').setInputFiles([upload(one(12, 20)), upload(one(11, 40))]);
  await expect(page.getByText('You dropped two separate exports.').first()).toBeVisible();
  await expect(bar(page)).toContainText('Clicks fell by 560');
  await expect(page.getByRole('row', { name: /<img src=x/ })).toBeVisible();
  await expect(page.locator('.plot canvas')).toBeVisible();
  await expect(page.getByText('From Google\'s live list.')).toBeVisible();
  await expect(page.locator('.plot canvas')).toBeVisible();
  // Not the middle: the days between the two periods have no clicks to show.
  await page.locator('.plot .u-over').hover({ position: { x: 100, y: 60 } });
  await expect(page.locator('.plot .hint')).toContainText(/ 2026: \d+ clicks/);
  expect(popup).toBe(false);
});

test('works with the network off, from the list in the page', async ({ page }) => {
  await page.unroute(FEED);
  await page.route(FEED, (r) => r.abort());
  await page.getByRole('button', { name: 'Try the sample' }).click();
  await expect(page.getByText('Google\'s live list did not answer, so this is the list from')).toBeVisible();
  await expect(page.getByText('December 2026 core update').first()).toBeVisible();
});

test('no accessibility faults, and nothing wider than a 360 px phone', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 });
    if (width === 1280) await page.getByRole('button', { name: 'Try the sample' }).click();
    await expect(page.locator('.steps > li')).toHaveCount(6);
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

test('works with the keyboard alone', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Safari only tabs to buttons when a setting is on');
  const reach = async (name: string) => { for (let i = 0; i < 40; i++) { await page.keyboard.press('Tab'); if (await page.evaluate((n) => (document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '').startsWith(n), name)) return; } throw new Error(`${name} not reached`); };
  await reach('Try the sample');
  await page.keyboard.press('Enter');
  await expect(page.locator('#result')).toBeFocused();
  await reach('By page');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'By page' })).toBeFocused();
  await reach('Lower position');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Pile')).toBeFocused();
  await expect(page.getByLabel('Pile')).toHaveValue('rank');
});
