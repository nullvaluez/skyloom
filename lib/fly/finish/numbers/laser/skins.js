import { MARK, WALL } from '../../homes/row.js';

/**
 * What a new American house wears: the shares its region builds with, of a hundred. Walls first (the rest is siding), then what stands beside siding and beside render. Means of 1999 to 2017, weighted by houses:
 * U.S. Census Bureau, Characteristics of New Housing 2017, tables "Primary" and "Secondary Type of Exterior Wall Material of New Single-Family Houses Completed", by region; its `other` is taken for stone.
 * So a Midwestern street has render on one house of seventy, brick on one of eight, and beside its siding brick on four of ten and stone on one of eight. The survey does not tell large houses from small ones.
 * In the West it counts California and the desert, which build in their own way (SUBURBS in ../../homes/styles.js): nothing is said for the rest of it.
 */
const CLAD = {
  northeast: { walls: { brick: 4, wood: 12, render: 2, stone: 2 }, siding: { brick: 16, stone: 13 }, render: { brick: 6, stone: 29 } },
  midwest: { walls: { brick: 12, wood: 13, render: 1.5, stone: 3 }, siding: { brick: 40, stone: 13 }, render: { brick: 13, stone: 38 } },
  south: { walls: { brick: 38, wood: 4, render: 13, stone: 4 }, siding: { brick: 28, stone: 8 }, render: { brick: 2, stone: 12 } },
};
/** The census region of a place of the United States; the Ohio is the line in the middle. */
const regionAt = ({ lat, lon }) => (lon < -104 ? null : lon > -80.5 ? (lat > 39.72 ? 'northeast' : 'south') : lat > (lon > -89.2 ? 38.6 : lon > -95.8 ? 36.5 : 37) ? 'midwest' : 'south');
/** How much of a front a second stuff covers: all of it, its foot, or the bay that stands forward; my own guess, no survey says it. */
const COVER = { brick: [0.5, 0.8], stone: [0.2, 0.65] };
const pick = (shares, x) => { for (const [k, v] of Object.entries(shares)) if ((x -= v) < 0) return k; return null; };

/** Clothes a home that dress() has given a plan and a paint. r: its dice, street: of its street, 0..1, for one builder has built it; paints: PAINT of homes/styles.js; era: of its neighbourhood. */
export function skinOf(o, { r, street, place, era, paints }) {
  const clad = era === 'new' && CLAD[regionAt(place)]; if (!clad) return;
  const some = (list, x) => list[Math.min(list.length - 1, Math.floor(x * list.length))], main = pick(clad.walls, 100 * (r(45) < 0.6 ? street : r(46))); o.marks &= ~(MARK.frontOnly | MARK.foot | MARK.bay);
  if (main === 'brick' || main === 'stone') { o.wall = o.wall2 = WALL[main]; o.paint = o.paint2 = some(paints[main], r(3)); return; }
  if (o.wall === WALL.brick) o.paint = some(paints.siding, r(3)); o.wall = main === 'render' ? WALL.render : main === 'wood' && r(48) < 0.5 ? WALL.boards : WALL.siding; o.wall2 = o.wall; o.paint2 = o.paint;
  const second = pick(main === 'render' ? clad.render : clad.siding, 100 * r(49)); if (!second) return; const x = r(47), [all, foot] = COVER[second];
  o.wall2 = WALL[second]; o.paint2 = some(paints[second], r(4)); o.marks |= x < all ? MARK.frontOnly : x < foot ? MARK.foot : MARK.bay;
}
