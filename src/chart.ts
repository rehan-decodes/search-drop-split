import { el } from './dom.ts';
import { PILES, type Pile, type Split } from './split.ts';
import { flag } from './summary.ts';
import { MEANS, pileName, signed, whole } from './words.ts';

/** The whole bar on top, then the part that changed, enlarged, with one step for each pile. `pick` makes the names buttons. */
export function chart(s: Split, pages = false, pick?: (p: Pile) => void): HTMLElement {
  const top = Math.max(s.before, s.after);
  const kept = Math.min(s.before, s.after);
  const steps: Array<[number, number]> = [];
  let at = s.before;
  for (const p of PILES) { steps.push([at, at + s.piles[p]]); at += s.piles[p]; }
  const all = steps.flat();
  const [low, high] = [Math.min(...all, kept), Math.max(...all, top)];
  const x = (v: number) => (100 * (v - low)) / (high - low || 1);
  const [a, b] = [(100 * Math.max(0, low)) / Math.max(high, 1), 100];
  const ns = 'http://www.w3.org/2000/svg';
  const funnel = document.createElementNS(ns, 'svg');
  funnel.setAttribute('viewBox', '0 0 100 100');
  funnel.setAttribute('preserveAspectRatio', 'none');
  funnel.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS(ns, 'polygon');
  shape.setAttribute('points', `${a},0 ${b},0 100,100 0,100`);
  funnel.append(shape);
  const whole100 = (n: number) => `${(100 * n) / Math.max(high, 1)}%`;
  const total = el('div', { class: 'total' },
    el('div', { class: 'ends' }, el('span', {}, el('b', {}, whole(s.before)), ' before'), el('span', {}, el('b', {}, whole(s.after)), ' after')),
    el('div', { class: 'whole' },
      el('i', { class: 'kept', style: `width:${whole100(kept)}` }),
      el('i', { class: 'moved', style: `width:${whole100(top - kept)}` })),
    funnel);
  const list = el('ul', { class: 'steps' }, ...PILES.map((p, i) => {
    const n = s.piles[p];
    const [from, to] = steps[i]!;
    const mark = flag(s, p);
    return el('li', { class: n ? '' : 'zero' },
      el('div', { class: 'name' },
        pick ? el('button', { type: 'button', class: 'pile', 'data-pile': p, 'aria-label': `${pileName(p, n, pages)}, show the ${pages ? 'pages' : 'queries'}`, click: () => pick(p) }, pileName(p, n, pages)) : el('b', {}, pileName(p, n, pages)),
        mark ? el('span', { class: 'mark' }, mark) : '',
        el('p', {}, pages && p === 'hidden' ? 'Pages do not have this pile. Google lists almost every page.' : MEANS[p])),
      el('div', { class: 'track', 'aria-hidden': 'true' },
        el('i', { class: `fill ${p}`, style: `left:${x(Math.min(from, to))}%;width:${x(Math.max(from, to)) - x(Math.min(from, to))}%` }),
        el('i', { class: 'edge', style: `left:${x(to)}%` })),
      el('b', { class: 'n' }, signed(n)));
  }));
  return el('div', { class: 'chart' }, total, list);
}
