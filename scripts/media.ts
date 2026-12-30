// Real screenshots, the demo GIF, the three export pictures and the social preview. Needs ffmpeg.
// npm run media
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Page, chromium } from '@playwright/test';
import { preview } from 'vite';

const out = 'docs/media';
const url = 'http://localhost:4331/search-drop-split/';
const server = await preview({ preview: { port: 4331, strictPort: true } });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 1010 }, reducedMotion: 'reduce' });
const tmp = mkdtempSync(join(tmpdir(), 'sds-'));
const frames: string[] = [];
const frame = async (seconds: number) => {
  const file = `f${frames.length / 2}.png`;
  await page.screenshot({ path: join(tmp, file) });
  frames.push(`file '${file}'`, `duration ${seconds}`);
};
const show = (p: Page, id: string) => p.locator(`[aria-labelledby=${id}]`).evaluate((n) => n.scrollIntoView({ block: 'start', behavior: 'instant' }));

await page.goto(url, { waitUntil: 'networkidle' });
await frame(1.6);
await page.getByRole('button', { name: 'Try the sample' }).click();
await page.getByText('Google\'s live list').waitFor();
await show(page, 'h-bar');
await page.mouse.move(0, 0);
// The bar steps down, one pile at a time.
const steps = page.locator('.steps > li');
for (let n = 0; n <= 6; n++) {
  await steps.evaluateAll((all, k) => all.forEach((li, i) => { for (const x of li.querySelectorAll<HTMLElement>('.fill, .edge, .n')) x.style.visibility = i < k ? '' : 'hidden'; }), n);
  await frame(n === 0 ? 0.9 : n === 6 ? 2.6 : 0.55);
}
await page.getByRole('button', { name: /^Fewer clicks at the same position/ }).click();
await show(page, 'h-rows');
await frame(2.8);
await show(page, 'h-sum');
await frame(2.4);
writeFileSync(join(tmp, 'list.txt'), [...frames, frames.at(-2)!].join('\n'));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-i', 'list.txt', '-vf',
  'fps=10,scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160[p];[b][p]paletteuse=dither=none', 'demo.gif'], { cwd: tmp });
writeFileSync(`${out}/demo.gif`, readFileSync(join(tmp, 'demo.gif')));

const big = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
await big.goto(url, { waitUntil: 'networkidle' });
await big.screenshot({ path: `${out}/start.png` });
await big.getByRole('button', { name: 'Try the sample' }).click();
await big.getByText('Google\'s live list').waitFor();
for (const [id, name] of [['h-bar', 'split'], ['h-rows', 'queries'], ['h-brand', 'groups'], ['h-dates', 'updates'], ['h-sum', 'summary']] as const) await big.locator(`[aria-labelledby=${id}]`).screenshot({ path: `${out}/${name}.png` });
await big.setViewportSize({ width: 390, height: 844 });
await show(big, 'h-bar');
await big.mouse.move(0, 0);
await big.screenshot({ path: `${out}/phone.png` });

const sharp = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 3 });
await sharp.goto(url, { waitUntil: 'networkidle' });
for (const [i, svg] of (await sharp.locator('.guide svg').all()).entries()) await svg.screenshot({ path: `${out}/export-${i + 1}.png` });

// The numbers and the bar come from the page itself, so the preview can't say something else.
await big.setViewportSize({ width: 1280, height: 900 });
const bars = await big.locator('.steps > li').evaluateAll((all) => all.map((li) => {
  const f = li.querySelector<HTMLElement>('.fill')!;
  return { name: li.querySelector('.pile')!.textContent!, n: li.querySelector('.n')!.textContent!, kind: f.className.replace('fill ', ''), left: parseFloat(f.style.left), width: parseFloat(f.style.width), css: getComputedStyle(f).background };
}));
const four = [...bars].sort((a, b) => b.width - a.width).slice(0, 4).map((b) => b.name);
const font = (f: string) => `data:font/woff2;base64,${readFileSync(`public/fonts/${f}.woff2`, 'base64')}`;
const card = await browser.newPage({ viewport: { width: 1280, height: 640 } });
await card.setContent(`<style>
@font-face{font-family:B;src:url(${font('bricolage-grotesque')});font-weight:200 800}
@font-face{font-family:I;src:url(${font('inter')});font-weight:100 900}
*{box-sizing:border-box}body{margin:0;width:1280px;height:640px;padding:54px 72px;background:#fafaf7;color:#0a0f0d;font-family:I;display:flex;flex-direction:column;justify-content:space-between}
header{display:flex;justify-content:space-between;align-items:center}header b{font:800 38px B;letter-spacing:-.02em}header span{font-weight:600;font-size:24px;color:#7a4d00;background:#fff6e0;border-radius:99px;padding:8px 22px}
.ends{display:flex;justify-content:space-between;font:800 76px/1 B;letter-spacing:-.03em}.ends i{font:500 28px I;letter-spacing:0;color:#55615c;margin-left:14px}
.steps{position:relative;height:330px;background:#f0f3f0;border-radius:14px;overflow:hidden}
.b{position:absolute;height:55px;border-radius:6px;min-width:5px}
.t{position:absolute;height:55px;display:flex;align-items:center;gap:14px;font-size:27px;font-weight:500;white-space:nowrap}.t b{font-weight:800}
</style><header><b>Search Drop Split</b><span>sample data</span></header>
<div class="ends"><span>6,900<i>clicks before</i></span><span>5,660<i>after</i></span></div>
<div class="steps">${bars.map((b, i) => {
  const top = `top:${i * 55}px`;
  const label = four.includes(b.name) ? `<b>${b.n}</b>${b.name}` : '';
  const text = b.left > 45 ? `right:${100 - b.left}%;padding-right:18px` : `left:${b.left + b.width}%;padding-left:18px`;
  return `<i class="b" style="${top};left:${b.left}%;width:${b.width}%;background:${b.css.replaceAll('"', '\'')}"></i>${label ? `<span class="t" style="${top};${text}">${label}</span>` : ''}`;
}).join('')}</div>`);
await card.evaluate(() => document.fonts.ready);
await card.screenshot({ path: `${out}/social-preview.png` });
await browser.close();
await server.close();
process.exit(0);
