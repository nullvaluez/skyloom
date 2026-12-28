import { inside, toWall } from './open.js';

/**
 * Which number belongs to which building. Only what is certain: a point that lies in an outline, or beside exactly one that could be meant. Two houses for one
 * point, and neither gets it. Pure; metres of the tile.
 */
export const JOIN = {
  near: 12, yard: 25, // metres beside a wall at which a point can still mean that house; from a garage or a shed, which may stand at the end of the garden
  clear: 1.6, more: 4, step: 0.8, // how much farther the next house has to be: times, but no more than so many metres; right at the wall (that is a door) a step is enough
  least: 34, lot: 30, // m2 somebody can live in; how far one looks
  shy: 2, bare: 3, twice: 2.2, size: 0.4, // a point no deeper in a house than so many metres is in doubt while one without a number, at least so large, stands within so many metres of it (or so many times as far as its own wall)
  small: 80, garage: 16, drive: 45, // m2 up to which a building may be the garage of a larger one, so many metres beside it; m from a number at the drive to its house
};
const CELL = 40;

/** Things with a box, asked by place: near(x, y, r) lists those whose box comes within r metres. */
export function grid(list) {
  const cells = new Map(), key = (i, j) => (i + 512) * 4096 + j + 512, at = (v) => Math.floor(v / CELL);
  for (const o of list) for (let i = at(o.box[0]); i <= at(o.box[2]); i++) for (let j = at(o.box[1]); j <= at(o.box[3]); j++) { const k = key(i, j); (cells.get(k) ?? cells.set(k, []).get(k)).push(o); }
  return (x, y, r) => {
    const out = new Set();
    for (let i = at(x - r); i <= at(x + r); i++) for (let j = at(y - r); j <= at(y + r); j++) for (const o of cells.get(key(i, j)) ?? []) if (o.box[0] - r <= x && o.box[2] + r >= x && o.box[1] - r <= y && o.box[3] + r >= y) out.add(o);
    return out;
  };
}

/**
 * Gives every building `at`: its points, and every point `of`: its building or null, and `why`: 'in', 'by' (beside it), 'two' (two houses could be meant),
 * 'other' (the house beside it has its own), 'none'. A point in a garage or a shed means the house beside it.
 */
export function join(outlines, points) {
  const near = grid(outlines), house = (o) => !o.shed && o.area >= JOIN.least, byWall = (list, p) => list.map((o) => [toWall(o.ring, p.x, p.y), o]).sort((a, b) => a[0] - b[0]);
  for (const o of outlines) o.at = [];
  for (const p of points) {
    p.of = null; p.why = 'none';
    const all = [...near(p.x, p.y, JOIN.lot)], holds = all.filter((o) => inside(o.ring, p.x, p.y)), own = holds.find(house);
    if (own) { p.of = own; p.why = 'in'; own.at.push(p); continue; }
    const [first, next] = byWall(all.filter(house), p);
    if (!first || first[0] > (holds.length ? JOIN.yard : JOIN.near)) continue;
    if (next && next[0] < Math.max(first[0] * JOIN.clear, first[0] + Math.min(JOIN.more, JOIN.step + 0.8 * first[0]))) { p.why = 'two'; continue; }
    p.of = first[1]; p.why = 'by'; p.of.at.push(p);
  }
  // Whoever has a number inside takes no other from beside it: that one's own house is missing.
  for (const o of outlines) if (o.at.some((p) => p.why === 'in')) o.at = o.at.filter((p) => {
    if (p.why === 'in' || o.at.some((q) => q.why === 'in' && q.number === p.number && q.street === p.street)) return true;
    p.of = null; p.why = 'other'; return false;
  });
  // Nobody has told the garage from the house: the number lies in the small one, and the large one right beside it has none.
  for (const g of outlines) if (g.at.length && g.area < JOIN.small) {
    const [first] = byWall([...near(g.at[0].x, g.at[0].y, JOIN.garage)].filter((o) => house(o) && o.area > 1.5 * g.area), g.at[0]);
    if (first?.[0] < JOIN.garage && !first[1].at.length) { first[1].at = g.at; g.at = []; for (const p of first[1].at) Object.assign(p, { of: first[1], why: 'by' }); }
  }
  // Right at a wall, and beside it stands a house nobody has given a number: the point may be a step off and mean that one. A neighbour's number is worse than none.
  const shy = (o, p) => { const d = toWall(o.ring, p.x, p.y), far = Math.max(JOIN.bare, p.why === 'in' ? 0 : JOIN.twice * d); return (p.why !== 'in' || d < JOIN.shy) && [...near(p.x, p.y, far)].some((q) => q !== o && house(q) && !q.at.length && q.area > JOIN.size * o.area && toWall(q.ring, p.x, p.y) < far); };
  for (const o of outlines.filter((v) => v.at.length && house(v) && v.at.every((p) => shy(v, p)))) { for (const p of o.at) Object.assign(p, { of: null, why: 'two' }); o.at = []; }
}

