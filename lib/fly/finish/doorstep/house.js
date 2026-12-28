import { casing, holeOf, windowIn } from './joinery.js';
import { Mesh, longer, sweep } from './mesh.js';
import { createOpen } from './open.js';
import { bar, hollowed, packShade, slabsOf } from './shade.js';
import { DROP, apart, bodyOf, edgesOf, level, paths, rest, rim, tagged, wallOf } from './shell.js';
import { PAINTS, SLOT, linear } from './slots.js';
import { dot, fan, heal, join, skin, slice, split, unit } from './solid.js';
import { inTheWay, solidsOfThing, thing } from './things.js';

/**
 * A house from its sheet: the bodies with their roofs and walls (shell.js),
 * what stands before the walls, their holes and what is in them (joinery.js),
 * the porch and the parts of the kit (things.js), and how much light each corner
 * sees (open.js). Pure: runs in a worker, returns buffers. The sheet's words:
 *
 *   bodies   see bodyOf(); besides
 *     walls    { zones: [[up to this height, slot], ...], boards: width of the corner boards, frieze: height of the board under the eaves,
 *                courses: [{ y, kind: 'board' | 'belt', h, slot }] }, one for all in the sheet, changed by a body's and by a side's own
 *     plinths  [{ to: height, out: how far it stands before the wall, sides: 'frbl', slot, cap: slot of the stone on it }]
 *     holes    { f: [...], r: ..., b: ..., l: ... }: windows, doors, niches; see holeOf(), windowIn(); door: a part of the kit; niche: metres deep, with holes of its own in its back
 *     plates   { f: [{ x, y, w, h, arch, out, slot, band }] }: a flat field before the wall round some holes
 *   things   what stands by itself, see things.js
 */
const UP = [0, 1, 0], KEYS = 'frbl', SLOTS = Object.keys(SLOT);
const merge = (sheet, B, e) => ({ ...sheet.walls, ...B.walls, ...(B.sides?.[e.name] ?? {}) });
const zonesOf = (sheet, B, e) => merge(sheet, B, e).zones ?? [[99, 'wall']], mainOf = (sheet, B) => zonesOf(sheet, B, B.edges[0]).at(-1)[1];

/** A corner of a ring whose sides lie at `line`: where side k meets the one before it. */
const cornerAt = (E, line, k) => { const o = (k + E.length - 1) % E.length, a = E[o].n, b = E[k].n, det = a[0] * b[1] - a[1] * b[0]; return [(line[o] * b[1] - line[k] * a[1]) / det, (a[0] * line[k] - b[0] * line[o]) / det]; };
function plinthOf(B, p) {
  const { edges: E } = B, out = E.map((e) => (p.sides ? p.sides.includes(KEYS[e.k] ?? e.k) : true) ? p.out ?? 0.05 : 0), line = E.map((e, k) => B.inner[k][3] + out[k]), skin_ = { slot: SLOT[p.slot ?? 'base'] };
  return { ...p, B, out, ring: E.map((_, k) => cornerAt(E, line, k)), solid: tagged([...E.map((e, k) => [[e.n[0], 0, e.n[1], line[k]], { ...skin_, side: e }]), [[0, 1, 0, p.to], skin_], [[0, -1, 0, -B.foot]]], { body: 90, core: skin_.slot }) };
}

/** m a plinth stands before the wall a hole is in: also that of another body whose wall goes on in the same line. */
const outAt = (p, h) => p.out[p.B.edges.findIndex((e) => e.n[0] * h.e.n[0] + e.n[1] * h.e.n[1] > 0.9999 && Math.abs(p.B.inner[e.k][3] - h.B.inner[h.e.k][3]) < 0.012)] ?? 0;

/** Neighbouring sides for which has() is true, as lines of corners; e: their sides. */
function chains(E, has, corner) {
  const N = E.length, on = E.map(has); if (on.every(Boolean)) return [{ p: E.map((e) => corner(e.k)), e: E, closed: true }];
  const out = [], first = on.findIndex((v, k) => v && !on[(k + N - 1) % N]); if (first < 0) return out;
  for (let i = 0, c = null; i < N; i++) { const k = (first + i) % N; if (!on[k]) { c = null; continue; } if (!c) out.push((c = { p: [corner(k)], e: [], closed: false })); c.p.push(corner((k + 1) % N)); c.e.push(E[k]); }
  return out;
}

