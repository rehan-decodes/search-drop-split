// One self-contained page for a Claude artifact: three invented sites, sliders and a paste box, on the tool's own engine.
// npm run artifact             before launch: links say "link added at launch"
// npm run artifact -- --live   once the project page and the repo are public
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { build } from 'vite';

const live = process.argv.includes('--live');
const at = process.argv.indexOf('--out');
const OUT = at > 0 ? process.argv[at + 1]! : 'dist-artifact/index.html';

const DARK = `color-scheme: dark;
    --paper: #0f1512; --card: #17201c; --on: #07110d; --track: #1d2823; --kept: #56645d; --wedge: #26312c;
    --ink: #edf3ef; --muted: #a9b6b0; --line: #2b3731; --edge: #73827b;
    --green: #4ecb9d; --tint: #12362a; --red: #ff9d8a; --red-tint: #46201a; --amber: #f3c669; --amber-tint: #3a2c0c;
    --demand: #2fae82; --unproven: #d99a2b; --unproven-2: #6b4a10; --rank: #5f86f2; --rank-2: #2a3f86;
    --ctr: #e8703a; --ctr-2: #4d1c08; --list: #a86bdc; --list-2: #51297a; --hidden: #98a1ad; --hidden-2: #434a54;`;

const result = await build({
  configFile: false,
  root: 'artifact',
  publicDir: '../public',
  logLevel: 'warn',
  define: { __LINKS_LIVE__: String(live) },
  // Not minified, so anybody who copies the artifact can read the code.
  build: { target: 'es2023', write: false, minify: false, cssMinify: false, assetsInlineLimit: 0, modulePreload: { polyfill: false } },
});
if (Array.isArray(result) || !('output' in result)) throw new Error('One build expected.');
const file = (ext: string): string => {
  const found = result.output.filter((f) => f.fileName.endsWith(ext));
  if (found.length !== 1) throw new Error(`One ${ext} file expected, found ${found.length}.`);
  return found[0]!.type === 'chunk' ? found[0]!.code : String(found[0]!.source);
};

/** Replace something that must be there exactly once. */
function swap(text: string, from: string | RegExp, to: string): string {
  const parts = text.split(from);
  if (parts.length !== 2) throw new Error(`Expected once, found ${parts.length - 1} times: ${from}`);
  return parts.join(to);
}

let css = file('.css');
for (const name of ['inter', 'bricolage-grotesque'])
  css = swap(css, new RegExp(`url\\(["']?/fonts/${name}\\.woff2["']?\\)`), `url(data:font/woff2;base64,${readFileSync(`public/fonts/${name}.woff2`, 'base64')})`);
css += readFileSync('scripts/artifact-dark.css', 'utf8').replaceAll('DARK', DARK);
const js = file('.js');
if (/<\/script/i.test(js)) throw new Error('The code would close its own script tag.');

let html = readFileSync('artifact/index.html', 'utf8');
if (!live) {
  html = swap(html, /<a href="[^"]*google-traffic-drop\/"[^>]*>Use the full tool<\/a>/, '<span class="hint">Use the full tool: link added at launch</span>');
  html = swap(html, /<a href="https:\/\/github\.com[^>]*>Code on GitHub<\/a>/, 'Code on GitHub: link added at launch');
}
html = swap(html, /<script type="module"[^>]*><\/script>/, `<script type="module">\n${js}</script>`);
html = swap(html, '</head>', `<style>\n${css}</style>\n  </head>`);

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, html);
console.log(`${OUT}: ${Math.round(html.length / 1024)} KB, links ${live ? 'live' : 'added at launch'}`);
