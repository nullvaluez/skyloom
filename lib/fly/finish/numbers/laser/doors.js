import { CHIMNEY, DOOR, FORM, GATE, PORCH, SIDE, bodyOf, gateOf } from '../../homes/row.js';

/**
 * Where people and cars go into a house whose bodies are known: the garage in the wall the drive leads to (yard.js), the front door in a piece of the front one really sees from the street,
 * and an entry that stands before it on posts. All in the frame of the house: x to the right of somebody on the street, z towards him, from the middle of its body. Pure.
 */
const ON = [GATE.body, GATE.wingA, GATE.wingB, GATE.third]; // the same bodies as DOOR counts them
/** m of wall that belong to the doors of a garage: one for a car, one for two, two, three (hWallOf in homes/house-shader.js); the doors themselves take .8 m less. DRIVE: m before them in which nothing may stand. */
const OWN = { narrow: 3.7, 1: 6.2, 2: 6.6, 3: 9.2 }, owns = (g) => (g.narrow ? OWN.narrow : OWN[g.doors]), DRIVE = 5.5;

/** m of ground before one, two and three doors. */
export const AHEAD = [0, 5, 6.4, 8.4];

/** The bodies of a home seen from above: [{ on: of DOOR, x0, x1, z0, z1 }]. */
export const groundsOf = (o) => [o, o.wingA, o.wingB, o.rear].flatMap((q, on) => { if (!q) return []; const b = bodyOf(o, on), z1 = o.d / 2 + b.out; return [{ on, x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: z1 - b.d, z1 }]; });
const inside = (rects, x, z, but) => rects.some((q) => q.on !== but && x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1);

/** The stretches of one wall of a body from which one can drive out: [[from, to]] in z, or in x for a front. */
function openOf(rects, q, side) {
  const front = side === SIDE.front, [a, b] = front ? [q.x0, q.x1] : [q.z0, q.z1], out = side === SIDE.left ? -1 : 1, wall = front ? q.z1 : side === SIDE.right ? q.x1 : q.x0; let free = [[a, b]];
  for (const p of rects) { const [c, d, lo, hi] = front ? [p.x0, p.x1, p.z0, p.z1] : [p.z0, p.z1, p.x0, p.x1]; if (p === q || !(out > 0 ? lo < wall + DRIVE && hi > wall + 0.05 : lo < wall - 0.05 && hi > wall - DRIVE)) continue; free = free.flatMap(([u, v]) => (d <= u || c >= v ? [[u, v]] : [[u, c], [d, v]].filter(([m, n]) => n - m > 0.3))); }
  return free;
}

/**
 * The garage of a home: { doors, narrow, on, side, at } for its row, or null where no wall fits. want: { x, z: the middle of its doors as the photograph shows it, nx, nz: out of the wall, wide: m paved before it };
 * far: it is only known on which side it opens; two: two doors and not one, where two cars go in. A wall of the roofs lies some half a metre beside that of the outline, and another body may stand before a part of it.
 */
