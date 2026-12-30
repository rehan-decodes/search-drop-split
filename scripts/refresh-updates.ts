// Refreshes src/data/updates.json. The live feed only goes back about a year, so older updates
// are read from Google's history page once and then kept. Run it before each release: npm run updates
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { Update } from '../src/updates.ts';

const path = 'src/data/updates.json';
const root = 'https://status.search.google.com';
if (!existsSync(path)) writeFileSync(path, '{"checked":"","updates":[]}');
const { FEED, fromFeed, join } = await import('../src/updates.ts');
const old: Update[] = JSON.parse(readFileSync(path, 'utf8')).updates;
const live = fromFeed(await (await fetch(FEED)).json());
const history = await (await fetch(`${root}/products/rGHU1u87FJnkP6W2GwMi/history`)).text();
const ids = [...new Set([...history.matchAll(/incidents\/([A-Za-z0-9]{20})/g)].map((m) => m[1]!))];
const missing = ids.filter((id) => ![...old, ...live].some((u) => u.id === id));
const older: Update[] = [];
for (const id of missing) {
  const page = (await (await fetch(`${root}/incidents/${id}`)).text()).replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const found = /Incident affecting Ranking (.+?) Incident began at (\d{4}-\d{2}-\d{2}) \d{2}:\d{2} and ended at (\d{4}-\d{2}-\d{2})/.exec(page);
  if (found && found[2]! >= '2024') older.push({ id, name: found[1]!.trim(), from: found[2]!, to: found[3]! });
  if (found && found[2]! < '2024') break;
}
const updates = join(old, [...older, ...live]);
writeFileSync(path, `${JSON.stringify({ checked: new Date().toISOString().slice(0, 10), updates }, null, 2)}\n`);
console.log(`${updates.length} updates, newest ${updates[0]!.name}`);