/** A hole in the back of a niche: x from the niche's middle, y from the ground. */
function inNiche(h, q) { const O = h.at(q.x, q.y - h.y, -h.niche), e = h.e, B = { inner: { [e.k]: [0, 0, 0, O[0] * h.N[0] + O[2] * h.N[2]] }, corner: { [e.k]: [O[0], O[2]] } }; return { ...holeOf(B, { ...e, d: [0.7, 0.7], D3: h.X, N3: h.N, n: [h.N[0], h.N[2]] }, { ...q, x: 0 }), B: h.B, inside: h }; }

/** What of a house does not depend on the light or on how near one stands: its bodies, holes, and the pieces of its skin. */
export function frameOf(sheet) {
  const bodies = sheet.bodies.map(bodyOf), things = sheet.things ?? [], plinths = bodies.flatMap((B) => (B.plinths ?? sheet.plinths ?? []).filter(() => !B.open).map((p) => plinthOf(B, p))), side = (B, name) => B.edges.find((x) => x.name === name || String(x.k) === name);
  const plates = bodies.flatMap((B) => Object.entries(B.plates ?? {}).flatMap(([s, list]) => list.map((p) => holeOf(B, side(B, s), { out: 0.07, ...p }))));
  const own = bodies.flatMap((B) => Object.entries(B.holes ?? {}).flatMap(([s, list]) => list.map((h) => {
    const e = side(B, s), p = plinths.find((q) => q.B === B && q.out[e.k] > 0 && q.to >= h.y + h.h), on = plates.find((q) => q.B === B && q.e === e && Math.abs(q.x - h.x) < q.w / 2 && h.y >= q.y - 0.01); return holeOf(B, e, { out: on ? on.out : p ? p.out[e.k] : 0, ...h });
  }))), holes = own.flatMap((h) => [h, ...(h.holes ?? []).map((q) => inNiche(h, q))]); holes.forEach((h, i) => { h.id = i + 1; h.solid.tags = h.solid.tags.map((t) => t && { ...t, hole: h }); });
  const fields = plates.map((p) => { const s = { slot: SLOT[p.slot ?? 'trim'] }, face = p.N[0] * p.O[0] + p.N[2] * p.O[2]; return tagged([...p.solid.slice(0, -2).map((h) => [h, s]), [[...p.N, face], s], [[-p.N[0], 0, -p.N[2], p.out + 0.05 - face]]], { body: 91, core: s.slot }); });
  // Where stone or a field lies before the wall round a hole, the hole goes on through it; at the foot of a wall stone ends at the casing of a door, and there one sees the wall again.
  const front = holes.filter((h) => !h.inside).flatMap((h) => { const only = [...plinths.filter((p) => outAt(p, h) > 0).map((p) => p.solid), ...fields.filter((_, i) => plates[i].B === h.B && plates[i].e === h.e)]; return only.length ? [tagged([...h.solid.slice(0, -2).map((q) => [q, { slot: only[0].core }]), [[...h.N, h.face + 0.2]], [[...h.N.map((v) => -v), -h.face]]], { only })] : []; });
  const beside = holes.filter((h) => h.door && !h.inside).flatMap((h) => {
    const low = plinths.filter((p) => outAt(p, h) > 0 && p.to < h.y + h.h && p.to > h.y); if (!low.length) return [];
    const w = h.w / 2 + ((h.trim ?? sheet.trim ?? 'board') === 'board' ? 0.107 : 0.06), at = dot(h.X, h.O), c = h.B.inner[h.e.k][3], s = { slot: low[0].solid.core };
    return [tagged([[[...h.X, at + w], s], [[...h.X.map((v) => -v), w - at], s], [[0, 1, 0, Math.max(...low.map((p) => p.to)) + 0.5]], [[0, -1, 0, -h.y], s], [[...h.N, c + 0.12]], [[...h.N.map((v) => -v), -c], { wall: true, side: h.e, body: h.B.rank }]], { only: low.map((p) => p.solid) })];
  });
  const solids = [...bodies.flatMap((B) => B.solids), ...plinths.map((p) => p.solid), ...fields, ...things.flatMap(solidsOfThing).map((s) => Object.assign(s, { body: 92 }))];
  let faces = skin(solids, [...holes.map((h) => h.solid), ...front, ...beside], bodies.flatMap((B) => B.slopes));
  faces = faces.flatMap((f) => { if (!f.wall) return [f]; const out = []; let left = f; for (const [to, slot] of zonesOf(sheet, bodies[f.body], f.side)) { if (!left) break; const [a, b] = split(left.p, [0, 1, 0, to]); if (a) out.push({ ...left, p: a, slot: SLOT[slot] }); left = b && { ...left, p: b }; } return out; });
  faces = join(faces, (a, b) => a.slot === b.slot && a.side === b.side && a.top === b.top && a.hole === b.hole && a.along === b.along);
  // What lies on the slopes counts its courses from the eave.
  for (const f of faces) if (f.top) { const u = unit([f.n[2], 0, -f.n[0]]), v = [f.n[1] * u[2] - f.n[2] * u[1], f.n[2] * u[0] - f.n[0] * u[2], f.n[0] * u[1] - f.n[1] * u[0]], e = f.top; f.uv = [u, v, dot(v, [e[0] * e[3], e[1] * e[3], e[2] * e[3]]) - reach(bodies, e)]; }
  for (const f of faces) if (f.along) f.uv = f.along[2] === 1 && f.slot === SLOT.floor ? [[1, 0, 0], [0, 0, 1], 0] : [f.along, UP, 0];
  return { bodies, plinths, plates, holes, solids, faces };
}

