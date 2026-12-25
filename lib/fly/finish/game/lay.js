import { Line } from './line.js';

/**
 * Rough points to a line one can fly: the curve of least bending through them, held where a point says so and free in
 * between, then lifted clear of whatever stands below. The course builder, the first minute and "your own river" use it.
 *
 * knots: { x, z, y, hold, holdY, straight } in course metres. hold 1 pins the line to the point, .02 only invites it.
 * y may be null: then the height is free there and only the floor and its neighbours decide. straight: a ruler from this
 * point to the next; at the speed of sound a bend nobody sees already lays the aircraft on its side. So a straight is a
 * beam that will not bend, and it begins to give way over EASE metres: that is how the wings come to roll in and out.
 */
const FREE = 1e-7;
const BEAM = 3000; // times as stiff as the rest
const EASE = 240; // m
const CREST = 40; // times as stiff over a crest: nobody can push as he can pull, so a hill is laid long. In a bend tighter than TIGHT the wings take it
const TIGHT = 3500; // m

/** Minimises sum w (p - q)^2 + sum stiff[i] (second difference of p at i)^2. Banded, so a thousand points take no time. */
function leastBending(q, w, stiff) {
  const n = q.length;
  const d = new Float64Array(n);
  const e = new Float64Array(n);
  const f = new Float64Array(n);
  const r = new Float64Array(n);
  for (let i = 0; i < n; i++) { d[i] = w[i] + FREE; r[i] = (w[i] + FREE) * q[i]; }
  for (let i = 0; i + 2 < n; i++) {
    const k = stiff[i + 1];
    d[i] += k; d[i + 1] += 4 * k; d[i + 2] += k;
    e[i] -= 2 * k; e[i + 1] -= 2 * k;
    f[i] += k;
  }
  // L D L' of a matrix with two bands, forward and back.
  for (let i = 0; i < n; i++) {
    const l1 = e[i] / d[i];
    const l2 = f[i] / d[i];
    if (i + 1 < n) { d[i + 1] -= l1 * e[i]; e[i + 1] -= l1 * f[i]; r[i + 1] -= l1 * r[i]; }
    if (i + 2 < n) { d[i + 2] -= l2 * f[i]; r[i + 2] -= l2 * r[i]; }
    e[i] = l1;
    f[i] = l2;
  }
  const p = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) p[i] = r[i] / d[i] - (i + 1 < n ? e[i] * p[i + 1] : 0) - (i + 2 < n ? f[i] * p[i + 2] : 0);
  return p;
}

/**
 * Options: step (m between points), floor(x, z, s) the lowest height allowed at a place, smooth and smoothY (m: over
 * what length a loose point may be cut), rough: good enough to judge a way by, at a tenth of the work.
 * valley(x, z, nx, nz, y): how far to the side of a place, along n, one may fly at the height y: [from, to] in metres.
 * From a knot marked `valley` to the next the line keeps between the walls, with the widest bends there is room for.
 */
