import { openShelf } from './ept.js';
import { surveysAt } from './surveys.js';

const SEEN = 0.85; // share of a house that must have points before no other survey is asked

/** Which share of a box has a point in it or right beside it, by squares of 1.8 m: at the edge of a survey a house may have some points on its lawn and none on its roof. */
export function covered({ x, z }, [x0, z0, x1, z1]) {
  const C = 1.8, w = Math.max(1, Math.ceil((x1 - x0) / C)), d = Math.max(1, Math.ceil((z1 - z0) / C)), has = new Uint8Array((w + 2) * (d + 2)); let hit = 0;
  for (let k = 0; k < x.length; k++) { const i = Math.floor((x[k] - x0) / C) + 1, j = Math.floor((z[k] - z0) / C) + 1; if (i >= 0 && j >= 0 && i < w + 2 && j < d + 2) has[j * (w + 2) + i] = 1; }
  for (let j = 1; j <= d; j++) for (let i = 1; i <= w; i++) { const o = j * (w + 2) + i; if (has[o] || has[o - 1] || has[o + 1] || has[o - w - 2] || has[o + w + 2]) hit++; } return hit / (w * d);
}

/**
 * What the laser knows of a list of houses.
 *
 *   await scanOf({ index, frame, boxes, around, enough, budget }, { fetch, each })
 *     ->  { houses: [{ x, y, z, kind, back, whole, seen, survey, year }], left, cut, sure, stats }
 *
 * index: address of the region's list of surveys (surveys.js), all houses lie in that region. frame, boxes: as ept.js has them, the houses without the ground round them, the nearest first.
 * around: true metres of ground that come with every house. enough: points a true m2 one would like, trees and lawns counted in; a roof has about half of it.
 * budget: bytes for this call. The newest survey over a house tells of it; where that one has no points on part of it, the next older one is asked, and whoever has seen more of it
 * speaks. each(i, house): as soon as nobody can say more of one, the nearest first. whole: all its files came; seen: share of it that has points.
 * left: about how many of them the last word is not spoken, for the budget or the line ended first: they are null, even where one survey has seen a part of them, and may be asked again. cut: the line was given up. sure: every survey has answered for every house, so whoever is null was never flown over.
 */
export async function scanOf({ index, frame, boxes, around = 8, enough, budget = 8e6 }, { fetch, each = () => {}, shelf = openShelf({ fetch }) }) {
  if (!boxes.length) return { houses: [], left: 0, cut: false, sure: true, stats: null };
  const res = await fetch(index, { signal: AbortSignal.timeout(9000) }); if (!res.ok) throw new Error(`scan: ${res.status} for the list of surveys`);
  const list = await res.json(), houses = boxes.map(() => null), share = boxes.map(() => 0), rest = boxes.map(() => 0), wide = boxes.map(([a, b, c, d]) => [a - around, b - around, c + around, d + around]), over = new Map(); let bytes = 0;
  boxes.forEach(([a, b, c, d], i) => { for (const s of surveysAt(list, frame.x + (a + c) / 2 / frame.f, frame.z + (b + d) / 2 / frame.f)) { (over.get(s.name) ?? over.set(s.name, { ...s, of: [] }).get(s.name)).of.push(i); rest[i]++; } });
  for (const { name, year, metre, of } of [...over.values()].sort((p, q) => q.year - p.year)) {
    const open = of.filter((i) => share[i] < SEEN), plan = open.length && await shelf.plan(name, open.map((i) => wide[i]), { frame, enough, budget: budget - bytes }).catch(() => null); // it is no longer there, or the line is not: the next one, or the end
    if (plan) {
      await shelf.read(plan, (k, h) => {
        const i = open[k], seen = covered(h, boxes[i]); if (seen <= share[i]) return; if (metre !== 1) for (let q = 0; q < h.y.length; q++) h.y[q] *= metre;
        share[i] = seen; houses[i] = { ...h, seen, survey: name, year }; if (seen >= SEEN) each(i, houses[i]);
      }); bytes += plan.bytes;
    }
    if (plan?.left || shelf.resting) break;
    for (const i of of) if (!--rest[i] && houses[i] && share[i] < SEEN) each(i, houses[i]); // nobody has seen more of it
  }
  const open = houses.map((_, i) => rest[i] > 0 && share[i] < SEEN), left = open.filter(Boolean).length; open.forEach((o, i) => { if (o) houses[i] = null; });
  return { houses, left, cut: shelf.resting, sure: !left && !shelf.resting && !shelf.stats.lost, stats: { ...shelf.stats, reckoned: bytes } };
}