/** How far from the plane's own zero its eave lies, up the slope. */
function reach(bodies, top) { for (const B of bodies) { const i = B.tops.indexOf(top); if (i < 0) continue; const e = B.edges[top.k], y = top.tip ? e.tip[0] : e.y, t = top.t, l = Math.hypot(1, t), v = [-e.n[0] / l, t / l, -e.n[1] / l], o = top.slice(0, 3).map((c) => c * top[3]); return dot(v, o) - dot(v, [e.p[0], y, e.p[1]]); } return 0; }
/**
 * Where the big faces are cut, so that their corners know the shade: all of one plane along the same lines, and only where the light between two lines is not what
 * lies between theirs. see(p, n) -> { sky, r, g, b } of a place at first hand; off: how far that may be.
 */
function shaded(faces, see, off) {
  const planes = new Map(), out = []; for (const f of faces) { if (f.hole) { out.push(f); continue; } const key = `${f.n.map((v) => Math.round(v * 500))},${Math.round(dot(f.n, f.p[0]) * 100)}`; if (planes.has(key)) planes.get(key).push(f); else planes.set(key, [f]); }
  for (const list of planes.values()) {
    const n = list[0].n, d = dot(n, list[0].p[0]), u = Math.abs(n[1]) > 0.95 ? [1, 0, 0] : unit([n[2], 0, -n[0]]), v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], P = list.map((f) => f.p.map((q) => [dot(u, q), dot(v, q)])), lines = [0, 1].map((k) => { const a = Math.min(...P.map((p) => Math.min(...p.map((q) => q[k])))), b = Math.max(...P.map((p) => Math.max(...p.map((q) => q[k])))), l = b - a, m = Math.min(24, Math.floor(l / 0.85)); return Array.from({ length: m + 2 }, (_, i) => Math.round((a + (l * i) / (m + 1)) * 1000) / 1000); });
    if (lines[0].length < 3 && lines[1].length < 3) { out.push(...list); continue; }
    const on = (x, y) => P.some((p) => p.every((q, i) => { const r = p[(i + 1) % p.length]; return (r[0] - q[0]) * (y - q[1]) - (r[1] - q[1]) * (x - q[0]) > -1e-4; })), at = lines[1].map((y) => lines[0].map((x) => { if (!on(x, y)) return null; const q = see([0, 1, 2].map((k) => u[k] * x + v[k] * y + n[k] * d), n); return [q.sky, (q.r + q.g + q.b) * 0.5]; }));
    const cuts = [0, 1].flatMap((k) => { const N = lines[k].length - 1, rows = k ? lines[0].map((_, i) => at.map((r) => r[i])) : at, keep = [], look = (i, j) => { let far = off, best = -1; for (let m = i + 1; m < j; m++) { const t = (lines[k][m] - lines[k][i]) / (lines[k][j] - lines[k][i]); for (const r of rows) if (r[i] && r[j] && r[m]) for (const c of [0, 1]) { const e = Math.abs(r[m][c] - r[i][c] * (1 - t) - r[j][c] * t); if (e > far) { far = e; best = m; } } } if (best > 0) { look(i, best); keep.push([...(k ? v : u), lines[k][best]]); look(best, j); } }; look(0, N); return keep; });
    out.push(...slice(list, cuts));
  }
  return out;
}
/**
 * kit: the parts (readKit); without them there are no doors, so without them there is no house.
 * sun: the way to it in the house's frame, for the light that comes back from what it falls on; without it there is none.
 * level: how near one stands (FINE, mesh.js); frame: of an earlier building of the same sheet.
 */
