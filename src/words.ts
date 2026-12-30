import type { Pile } from './split.ts';

/** Names and explanations of the piles. A pile can also grow, so each has both. */
export const NAME: Record<Pile, { down: string; up: string }> = {
  demand: { down: 'Fewer searches, steady position', up: 'More searches, steady position' },
  unproven: { down: 'Fewer impressions, position moved', up: 'More impressions, position moved' },
  rank: { down: 'Lower position', up: 'Better position' },
  ctr: { down: 'Fewer clicks at the same position', up: 'More clicks at the same position' },
  list: { down: 'Queries that vanished or appeared', up: 'Queries that vanished or appeared' },
  hidden: { down: 'Clicks Google does not list', up: 'Clicks Google does not list' },
};
export const pileName = (p: Pile, clicks: number, pages = false) => (pages && p === 'list' ? 'Pages that vanished or appeared' : NAME[p][clicks > 0 ? 'up' : 'down']);

export const MEANS: Record<Pile, string> = {
  demand: 'You were shown more or less often while your average position stayed within 1 place. Usually that means searches changed: a season, a trend, or a query people type less.',
  unproven: 'You were shown more or less often and your position moved too. It can be demand, ranking or both. This file cannot prove which.',
  rank: 'What your change in position would do on its own, using how fast clicks fall with position on your site.',
  ctr: 'You were shown at about the same place and got a different share of the clicks. An AI answer, ads, another result feature or a weaker title can all do that. The file does not say which.',
  list: 'These are in the list for one period only. Some really started or stopped showing. Others only had too few impressions to be listed.',
  hidden: 'Google leaves out rare queries to protect privacy, and cuts long lists. Their clicks are in the total only, so nobody can split them.',
};
export const LIMIT = 'The file shows how clicks changed, never why. It holds nothing about AI answers, ads, your competitors or a tracking fault.';

export const whole = (n: number) => Math.round(n).toLocaleString('en-US');
export const signed = (n: number) => (Math.round(n) > 0 ? `+${whole(n)}` : Math.round(n) < 0 ? `-${whole(-n)}` : '0');
export const percent = (x: number) => (x > 0 && x < 0.005 ? 'under 1%' : `${Math.round(100 * x)}%`);
const at = (day: string) => new Date(`${day}T00:00:00Z`);
export const date = (day: string) => at(day).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
export const span = (p: { from?: string; to?: string }) => (p.from && p.to ? (p.from === p.to ? date(p.from) : `${date(p.from)} to ${date(p.to)}`) : 'dates not known');
