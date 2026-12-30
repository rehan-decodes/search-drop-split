import type { Row } from './read.ts';

export interface Curve {
  /** Click rate = e^a x position^b. A fall from position 3 to 4 multiplies the rate by (4/3)^b. */
  b: number;
  /** False when the site had too little data and the assumed slope is used. */
  own: boolean;
  /** Rows the slope was measured on. */
  rows: number;
}
export const ASSUMED = -1.2;
const NEEDED = 20;

/** How fast clicks fall with position on this site, from the period before. */
export function curve(rows: Row[]): Curve {
  const d = rows.filter((r) => r.i0 >= 50 && r.c0 > 0 && r.p0 > 0).map((r) => ({ x: Math.log(r.p0), y: Math.log(r.c0 / r.i0), w: r.i0 }));
  let [w, x, y] = [0, 0, 0];
  for (const e of d) { w += e.w; x += e.w * e.x; y += e.w * e.y; }
  x /= w; y /= w;
  let [xy, xx] = [0, 0];
  for (const e of d) { xy += e.w * (e.x - x) * (e.y - y); xx += e.w * (e.x - x) ** 2; }
  const b = xy / xx;
  const own = d.length >= NEEDED && b >= -3 && b <= -0.3;
  return { b: own ? b : ASSUMED, own, rows: d.length };
}