const digits = (s) => Number(/\d+/.exec(s)?.[0] ?? NaN);
/** The longest run of a list of { n } that only rises, or only falls. */
function inOrder(list) {
  const run = (sign) => { const best = list.map(() => 1), from = list.map(() => -1); let end = 0; list.forEach((b, i) => { for (let j = 0; j < i; j++) if (sign * (b.n - list[j].n) > 0 && best[j] + 1 > best[i]) { best[i] = best[j] + 1; from[i] = j; } if (best[i] > best[end]) end = i; }); const out = new Set(); for (let i = end; i >= 0 && list.length; i = from[i]) out.add(list[i]); return out; };
  const up = run(1), down = run(-1); return up.size >= down.size ? up : down;
}
/**
 * Some registers put every number at the drive, twenty metres before the house. There the street tells: along one side of it house follows house and number
 * follows number, so a number means the house right behind it, if that has none, if the next house is clearly farther along, if no other number means the same
 * house, and if the numbers of that side go on rising past it. place(x, y, street): { id, s, side, d } on the street of that name, s metres along it, or null.
 */
export function joinDrives(outlines, points, place) {
  const near = grid(outlines), rows = new Map(), house = (o) => !o.shed && o.area >= JOIN.small * 0.75, row = (q) => { const k = `${q.id}/${q.side}`; return rows.get(k) ?? rows.set(k, { points: [], houses: new Map() }).get(k); };
  for (const p of points) if (!p.of && p.why !== 'other' && p.street) {
    const at = place(p.x, p.y, p.street); if (!at || at.d < 3) continue; // in the middle of the street nobody knows the side
    const r = row(at); r.points.push({ p, s: at.s, n: digits(p.number) });
    for (const o of near(p.x, p.y, JOIN.drive + 30)) if (house(o) && !r.houses.has(o)) { const q = place(o.x, o.y, p.street); if (q && q.id === at.id && q.side === at.side) r.houses.set(o, q.s); }
  }
  for (const { points: list, houses } of rows.values()) {
    const all = [...houses], means = new Map(), numbered = all.filter(([o]) => o.at.length).map(([o, s]) => ({ s, n: digits(o.at[0].number) }));
    for (const q of list) {
      const [[a, sa] = [], [, sb] = [null, Infinity]] = all.filter(([o]) => toWall(o.ring, q.p.x, q.p.y) < JOIN.drive + 30).sort((x, y) => Math.abs(x[1] - q.s) - Math.abs(y[1] - q.s)); if (!a || a.at.length || toWall(a.ring, q.p.x, q.p.y) > JOIN.drive) continue;
      const one = Math.abs(sa - q.s), two = Math.abs(sb - q.s); if (two - one < Math.max(4, 0.25 * (one + two))) continue; (means.get(a) ?? means.set(a, []).get(a)).push(q);
    }
    const sure = [...means].filter(([, l]) => l.every((q) => q.p.number === l[0].p.number)).map(([o, l]) => ({ o, l, s: houses.get(o), n: l[0].n })), odd = sure.concat(numbered).filter(({ n }) => n % 2).length, even = sure.length + numbered.length - odd, side = Math.min(odd, even) < 0.25 * (odd + even) ? (odd > even ? 1 : 0) : null;
    const line = inOrder(sure.concat(numbered).filter(({ n }) => side === null || n % 2 === side).sort((a, b) => a.s - b.s)); for (const v of sure) if (line.has(v)) for (const { p } of v.l) { p.of = v.o; p.why = 'drive'; v.o.at.push(p); }
  }
}
/** What stands on a building: { number: '12', '12 14' or '12\u201318', street, town, units, sure }, or null. Several numbers of one street: two are both named, more as a range. */
export function numberOf(o) {
  if (!o.at.length) return null;
  const streets = new Map(); for (const p of o.at) streets.set(p.street, (streets.get(p.street) ?? 0) + p.units);
  const [[street]] = [...streets].sort((a, b) => b[1] - a[1]), mine = o.at.filter((p) => p.street === street);
  const all = [...new Set(mine.map((p) => p.number))].sort((a, b) => digits(a) - digits(b) || (a < b ? -1 : 1));
  return { number: all.length < 3 ? all.join(' ') : `${all[0]}\u2013${all.at(-1)}`, street, town: mine[0].town, country: mine[0].country, units: mine.reduce((s, p) => s + p.units, 0), sure: { in: 1, drive: 0.6 }[mine[0].why] ?? 0.8 };
}
