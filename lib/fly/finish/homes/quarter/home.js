import { hash } from '../../land/streets.js';
import { DECK, NOTE, PANE, TRIM } from '../world/kinds.js';
import { PAINTS, ROOFS, draw, roofTone } from '../world/plans.js';
import { COVER, STUFF } from '../towers/kinds.js';
import { BODY, LOOK } from '../world/kinds.js';
import { BIT, PLAN } from './kinds.js';

/** The plaster of a town is the earth it stands on: the region's paint, as light as it is, in the hue the photograph shows there. */
const earthen = (paint, rgb) => { if (!rgb) return paint; const L = (paint[0] + paint[1] + paint[2]) / 3, m = (rgb[0] + rgb[1] + rgb[2]) / 3 || 1; return paint.map((v, i) => v * 0.45 + (1 + (rgb[i] / m - 1) * 1.15) * L * 0.55); };
/** One lot of an old quarter (pack.js) as its region builds (S: HOUSES in ../../atlas/houses.js). x, y in metres from the tile's corner. Every number is drawn from the lot's own seed. */
const pick = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];
export function quarterHome(lot, S, { lat }, rgb = null) {
  const { x, y, fx, fy, W, D, seed } = lot, r = (n) => hash(seed, n * 7919 + 13), span = ([a, b], n) => a + (b - a) * r(n), has = (share, n) => r(n) < (share ?? 0), Q = { ...S, ...S.old };
  const [stuff, ink] = draw(Q.walls, r(1)), [stuff2, ink2] = draw(Q.walls, r(2)), storeys = Q.storeys ?? [0.4, 0.4, 0.2], all = storeys.reduce((a, b) => a + b, 0), hs = (Q.storey ?? 3) * (0.96 + 0.08 * r(11));
  const high = (n) => { let left = r(n) * all; for (let i = 0; i < storeys.length; i++) if ((left -= storeys[i]) < 0) return i + 1; return 1; };
  const small = Math.min(W, D), plan = W * D < 70 || small < 6.4 ? PLAN.whole : small < 10 ? PLAN.pair : has(Q.court ?? 0.7, 72) ? PLAN.wheel : PLAN.cross, tiled = Q.tiled ? has(Q.tiled, 16) : false;
  const n = [high(20), high(21), high(22), high(23)]; if (plan === PLAN.whole) n[1] = n[2] = n[3] = 0; else if (plan === PLAN.pair) { n[2] = has(0.45, 24) ? 0 : Math.max(1, n[2] - 1); n[1] = n[3] = 0; } else if (plan === PLAN.cross && has(0.4, 25)) n[2 + (r(26) < 0.5 ? 1 : 0)] = 0;
  const some = (share, from) => n.reduce((a, v, i) => a | (v && r(from + i) < (share ?? 0) ? 1 << i : 0), 0), dome = tiled ? 0 : some(Q.dome, 40), head = tiled ? 0 : some(Q.head ?? 0.4, 44) & ~dome, tank = tiled ? 0 : some((Q.tank ?? 0) * 0.6, 48) & ~dome, cloth = tiled ? 0 : some(Q.cloth ?? 0.16, 52) & ~dome;
  const what = (n[0] | (n[1] << 3) | (n[2] << 6) | (n[3] << 9) | (plan << 12) | ((tiled ? 1 : 0) << BIT.tiled) | (head << BIT.head) | (tank << BIT.tank) | (dome << BIT.dome) | (cloth << BIT.cloth) | ((has(Q.catcher, 56) ? 1 : 0) << BIT.catcher)) >>> 0, top = Math.max(...n);
  const roofRgb = tiled ? roofTone(COVER.clay, rgb ?? ROOFS[draw(Q.roofs ?? 'orange 1', r(73))[0]], r(6)) : roofTone(DECK, rgb ?? ROOFS[draw(Q.roofs ?? 'sand 1', r(73))[0]], r(6));
  return {
    quarter: true, what, hs, parapet: Q.parapet ? span(Q.parapet, 9) : 0.5, seed, x, y, cx: x, cy: y, fx, fy, W, D, w: W, d: D, H: top * hs, storeys: top, style: LOOK.world, form: BODY.flat, pitch: tiled ? 0.34 : 0.4, floor: 0.1, high: 0,
    wall: STUFF[stuff], paint: earthen(pick(PAINTS[ink], r(3)), rgb), wall2: STUFF[stuff2], paint2: earthen(pick(PAINTS[ink2], r(4)), rgb), roof: tiled ? COVER.clay : DECK, roofRgb, trim: TRIM[draw(Q.trims ?? 'white', r(5))[0]], door: Math.floor(r(7) * 8), shutter: Q.leaves ? pick(Q.leaves, r(13)) : Math.floor(r(13) * 8), windows: PANE[draw(Q.windows ?? 'deep', r(14))[0]],
    marks: (has(Q.shutters, 17) ? NOTE.shutters : 0) | (lat < 0 ? NOTE.south : 0), evening: Math.floor(r(61) * 256), lamp: r(62) < 0.4 ? 1 : 0, glow: 0, christmas: 0, lights: 0, reach: 2, peak: top * hs + (dome ? 1.6 : head ? 2.4 : 0.6), left: 0.6, right: 0.6, back: 1, offX: 0, offZ: 0,
  };
}
/** The same lot as one sees it from a kilometre on: two boxes of the heights of its houses, for ../far-rows.js. */
export function quarterFar(h) {
  const n = [0, 3, 6, 9].map((b) => (h.what >>> b) & 7), front = Math.max(n[0], n[1]), back = Math.max(n[2], n[3]), at = (v) => [h.x + h.fx * v, h.y + h.fy * v]; if (!back || !front) return [h];
  return [[front, h.D * 0.25, h.paint], [back, -h.D * 0.25, h.paint2]].map(([s, v, paint], i) => { const [x, y] = at(v); return { ...h, x, y, d: h.D / 2, H: s * h.hs + h.parapet * 0.6, paint, roofRgb: h.roofRgb.map((q) => q * (i ? 0.93 : 1.03)) }; });
}
