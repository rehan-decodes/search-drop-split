// A small chart of clicks per day. Only separate exports have daily numbers, so it loads on demand.
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import type { Export } from './read.ts';
import type { Update } from './updates.ts';
import { date, whole } from './words.ts';

const at = (day: string) => Date.parse(`${day}T00:00:00Z`) / 1000;
const DAY = 86_400;

export function drawDaily(box: HTMLElement, e: Export, updates: Update[]): { destroy: () => void } {
  const x: number[] = [];
  const y: Array<number | null> = [];
  for (const d of e.daily) {
    const t = at(d.day);
    // A break in the days is a break in the line.
    if (x.length && t - x.at(-1)! > DAY) { x.push(x.at(-1)! + DAY); y.push(null); }
    x.push(t);
    y.push(d.clicks);
  }
  const paint = (u: uPlot) => {
    const { ctx, bbox } = u;
    ctx.save();
    ctx.beginPath();
    ctx.rect(bbox.left, bbox.top, bbox.width, bbox.height);
    ctx.clip();
    ctx.fillStyle = 'rgba(183, 121, 31, 0.16)';
    for (const up of updates) {
      const [a, b] = [u.valToPos(at(up.from), 'x', true), u.valToPos(up.to ? at(up.to) + DAY : x.at(-1)! + DAY, 'x', true)];
      ctx.fillRect(a, bbox.top, b - a, bbox.height);
    }
    ctx.strokeStyle = '#0a0f0d';
    ctx.lineWidth = devicePixelRatio;
    const edge = Math.round(u.valToPos(at(e.periods[1].from!) - DAY / 2, 'x', true));
    ctx.beginPath();
    ctx.moveTo(edge, bbox.top);
    ctx.lineTo(edge, bbox.top + bbox.height);
    ctx.stroke();
    ctx.restore();
  };
  const ink = { stroke: '#55615c', font: '13px Inter, sans-serif', ticks: { show: false } };
  const low = e.daily.reduce((s, d) => s + d.clicks, 0);
  const title = document.createElement('h3');
  title.textContent = 'Clicks per day';
  const now = document.createElement('p');
  now.className = 'hint';
  const rest = `The line in the middle is where the period after begins.${updates.length ? ' Shaded: the updates above.' : ''}`;
  now.textContent = rest;
  const holder = document.createElement('div');
  holder.setAttribute('role', 'img');
  holder.setAttribute('aria-label', `Clicks per day from ${date(e.daily[0]!.day)} to ${date(e.daily.at(-1)!.day)}, ${whole(low)} in all`);
  box.replaceChildren(title, holder, now);
  const chart = new uPlot({
    width: box.clientWidth, height: 220, tzDate: (t) => uPlot.tzDate(new Date(t * 1000), 'Etc/UTC'),
    legend: { show: false }, cursor: { drag: { x: false, y: false }, points: { size: 9 } },
    scales: { y: { range: (_u, _min, max) => [0, Math.max(1, max * 1.1)] } },
    series: [{}, { stroke: '#047857', width: 2, points: { show: x.length < 40, size: 5 } }],
    axes: [{ ...ink, grid: { show: false }, values: (_u, v) => v.map((t) => new Date(t * 1000).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' })), space: 70 }, { ...ink, size: 52, grid: { stroke: '#dfe4e0', width: 1 } }],
    hooks: {
      drawClear: [paint],
      setCursor: [(u) => { const i = u.cursor.idx; now.textContent = i != null && y[i] != null ? `${date(new Date(x[i]! * 1000).toISOString().slice(0, 10))}: ${whole(y[i]!)} clicks` : rest; }],
    },
  }, [x, y], holder);
  const fit = new ResizeObserver(() => chart.setSize({ width: box.clientWidth, height: 220 }));
  fit.observe(box);
  return { destroy: () => { fit.disconnect(); chart.destroy(); } };
}