export function buildHouse(sheet, kit, { sun = null, level = 0, frame = frameOf(sheet) } = {}) {
  if (!kit) throw new Error('doorstep: a house needs its kit');
  const { bodies, plinths, plates, holes } = frame, M = new Mesh(level), things = sheet.things ?? [], floors = things.flatMap(solidsOfThing), solidsBut = (B) => plinths.filter((p) => p.B !== B).map((p) => p.solid);
  const xs = bodies.flatMap((B) => B.edges.map((e) => e.p[0])), zs = bodies.flatMap((B) => B.edges.map((e) => e.p[1])), hollow = [...holes.filter((h) => h.niche || h.shell).map((h) => h.solid), ...bodies.filter((B) => B.shell).map((B) => B.block.less)], open = createOpen(standing(sheet, bodies), COLOURS(sheet), hollow, [Math.min(...xs) - 0.5, Math.min(...zs) - 0.5, Math.max(...xs) + 0.5, Math.max(...zs) + 0.5], sun);

  // ---- the skin
  const lit = new Map(), lights = [], see = (m, n) => { // corners that meet in one place and look one way get one answer; lights: [corner, place, what of its light gets past its own mouldings]
    const way = (Math.round(n[0] * 100) + 128) * 65536 + (Math.round(n[1] * 100) + 128) * 256 + Math.round(n[2] * 100) + 128; let own = lit.get(way); if (!own) lit.set(way, (own = new Map())); const key = ((Math.round(m[0] * 1000) + 131072) * 262144 + Math.round(m[2] * 1000) + 131072) * 32768 + Math.round(m[1] * 1000) + 8192; let v = own.get(key); if (!v) own.set(key, (v = open.ask(m, n))); return v;
  }, faces = heal(shaded(frame.faces, see, 0.05));
  for (const f of faces) {
    const from = M.n, [p, idx] = fan(f.p), k = p.map((q) => { const m = [q[0] / 1000, q[1] / 1000, q[2] / 1000], i = f.uv ? M.corner(m, f.n, f.slot, dot(f.uv[0], m), dot(f.uv[1], m) - f.uv[2]) : M.corner(m, f.n, f.slot); lights.push([i, (f.hole ? open.about : see)(m, f.n)]); return i; });
    for (let i = 0; i < idx.length; i += 3) M.tri(k[idx[i]], k[idx[i + 1]], k[idx[i + 2]]); if (f.hole && !f.hole.niche && !f.hole.shell) M.inHole(from, f.hole, f.hole.arch === 'round');
  }
  const big = M.n; M.mark();

  // ---- what runs along the edges. A long board has corners where its light changes
  M.cuts = (a, b, n) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), N = Math.ceil(l / 0.7), v = Array.from({ length: N + 1 }, (_, i) => { const t = Math.min(1 - 0.1 / l, Math.max(0.1 / l, i / N)), q = open.about([0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t), n); return [q.sky, (q.r + q.g + q.b) * 0.5]; }), keep = [];
    const look = (i, j) => { let far = 0.055, at = -1; for (let k = i + 1; k < j; k++) { const t = (k - i) / (j - i), off = Math.max(...[0, 1].map((c) => Math.abs(v[k][c] - v[i][c] * (1 - t) - v[j][c] * t))); if (off > far) { far = off; at = k; } } if (at > 0) { look(i, at); keep.push(at / N); look(at, j); } }; look(0, N); return keep;
  };
  const bars = edgesOf(M, bodies, { gutter: sheet.gutter }), hung = [];
  for (const B of bodies) {
    if (B.open) continue; const mine = [...floors, ...solidsBut(B), ...[...holes, ...plates].filter((h) => h.B === B && !h.inside).map(mouth)], stone = plinths.filter((p) => p.B === B).map((p) => p.solid), others = (e, all) => [...rest(bodies, B, e, all), ...mine];
    for (const p of plinths) if (p.B === B && p.cap) for (const c of chains(B.edges, (e) => p.out[e.k] > 0, (k) => [p.ring[k][0], p.to, p.ring[k][1]])) for (const line of paths(c.p, c.closed, (i) => others(c.e[i]), [0, -0.01, 0])) sweep(M, line.closed ? line : longer(line, 0.012), UP, [[-0.035, 0], [-0.035, 0.03 + apart(B)], [-0.026, 0.038 + apart(B)], [0.02 + apart(B), 0.038 + apart(B)], [0.028 + apart(B), 0.03], [0.05, -(p.out.find(Boolean) ?? 0.05)]], SLOT[p.cap], { closed: !!line.closed, caps: [true, true], seat: [[0, -(p.out.find(Boolean) ?? 0.05)], [0, 0]] });
    courses(M, B, sheet, others); friezes(M, B, sheet, others, hung); boards(M, B, sheet, (e, all) => [...others(e, all), ...stone]);
  }

  // ---- holes and what is in them
  for (const h of holes) fill(M, h, sheet, kit); for (const p of plates) if (p.band) casing(M, { ...p, y: 0 }, 'band', SLOT[p.bandSlot ?? 'trim']);
  for (const t of things) thing(M, t, kit, bodies, (line) => paths(line, true, [...bodies.flatMap((B) => B.solids), ...plinths.map((p) => p.solid)], [0, -0.02, 0]));
  M.cuts = null; for (let i = big; i < M.n; i++) lights.push([i, M.asks[i] ? open.about(M.asks[i].p, M.asks[i].n) : open.about([M.at[i * 3], M.at[i * 3 + 1], M.at[i * 3 + 2]], [M.nor[i * 3], M.nor[i * 3 + 1], M.nor[i * 3 + 2]]), [M.eye[i * 4] / 255, M.eye[i * 4 + 1] / 255]]);
  M.apart(big); open.solve(); for (const [i, place, share] of lights) M.light(i, place.light, share);
  return { ...M.pack(), mesh: M, shade: packShade(shades(sheet, bodies, holes, bars)), bodies, faces };
}

