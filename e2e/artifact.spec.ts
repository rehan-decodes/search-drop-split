import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';

const html = readFileSync('dist-artifact/index.html', 'utf8');
const example = readFileSync('src/data/sample-queries.csv', 'utf8');

/** A locked frame like the one a Claude artifact runs in: own origin, no other server, no clipboard. */
async function open(page: Page, theme?: 'light' | 'dark') {
  const asked: string[] = [];
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url === 'https://viewer.test/')
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><html lang="en"><title>Viewer</title><style>body{margin:0}iframe{border:0;width:100vw;height:100vh;display:block}</style><iframe title="Artifact" sandbox="allow-scripts allow-popups" src="https://page.test/"></iframe>',
      });
    if (url === 'https://page.test/')
      return route.fulfill({
        contentType: 'text/html',
        headers: { 'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:" },
        body: theme ? html.replace('<html lang="en">', `<html lang="en" data-theme="${theme}">`) : html,
      });
    asked.push(url);
    return route.abort();
  });
  await page.goto('https://viewer.test/');
  const frame = page.frameLocator('iframe');
  await expect(frame.getByRole('heading', { level: 1 })).toBeVisible();
  return { frame, asked, errors };
}

test('one file: no other file, no storage, no download, no AI, no link that is not live', () => {
  expect(html).not.toMatch(/\b(?:fetch|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|window\.claude)\b/);
  // The CSV reader carries code to load a file from an address. This page only hands it text, and the tests below see no request.
  expect(html.match(/XMLHttpRequest/g)).toHaveLength(1);
  expect(html).not.toMatch(/<a [^>]*\bdownload\b|<form\b|<link\b/);
  expect([...html.matchAll(/<a [^>]*href="([^"]+)/g)].map((m) => m[1])).toEqual(['https://rehanurrashid.com']);
});

for (const [name, size] of [['phone', { width: 360, height: 740 }], ['desktop', { width: 1280, height: 860 }]] as const)
  for (const mode of ['light', 'dark', 'device dark'] as const)
    test(`in a locked frame, ${name}, ${mode}: guess, sliders and own rows`, async ({ page }) => {
      await page.setViewportSize(size);
      // Forced themes are tested against the opposite device setting.
      await page.emulateMedia({ colorScheme: mode === 'dark' ? 'light' : 'dark', reducedMotion: 'reduce' });
      const { frame, asked, errors } = await open(page, mode === 'device dark' ? undefined : mode);
      const look = async (screen: string) => {
        const body = frame.locator('body');
        expect(await body.evaluate((b) => getComputedStyle(b).backgroundColor), screen).toBe(mode === 'light' ? 'rgb(250, 250, 247)' : 'rgb(15, 21, 18)');
        expect(await body.evaluate(() => document.documentElement.scrollWidth - innerWidth), screen).toBeLessThanOrEqual(0);
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations.map((v) => `${screen}: ${v.id} ${v.nodes[0]?.html}`)).toEqual([]);
        if (process.env.SHOTS) await page.screenshot({ path: `test-results/artifact-${name}-${mode.replace(' ', '-')}-${screen}.png` });
      };
      await look('start');

      await frame.getByRole('button', { name: /^Recipe blog/ }).click();
      const answer = frame.locator('#answer');
      await expect(answer.getByRole('heading', { level: 2 })).toHaveText('No, not the recipe blog. It was the repair service.');
      await expect(answer.getByRole('heading', { level: 2 })).toBeFocused();
      await look('answer');
      for (const [site, clicks, main] of [['Garden shop', '1,380, from 6,900 to 5,520', 'Fewer searches'], ['Recipe blog', '1,440, from 7,200 to 5,760', 'Fewer clicks at the same position'], ['Repair service', '300, from 1,500 to 1,200', 'Lower position']] as const) {
        await answer.getByRole('button', { name: site }).click();
        await expect(answer.locator('.big')).toHaveText(`Clicks fell by ${clicks}.`);
        const steps = await answer.locator('.steps > li').evaluateAll((all) => all.map((li) => ({ name: li.querySelector('b')!.textContent!, n: Number(li.querySelector('.n')!.textContent!.replace(',', '')) })));
        expect(steps.sort((a, b) => a.n - b.n)[0]!.name).toContain(main);
      }
      await frame.getByRole('button', { name: /^Repair service \d|^Repair service.*clicks/ }).click();
      await expect(answer.getByRole('heading', { level: 2 })).toHaveText('Yes, the repair service. Now see why.');

      const moved = frame.locator('#moved');
      await expect(moved.locator('.big')).toHaveText('Clicks did not change: 6,900 in both periods.');
      const searches = frame.getByRole('slider', { name: 'Searches' });
      await searches.focus();
      for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
      await expect(searches).toHaveAttribute('aria-valuetext', '-20%');
      await expect(moved.locator('.lead')).toContainText('fewer searches, steady position');
      const place = frame.getByRole('slider', { name: 'Position', exact: true });
      await place.focus();
      for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
      await expect(place).toHaveAttribute('aria-valuetext', '2 places lower');
      await expect(moved.getByText('not proven', { exact: true })).toBeVisible();
      await expect(place).toBeFocused();
      await look('sliders');
      await frame.getByRole('button', { name: 'Put them back' }).click();
      await expect(moved.locator('.big')).toHaveText('Clicks did not change: 6,900 in both periods.');

      await frame.getByRole('button', { name: 'Split the clicks' }).click();
      await expect(frame.getByRole('alert')).toHaveText('Paste your rows first, or fill in the example.');
      await frame.getByLabel('Your rows').fill(example.split('\n').slice(1).join('\n'));
      await frame.getByRole('button', { name: 'Split the clicks' }).click();
      await expect(frame.getByRole('alert')).toContainText('I could not read the dates.');
      // A copy from a spreadsheet has tabs between the columns.
      await frame.getByLabel('Your rows').fill(example.trim().replaceAll(',', '\t'));
      await frame.getByRole('button', { name: 'Split the clicks' }).click();
      const own = frame.locator('#own');
      const spread = await own.locator('.big').textContent();
      await expect(own.locator('.tag')).toHaveCount(0);
      await frame.getByRole('button', { name: 'Fill in an example' }).click();
      await expect(own.locator('.tag')).toHaveText('Sample data, an invented shop');
      await expect(own.locator('.big')).toHaveText(spread!);
      await expect(own.locator('.sum')).toContainText('Matches the total.');
      await own.getByRole('button', { name: 'Copy the summary' }).click();
      await expect(own.getByRole('textbox', { name: 'Summary to copy' })).toHaveValue(/^Clicks fell by [\d,]+, from /);
      await expect(own.getByText('Your browser blocked copying')).toBeVisible();
      await look('own');
      expect(asked).toEqual([]);
      expect(errors.filter((e) => !/clipboard|permissions policy/i.test(e))).toEqual([]);
    });