export function gateFor(o, { x, z, nx, nz, wide, far = false }, two) {
  const side = nz > 0.7 ? SIDE.front : nx > 0.7 ? SIDE.right : nx < -0.7 ? SIDE.left : null, rects = groundsOf(o), front = side === SIDE.front; if (side === null) return null; let best = null;
  for (const q of rects) {
    const [a, b, out, along] = front ? [q.x0, q.x1, q.z1 - z, x] : [q.z0, q.z1, side === SIDE.right ? q.x1 - x : x - q.x0, z], L = b - a;
    for (const [u, v] of openOf(rects, q, side)) {
      const room = v - u, all = room > L - 0.4; if (room < 2.9 || bodyOf(o, q.on).H < 1.8) continue;
      // As many doors as the ground before them is wide; rather one less than four metres beside it. less: what that is worth, in metres.
      for (const [g, fits, less] of [[{ doors: 3 }, wide > 7.8 && (room > 8.4 || (room > L - 0.15 && L > 7.8)), 0], [{ doors: (two || wide > 7.8) && room > 5.8 ? 2 : 1 }, wide > 4.3 && room > 5.4, wide > 7.8 ? 1.5 : 0], [{ doors: 1, ...((L > 4.6 || !all) && { narrow: true }) }, true, wide > 5.4 ? 3 : wide > 4.3 ? 1 : 0]]) {
        if (!fits) continue; const half = Math.min(room / 2, owns(g) / 2 - 0.2), t = Math.max(u + half, Math.min(v - half, along)), cost = Math.abs(out) + 0.8 * Math.abs(t - along) + less; if (cost >= (best?.cost ?? (far ? 99 : 5))) continue;
        const share = side === SIDE.right ? (b - t) / L : (t - a) / L; // from the left hand of somebody who stands before that wall
        best = { cost, g: { ...g, on: ON[q.on], side, at: L - owns(g) < 2.4 && all && !g.narrow ? 0 : Math.max(1, Math.min(31, Math.round(share * 32))) } };
      }
    }
  }
  return best?.g ?? null;
}

/** The pieces of a front as one sees them from the street, from left to right: [{ a, b, on, z: how far its wall lies before the middle of the body }]. */
export function frontsOf(o) {
  const rects = groundsOf(o), cuts = [...new Set(rects.flatMap((q) => [q.x0, q.x1]))].sort((p, q) => p - q), out = [];
  for (let i = 0; i + 1 < cuts.length; i++) { const m = (cuts[i] + cuts[i + 1]) / 2, q = rects.filter((q) => q.x0 < m && q.x1 > m).sort((p, q) => q.z1 - p.z1)[0], last = out.at(-1); if (!q) continue; if (last?.on === q.on && last.b === cuts[i]) last.b = cuts[i + 1]; else out.push({ a: cuts[i], b: cuts[i + 1], on: q.on, z: q.z1 }); }
  return out;
}

/** The garage where nobody has read the yard: where the coarse photograph has a drive run up to the front, u m beside the middle, wide m across; else in the wing that looks like one; else at that end of the front. doors: how many somebody has counted. */
export function usualGate(o, { u, wide = 5, wing, end, doors = 0 }, two) {
  const fronts = frontsOf(o), at = (x, w) => { const p = fronts.find((p) => x > p.a - 0.4 && x < p.b + 0.4); return p ? gateFor(o, { x, z: p.z, nx: 0, nz: 1, wide: AHEAD[doors] || w }, two) : null; };
  const last = end > 0 ? fronts.at(-1) : fronts[0]; return (u !== null && at(u, wide > 3 ? 6 : 4)) || (wing && at(wing.x, wing.w > 8 ? 8.4 : wing.w < 4.6 ? 4 : 6)) || (last.b - last.a > 5.2 ? at(end > 0 ? last.b - 3.2 : last.a + 3.2, 6) : null);
}

/** Where the front door can be: { a, b, on, deep: how far the front beside it stands before it }, the likeliest piece: wide, in the house and not in a wing, between others, not far back and not at the end. o.garage is asked already; near: m from the middle where somebody has seen the door, or null; tight: a narrow or a low piece will do. */
export function doorFor(o, near = null, tight = false) {
  const fronts = frontsOf(o), first = Math.max(...fronts.map((p) => p.z)), mid = (fronts[0].a + fronts.at(-1).b) / 2, gate = o.garage?.doors && !o.garage.side ? gateOf(o) : null, whose = gate && [1, 0, 2, 3][o.garage.on ?? 0]; let best = null;
  fronts.forEach((p, i) => {
    const beside = [fronts[i - 1], fronts[i + 1]].filter((q) => q && q.z > p.z + 0.5), deep = Math.min(4, ...beside.map((q) => q.z - p.z)), free = [[p.a + 0.25, p.b - 0.25]];
    if (whose === p.on) { const need = o.garage.at ? owns(o.garage) / 2 : p.b - p.a, [[a, b]] = free; free.splice(0, 1, [a, Math.min(b, gate.x - need - 0.3)], [Math.max(a, gate.x + need + 0.3), b]); }
    for (const [a, b] of free) {
      const w = b - a, m = (a + b) / 2; if (w < (tight ? 1 : 1.7) || Math.abs(m) > 11.3 || bodyOf(o, p.on).H < (tight ? 2.1 : 2.3)) continue;
      const worth = near === null ? Math.min(5, w) + (p.on === DOOR.body ? 1.2 : 0) + (beside.length ? 0.8 : 0) - 0.12 * (first - p.z) - 0.08 * Math.abs(m - mid) : -Math.max(0, a - near, near - b); if (!(best?.worth >= worth)) best = { worth, a, b, on: p.on, deep: beside.length ? deep : 0 };
    }
  });
  return best;
}

