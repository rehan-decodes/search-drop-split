import { addsUp, isChance, tooClose } from './checks.ts';
import type { Export } from './read.ts';
import { PILES, type Pile, type Split } from './split.ts';
import type { Overlap } from './updates.ts';
import { LIMIT, date, percent, pileName, signed, span, whole } from './words.ts';

/** "Clicks fell by 1,240, from 6,900 to 5,660." */
export function headline(s: Pick<Split, 'before' | 'after' | 'change'>): string {
  if (!s.change) return `Clicks did not change: ${whole(s.before)} in both periods.`;
  return `Clicks ${s.change < 0 ? 'fell' : 'grew'} by ${whole(Math.abs(s.change))}, from ${whole(s.before)} to ${whole(s.after)}.`;
}
/** The pile that moved most in the direction of the total. */
export function largest(s: Split): Pile | null {
  const way = Math.sign(s.change);
  return PILES.filter((p) => s.piles[p] * way > 0).sort((a, b) => way * (s.piles[b] - s.piles[a]))[0] ?? null;
}
export function verdict(s: Split, pages = false): string {
  const top = largest(s);
  if (!top) return '';
  if (isChance(s)) return 'A change this small can be chance. Look at a longer period before you act on it.';
  const same = PILES.every((p) => s.piles[p] * s.change >= 0);
  return `Largest pile: ${pileName(top, s.piles[top], pages).toLowerCase().replace('google', 'Google')}, ${signed(s.piles[top])}${same ? `, or ${percent(s.piles[top] / s.change)} of the change` : ''}.`;
}
export const flag = (s: Split, p: Pile) => (p === 'unproven' && s.piles[p] ? 'not proven' : tooClose(s, p) ? 'too close to call' : '');

/** Plain text of what is on the screen. `s` is null when the split is hidden. */
export function summary(e: Export, total: Pick<Split, 'before' | 'after' | 'change'>, s: Split | null, why: string[], found: Overlap[], pages = false): string {
  const lines = [headline(total), `Before: ${span(e.periods[0])}. After: ${span(e.periods[1])}.`];
  if (e.periods.some((p) => p.sure === 'worked out')) lines.push('The dates were worked out from the export date. Check them.');
  lines.push('');
  if (s) {
    for (const p of PILES) {
      const f = flag(s, p);
      lines.push(`${signed(s.piles[p]).padStart(7)}  ${pileName(p, s.piles[p], pages)}${f ? ` (${f})` : ''}`);
    }
    lines.push(`${signed(s.change).padStart(7)}  Sum. ${addsUp(s) ? 'Matches the total.' : 'Does not match the total.'}`, '', verdict(s, pages));
  }
  for (const w of why) lines.push(w);
  if (found.length) lines.push('', 'Google ranking updates that overlap these dates (this does not mean they caused it):', ...found.map(({ update: u }) => `- ${u.name}, ${date(u.from)} to ${u.to ? date(u.to) : 'now'}`));
  lines.push('', `What this cannot tell you: ${LIMIT}`);
  return `${lines.filter((l, i) => l || lines[i - 1]).join('\n')}\n`;
}