const LAND = [0.105, 0.118, 0.078]; // a lawn with its walks and beds
/** What sends light on: the land, then every slot in its paint; a wall has windows and white wood in it. */
const COLOURS = (sheet) => { const of = (name) => linear((sheet.paints?.[name] ?? PAINTS[name])[1]), trim = of('trim'); return [LAND, ...SLOTS.map((name) => (['wall', 'second', 'gable', 'base'].includes(name) ? of(name).map((v, k) => 0.82 * v + 0.18 * trim[k]) : of(name)))]; };
/** What stands in the way of light round a house, and what each thing is made of above, beside and below, as numbers into COLOURS. */
function standing(sheet, bodies) {
  const c = (slot) => SLOTS.indexOf(slot) + 1, out = [], put = (s, top, side, low = side) => out.push({ s, top: c(top), side: c(side), low: c(low) });
  for (const B of bodies) { const wall = mainOf(sheet, B); put(B.block, 'roof', B.open ? 'trim' : wall, B.open ? 'ceiling' : wall); for (const s of B.eaves) put(s, 'roof', 'trim', s.tags.some((t) => t?.slot === SLOT.ceiling) ? 'ceiling' : 'soffit'); }
  for (const t of sheet.things ?? []) for (const [s, top, side] of inTheWay(t)) put(s, top, side); return out;
}
/** What throws shade on the house: walls without their niches, a tower's sides between its arches, roofs, floors, gutters, beams, columns. A solid, and what one sees in a pane of its sides and of its top. */
function shades(sheet, bodies, holes, bars) {
  const made = (slot, s, top = 'roof') => Object.assign(s.slice(), { slot: SLOT[slot], top: SLOT[top] }), out = [...bars], niches = holes.filter((h) => h.niche);
  for (const B of bodies) {
    const wall = mainOf(sheet, B); out.push(...B.eaves.map((s) => made('soffit', s))); if (B.open) { out.push(made('ceiling', B.block)); continue; }
    if (!B.shell) { out.push(...niches.reduce((l, n) => l.flatMap((s) => hollowed(s, n.solid)), [B.block]).map((s) => made(wall, s))); continue; }
    out.push(made('ceiling', [...B.inner, ...B.tops, [0, -1, 0, -B.soffit]]));
    for (const e of B.edges) if (e.eave) { let f = [{ ...wallOf(B, e) }]; for (const h of holes) if (h.B === B && h.e === e) f = f.flatMap((q) => splitOff(q, holeOf(B, e, { ...h, turn: 5 }).solid)); out.push(...slabsOf(f, B.shell).map((s) => made('inner', s))); }
  }
  for (const t of sheet.things ?? []) for (const [s, top, side] of inTheWay(t)) out.push(made(side, s, top));
  return out;
}
/** A flat piece without a hole, in convex pieces. */
function splitOff(f, hole) { const out = []; let left = f.p; for (const h of hole) { if (Math.abs(dot(h, f.n)) > 0.999) continue; const [a, b] = split(left, h); if (b) out.push({ ...f, p: b }); if (!(left = a)) return [f]; } return out; }