/** Doors of a garage that leave no room for people in the only front there is move to its nearer end, those that take all of it to where the drive comes in, u m beside the middle, and there are fewer of them where that is not enough. True if there is room then. */
export function makeRoom(o, u) {
  const g = o.garage; if (!g?.doors || g.side) return false; const q = bodyOf(o, [1, 0, 2, 3][g.on ?? 0]); while (g.doors > 1 && q.w - owns(g) < 1.6) g.doors--; if (q.w - owns(g) < 1.6) g.narrow = true; if (q.w - owns(g) < 1.6) return false; const half = owns(g) / 2 / q.w;
  g.at = Math.max(1, Math.min(31, Math.round((g.at && g.at !== 16 ? g.at > 16 : (u ?? 0) >= q.x) ? 32 - 32 * half : 32 * half))); return true;
}

/** Is a wing the roof of an entry and no room: low, small, and it stands before the front? There one walks in between posts. */
export function entryOf(o, q) {
  if (!q || q.H > 3.3 || q.w > 9 || q.w < 1.8 || q.out < 0.9) return null; const at = [o, o.wingA, o.wingB, o.rear].indexOf(q), rects = groundsOf(o), own = rects.find((r) => r.on === at), near = 0.3 * q.w, others = rects.filter((r) => r.on !== at && r.x0 < q.x + near && r.x1 > q.x - near).sort((p, r) => r.z1 - p.z1), [behind] = others; // what lies behind or before its middle
  if (!behind || behind.x0 > q.x - near || behind.x1 < q.x + near || own.z1 - behind.z1 < 0.8 || own.z1 - behind.z1 > (q.w > 6.6 ? 2.6 : 3.8) || (q.w > 6.6 && q.H > 2.6) || Math.abs(q.x) + q.w / 2 > 12.6 || bodyOf(o, behind.on).H < 2.1) return null; const deep = own.z1 - behind.z1; return { x0: q.x - q.w / 2, x1: q.x + q.w / 2, deep, on: behind.on, kind: q.form & FORM.back && !(q.form & FORM.hip) && q.w < 5 ? PORCH.portico : PORCH.shed };
}

/** The opening of a yard (yard.js, metres of the tile) seen from a house at h that looks along fx, fy, whose body has its middle at P.x, P.z of its own. */
export function seenFrom(yard, h, fx, fy, P) { const dx = yard.x - h.x, dy = yard.z - h.y; return { x: dx * fy - dy * fx - P.x, z: dx * fx + dy * fy - P.z, nx: yard.nx * fy - yard.nz * fx, nz: yard.nx * fx + yard.nz * fy, wide: yard.wide, yard }; }

/** A chimney beside a gable of the body needs that gable: the one it is meant for, the other, or it stands on the ridge (hmStack in homes/house-shader.js). */
export function chimneyFor(o, side) { const rects = groundsOf(o), free = (c) => !inside(rects, (c === CHIMNEY.left ? -1 : 1) * (o.w / 2 + 0.26), -0.13 * o.d, DOOR.body); return free(side) ? side : free(CHIMNEY.left + CHIMNEY.right - side) ? CHIMNEY.left + CHIMNEY.right - side : CHIMNEY.ridge; }