export function layLine(knots, { step = 40, floor = null, valley = null, smooth = 500, smoothY = 350, rough = false } = {}) {
  // Where along the curve each knot sits: first along the straight lines, then along the curve they gave.
  let marks = [0];
  for (let i = 1; i < knots.length; i++) marks.push(marks[i - 1] + Math.hypot(knots[i].x - knots[i - 1].x, knots[i].z - knots[i - 1].z));
  let px;
  let pz;
  let n;
  // Lengths along the new curve, and each knot moved to the station nearest to it.
  const remark = (h) => {
    const S = [0];
    for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(px[i] - px[i - 1], pz[i] - pz[i - 1]));
    marks = knots.map((k, j) => S[Math.round(marks[j] / h)]);
  };
  for (let pass = 0; pass < (rough ? 2 : 6); pass++) {
    const length = marks.at(-1);
    n = Math.max(4, Math.round(length / step) + 1);
    const h = length / (n - 1);
    const qx = new Float64Array(n);
    const qz = new Float64Array(n);
    const w = new Float64Array(n);
    spread(knots, marks, h, n, (i, j, t) => {
      qx[i] = mix(knots[j].x, knots[j + 1].x, t);
      qz[i] = mix(knots[j].z, knots[j + 1].z, t);
      if (knots[j].straight) w[i] = 1;
    });
    knots.forEach((k, j) => { const i = Math.round(marks[j] / h); qx[i] = k.x; qz[i] = k.z; w[i] = Math.max(w[i], k.hold ?? 1); });
    const stiff = new Float64Array(n).fill((smooth / h) ** 4 * 0.002);
    knots.forEach((k, j) => {
      if (!k.straight) return;
      for (let i = 0; i < n; i++) {
        const out = Math.max(marks[j] - i * h, i * h - marks[j + 1], 0); // m outside the straight
        if (out < EASE) stiff[i] = Math.max(stiff[i], stiff[0] * BEAM ** (1 - out / EASE));
      }
    });
    px = leastBending(qx, w, stiff);
    pz = leastBending(qz, w, stiff);
    for (let go = 0; valley && pass > 1 && go < 60; go++) {
      let worst = 0;
      spread(knots, marks, h, n, (i, j, t) => {
        if (!knots[j].valley || i < 1 || i > n - 2) return;
        const dx = px[i + 1] - px[i - 1];
        const dz = pz[i + 1] - pz[i - 1];
        const l = Math.hypot(dx, dz) || 1;
        const [from, to] = valley(px[i], pz[i], -dz / l, dx / l, mix(knots[j].y, knots[j + 1].y, t));
        const miss = from > 0 ? from : to < 0 ? to : 0;
        worst = Math.max(worst, Math.abs(miss));
        if (!miss) { w[i] = Math.max(1e-3, w[i] * 0.7); return; }
        qx[i] = px[i] - (dz / l) * miss * 1.3;
        qz[i] = pz[i] + (dx / l) * miss * 1.3;
        w[i] = 0.5;
      });
      if (worst < 2) break;
      px = leastBending(qx, w, stiff);
      pz = leastBending(qz, w, stiff);
    }
    remark(h);
  }
  // Even steps along the ground track.
  const flat = resample(px, pz, step);
  n = flat.length / 2;
  const s = (j) => (marks[j] / marks.at(-1)) * (n - 1);

  // Heights: held at the knots that name one, then pushed up wherever something stands in the way.
  const q = new Float64Array(n);
  const w = new Float64Array(n);
  const low = new Float64Array(n).fill(-Infinity);
  const named = knots.map((k, j) => ({ y: k.y, i: Math.round(s(j)), hold: k.holdY ?? k.hold ?? 1 })).filter((k) => k.y != null);
  if (floor) for (let i = 0; i < n; i++) low[i] = floor(flat[2 * i], flat[2 * i + 1], i * step) ?? -Infinity;
  for (let i = 0; i < n; i++) {
    const b = named.findIndex((k) => k.i >= i);
    if (b < 0) q[i] = named.at(-1).y;
    else if (b === 0) q[i] = named[0].y;
    else q[i] = mix(named[b - 1].y, named[b].y, (i - named[b - 1].i) / Math.max(1, named[b].i - named[b - 1].i));
  }
  for (const k of named) { q[k.i] = k.y; w[k.i] = k.hold; }
  const loose = (smoothY / step) ** 4 * 0.002;
  const stiffY = new Float64Array(n).fill(loose);
  const wings = Float64Array.from({ length: n }, (_, i) => {
    const o = 2 * Math.max(3, Math.min(n - 4, i));
    const turn = Math.hypot(flat[o + 6] - 2 * flat[o] + flat[o - 6], flat[o + 7] - 2 * flat[o + 1] + flat[o - 5]) / (3 * step) ** 2;
    return Math.max(0, 1 - turn * TIGHT);
  });
  let y = leastBending(q, w, stiffY);
  for (let pass = 0; pass < 150; pass++) {
    let worst = 0;
    for (let i = 1; i < n - 1; i++) stiffY[i] += 0.3 * (loose * (y[i - 1] - 2 * y[i] + y[i + 1] < 0 ? 1 + CREST * wings[i] : 1) - stiffY[i]);
    for (let i = 0; i < n; i++) {
      const miss = low[i] - y[i];
      if (miss <= 0) continue;
      worst = Math.max(worst, miss);
      q[i] = Math.max(w[i] ? q[i] : -Infinity, y[i]) + miss * 1.3 + 1;
      w[i] = Math.max(w[i], 0.6);
    }
    if (worst < 0.5 && pass > 12) break;
    y = leastBending(q, w, stiffY);
  }
  const points = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) { points[3 * i] = flat[2 * i]; points[3 * i + 1] = y[i]; points[3 * i + 2] = flat[2 * i + 1]; }
  const line = rough ? new Line(points, step) : evenly(points, step);
  // Ground track steps became steps along the climbing curve: a knot moves by the same share.
  line.marks = marks.map((m) => (m / marks.at(-1)) * line.length);
  return line;
}

const mix = (a, b, t) => a + (b - a) * t;
function spread(knots, marks, h, n, put) {
  for (let i = 0, j = 0; i < n; i++) {
    while (j < knots.length - 2 && i * h > marks[j + 1]) j++;
    put(i, j, Math.max(0, Math.min(1, (i * h - marks[j]) / Math.max(1e-6, marks[j + 1] - marks[j]))));
  }
}
function resample(px, pz, step) {
  const out = [px[0], pz[0]];
  let need = step;
  for (let i = 1; i < px.length; i++) {
    let ax = px[i - 1];
    let az = pz[i - 1];
    let l = Math.hypot(px[i] - ax, pz[i] - az);
    while (l >= need) {
      ax += ((px[i] - ax) * need) / l;
      az += ((pz[i] - az) * need) / l;
      out.push(ax, az);
      l -= need;
      need = step;
    }
    need -= l;
  }
  return out;
}
/** Points spaced evenly along the climbing curve, so that distance means the same everywhere. */
function evenly(points, step) {
  const rough = new Line(points, step);
  const out = [];
  const p = {};
  let last = rough.at(0, {});
  let need = 0;
  for (let s = 0; s <= rough.length; s += step / 20) {
    rough.at(s, p);
    need -= Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z);
    if (need <= 1e-6) { out.push(p.x, p.y, p.z); need += step; }
    last = { ...p };
  }
  return new Line(new Float32Array(out), step);
}