function fill(M, h, sheet, kit) {
  if (h.shell) { casing(M, { ...h, y: 0 }, h.trim ?? 'band'); return; } if (h.niche) { casing(M, h, h.trim ?? 'none'); return; } if (h.open) return;
  const deep = h.deep ?? 0.03; casing(M, h, h.trim ?? sheet.trim ?? 'board', SLOT[h.trimSlot ?? 'trim']); const from = M.n;
  if (h.door) kit.put(M, h.door, { at: h.at(0, 0, -deep), X: h.X, Z: h.N, W: h.w, H: h.h, id: h.id }); else windowIn(M, { ...h, deep }, h.id);
  M.inHole(from, h, h.arch === 'round');
  if (h.shutters) for (const s of [-1, 1]) kit.put(M, h.shutters === true ? 'shutter' : h.shutters, { at: h.at(s * (h.w / 2 + (h.shutterGap ?? 0.13) + (h.shutterW ?? 0.38) / 2), 0, 0), X: h.X, Z: h.N, W: h.shutterW ?? 0.38, H: h.h, id: h.id });
}

/** A hole as far as a board before the wall ends at it; beside a door it ends at the casing. */
function mouth(h) { const w = h.door ? 0.106 : 0; return [...h.solid.slice(0, -2).map((q) => [q[0], q[1], q[2], q[3] + w]), [...h.N, h.face + 0.3], h.solid.at(-1)]; }

