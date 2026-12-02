// The circuit: a closed Catmull-Rom loop baked from config's control
// points into evenly usable centreline samples with cumulative arc
// lengths. Physics asks "how far am I from the road" and "how far around
// am I" here; the renderer draws the same baked points, so what you see
// is what you hit.

import { TRACK } from './config.js';

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

/** Bake the loop: points, per-point heading, cumulative lengths, total. */
export function buildTrack() {
  const ctrl = TRACK.control.map(([x, y]) => ({ x, y }));
  const n = ctrl.length;
  const per = Math.max(4, Math.floor(TRACK.samples / n));
  const points = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = ctrl[(i + n - 1) % n];
    const p1 = ctrl[i];
    const p2 = ctrl[(i + 1) % n];
    const p3 = ctrl[(i + 2) % n];
    for (let j = 0; j < per; j += 1) points.push(catmull(p0, p1, p2, p3, j / per));
  }
  const count = points.length;
  const lengths = [0];
  for (let i = 1; i <= count; i += 1) {
    const a = points[i - 1];
    const b = points[i % count];
    lengths.push(lengths[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = lengths[count];
  const headings = points.map((p, i) => {
    const q = points[(i + 1) % count];
    return Math.atan2(q.y - p.y, q.x - p.x);
  });
  return { points, headings, lengths, total, count, halfWidth: TRACK.halfWidth };
}

/** Centreline point and heading at arc distance s (wraps around the loop). */
export function pointAt(track, s) {
  const total = track.total;
  let d = s % total;
  if (d < 0) d += total;
  let lo = 0;
  let hi = track.count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.lengths[mid + 1] <= d) lo = mid + 1;
    else hi = mid;
  }
  const i = lo % track.count;
  const segStart = track.lengths[i];
  const segLen = track.lengths[i + 1] - segStart || 1;
  const f = (d - segStart) / segLen;
  const a = track.points[i];
  const b = track.points[(i + 1) % track.count];
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, angle: track.headings[i], index: i };
}

/**
 * Nearest centreline sample to (x, y): its index, the signed sideways
 * offset (positive to the right of travel), the along-track offset from
 * that sample, and the straight-line distance. Physics uses the distance
 * for off-road; progress unwraps the index into arc length.
 */
export function nearestOnTrack(track, x, y) {
  let best = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < track.count; i += 1) {
    const p = track.points[i];
    const dx = x - p.x;
    const dy = y - p.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  const p = track.points[best];
  const angle = track.headings[best];
  const dx = x - p.x;
  const dy = y - p.y;
  const side = dx * Math.cos(angle) + dy * Math.sin(angle);
  const lateral = -dx * Math.sin(angle) + dy * Math.cos(angle);
  return { index: best, dist: Math.sqrt(bestD2), lateral, along: side, point: p, angle };
}
