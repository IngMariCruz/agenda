import { getStroke } from 'perfect-freehand';

import type { InkPoint, Stroke } from '../data/types';

const avg = (a: number, b: number) => (a + b) / 2;

function outlineToPath(points: number[][]): string {
  const len = points.length;
  if (len < 4) return '';
  let a = points[0];
  let b = points[1];
  const c = points[2];
  let d = `M${a[0].toFixed(2)},${a[1].toFixed(2)} Q${b[0].toFixed(2)},${b[1].toFixed(2)} ${avg(b[0], c[0]).toFixed(2)},${avg(b[1], c[1]).toFixed(2)} T`;
  for (let i = 2; i < len - 1; i++) {
    a = points[i];
    b = points[i + 1];
    d += `${avg(a[0], b[0]).toFixed(2)},${avg(a[1], b[1]).toFixed(2)} `;
  }
  return d + 'Z';
}

/** Contorno SVG de un trazo, con grosor variable según la presión del lápiz. */
export function strokePath(s: Pick<Stroke, 'tool' | 'size' | 'simulate' | 'points'>, complete = true): string {
  const highlighter = s.tool === 'highlighter';
  const outline = getStroke(s.points, {
    size: s.size,
    thinning: highlighter ? 0 : s.simulate ? 0.5 : 0.65,
    smoothing: 0.5,
    streamline: highlighter ? 0.6 : 0.45,
    simulatePressure: !highlighter && s.simulate,
    last: complete,
    start: { cap: true, taper: 0 },
    end: { cap: true, taper: 0 },
  });
  return outlineToPath(outline);
}

const bboxCache = new WeakMap<Stroke, [number, number, number, number]>();

export function strokeBounds(s: Stroke): [number, number, number, number] {
  const hit = bboxCache.get(s);
  if (hit) return hit;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of s.points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  const pad = s.size / 2;
  const box: [number, number, number, number] = [minX - pad, minY - pad, maxX + pad, maxY + pad];
  bboxCache.set(s, box);
  return box;
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return Math.hypot(px - cx, py - cy);
}

/** ¿El borrador en (x, y) con radio r toca el trazo? */
export function hitsStroke(s: Stroke, x: number, y: number, r: number): boolean {
  const [x0, y0, x1, y1] = strokeBounds(s);
  if (x < x0 - r || x > x1 + r || y < y0 - r || y > y1 + r) return false;
  const reach = r + s.size / 2;
  const pts = s.points;
  if (pts.length === 1) return Math.hypot(pts[0][0] - x, pts[0][1] - y) <= reach;
  for (let i = 1; i < pts.length; i++) {
    if (distToSegment(x, y, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]) <= reach) return true;
  }
  return false;
}

export function roundPoint(x: number, y: number, p: number): InkPoint {
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(p * 100) / 100];
}

export function inkExtent(strokes: Stroke[]): { right: number; bottom: number } {
  let right = 0;
  let bottom = 0;
  for (const s of strokes) {
    const [, , x1, y1] = strokeBounds(s);
    if (x1 > right) right = x1;
    if (y1 > bottom) bottom = y1;
  }
  return { right, bottom };
}