/** Courses round the walls: a board between two stuffs, or a moulded belt of cast stone. */
function courses(M, B, sheet, others) {
  const all = new Map(); for (const e of B.edges) for (const c of merge(sheet, B, e).courses ?? []) { const key = `${c.y} ${c.kind}`; if (all.has(key)) all.get(key).on.add(e); else all.set(key, { c, on: new Set([e]) }); }
  for (const { c, on } of all.values()) {
    const g = c.out ?? 0, line = B.edges.map((e, k) => B.inner[k][3] + (on.has(e) ? g : 0)), h = c.h ?? 0.19;
    const profile = c.kind === 'belt' ? [[-h / 2, 0], [-h / 2, 0.022], [-h * 0.18, 0.034], [h * 0.05, 0.036], [h * 0.22, 0.062], [h * 0.4, 0.066], [h / 2, 0.055], [h / 2 + 0.02, 0]] : [[-h / 2, 0], [-h / 2, 0.0305], [h / 2, 0.0305], [h / 2, 0.0425], [h / 2 + 0.014, 0.0425], [h / 2 + 0.022, 0]];
    for (const l of chains(B.edges, (e) => on.has(e), (k) => { const q = cornerAt(B.edges, line, k); return [q[0], c.y, q[1]]; })) for (const p of paths(l.p, l.closed, (i) => others(l.e[i]), (i) => [l.e[i].n[0] * 0.01, 0, l.e[i].n[1] * 0.01])) sweep(M, p.closed ? p : longer(p, -0.002), UP, profile, SLOT[c.slot ?? 'trim'], { closed: !!p.closed, caps: [true, true] });
  }
}
/** How high a wall goes on side e: up to the boxed eave. */
const under = (e) => e.y - DROP;
/** The board under the eaves and along the gables. hung: those of the bodies before: where two meet in a corner the later one ends. */
function friezes(M, B, sheet, others, hung) {
  const mine = [], there = hung.slice();
  const tall = (e) => merge(sheet, B, e).frieze ?? 0, tops = B.edges.map((e) => { const f = tall(e) > 0 && wallOf(B, e); return f ? rim(f, e, B.foot) : null; }), whole = (e) => e.eave && tops[e.k]?.length === 2 && !!level(tops[e.k], e, under(e)); // under a level eave from corner to corner
  for (const y of new Set(B.edges.filter((e) => e.eave).map(under))) for (const c of chains(B.edges, (e) => whole(e) && under(e) === y, (k) => [B.corner[k][0], y, B.corner[k][1]])) { const h = tall(c.e[0]); for (const p of paths(c.p, c.closed, (i) => [...others(c.e[i]), ...there], (i) => [c.e[i].n[0] * 0.01, -0.05, c.e[i].n[1] * 0.01])) { for (let i = 0; i < p.length - (p.closed ? 0 : 1); i++) { const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[2] - a[2]); if (l > 0.02) mine.push(bar(a, b, [-(b[2] - a[2]) / l, 0, (b[0] - a[0]) / l], -0.01, 0.045, -h, 0.01)); } sweep(M, p.closed ? p : longer(p, -0.002), UP, [[-h, 0], [-h, 0.0255], [-0.03, 0.0255], [-0.022, 0.036], [0, 0.044]], SLOT.trim, { closed: !!p.closed, caps: [true, true], seat: [[0, 0]] }); } }
  hung.push(...mine);
  for (const e of B.edges) { const h = tall(e), path = tops[e.k]; if (whole(e) || !(path?.length > 1)) continue; for (const p of paths(path, false, others(e), [e.n[0] * 0.01, -0.05, e.n[1] * 0.01], 0.25)) sweep(M, p, e.N3, [[0.0255, 0], [0.0255, -h], [0, -h]], SLOT.trim, { caps: [false, false] }); }
}
/** Boards at the corners of walls of siding or shakes. */
function boards(M, B, sheet, others) {
  const { edges: E, N, corner: C } = B;
  for (const e of E) for (const end of [0, 1]) {
    const w = merge(sheet, B, e).boards ?? 0; if (!w) continue; const k = end ? (e.k + 1) % N : e.k, c = C[k], s = end ? -1 : 1, low = Math.max(B.foot, merge(sheet, B, e).from ?? 0), o = E[end ? (e.k + 1) % N : (e.k + N - 1) % N], turn = o.n[0] * e.d[0] + o.n[1] * e.d[1]; if ((end ? turn : -turn) < 0.3) continue;
    const mid = [c[0] + e.d[0] * s * w / 2, 0, c[1] + e.d[1] * s * w / 2], grown = end ? 0.021 : M.level ? 0.002 : 0.006, t = 0.0105; // one of the two covers the other's edge, which reaches a little into it
    const f = wallOf(B, e), at = f && rim(f, e, B.foot), high = at?.length > 1 ? Math.min(at[end ? 0 : at.length - 1][1], ...(o.eave ? [under(o)] : [])) : -1; if (high < low + 0.3) continue;
    for (const p of paths([[mid[0], low, mid[2]], [mid[0], high, mid[2]]], false, others(e, true), e.N3.map((v) => v * 0.012))) M.box([mid[0] + e.n[0] * t - e.d[0] * s * grown / 2, (p[0][1] + p[1][1]) / 2 + 0.003, mid[2] + e.n[1] * t - e.d[1] * s * grown / 2], [w / 2 + grown / 2, (p[1][1] - p[0][1]) / 2 - 0.003, t], SLOT.trim, { X: e.D3, Y: UP, Z: e.N3, edge: 0.004, hide: 'zyY', whole: true });
  }
}
