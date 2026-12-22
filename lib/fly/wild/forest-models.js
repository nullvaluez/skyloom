/**
 * WILD EARTH B (FOREST): the tree models, grown in code from a seed.
 *
 * Every form is a trunk, a few branches and foliage cards cut from the
 * first-party spray atlas (public/materials/wild-forest-v1, built by
 * scripts/wild/build-foliage-atlas.py). Two levels: 0 for the first hundred
 * metres, 1 for the rest of the model ring and the sun's shadow. The impostors
 * are baked from level 0 (forest-bake.js), so both show the same tree.
 *
 * Unit frame: base at y = 0, top at y = 1, crown radius 1 in x and z. Normals
 * are in true proportions. aCard = (foliage 1 / bark 0, occlusion, sway).
 */
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { FORMS, OAK, OAK2, BEECH, BIRCH, SPRUCE, FIR, PINE, CYPRESS, EMERGENT, RAIN, PALM, GUM, BARE, SNAG, SHRUB, SCRUB, STAND_BROAD, STAND_CONIFER, STAND_TROPIC, STAND_BARE } from './forest-species.js';

// Atlas cells as [u0, v0, u1, v1], v up, trimmed to what each spray fills.
const cell = (c, x0 = 0, x1 = 1, y0 = 0, y1 = 1) => { const cx = c % 4, cy = 1 - (c >> 2); return [(cx + x0) / 4, (cy + y0) / 2, (cx + x1) / 4, (cy + y1) / 2]; };
const LEAF = cell(0, .06, .98, .09, .95), FINE = cell(1, .03, .97, .08, .95), SPRAY = cell(2, .24, .80, 0, .97), TUFT = cell(3, .04, .80, .1, .78);
const TROPIC = cell(4, 0, .98, .10, .86), FROND = cell(5, .29, .73, .0, .98), TWIGS = cell(6, 0, 1, 0, 1), BARK = cell(7, .01, .49, 0, 1), FERN = cell(7, .51, .99, 0, .9);

/** How far a crown's outermost card corners reach, in crown radii. */
export const MODEL_REACH = 1.22;
const UP = new Vector3(0, 1, 0);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

class Tree {
  constructor(seed, r, h) { this.R = r; this.H = h; this.rand = rng(seed); this.p = []; this.n = []; this.uv = []; this.a = []; this.i = []; }
  rnd(a, b) { return a + (b - a) * this.rand(); }
  dir(k = 1) { const z = this.rnd(-1, 1), t = this.rnd(0, Math.PI * 2), s = Math.sqrt(1 - z * z); return new Vector3(s * Math.cos(t), z, s * Math.sin(t)).multiplyScalar(k); }
  vert(p, n, u, v, leaf, ao, sway) { this.p.push(p.x / this.R, p.y / this.H, p.z / this.R); this.n.push(n.x, n.y, n.z); this.uv.push(u, v); this.a.push(leaf, ao, sway); return this.p.length / 3 - 1; }
  /** A tapered limb. */
  limb(a, b, r0, r1, sides, ao0 = 1, ao1 = 1, caps = 1) {
    const d = b.clone().sub(a), L = d.length(); if (L < 1e-3) return; d.normalize();
    const u = Math.abs(d.y) > .9 ? new Vector3(1, 0, 0) : UP.clone(), s = new Vector3().crossVectors(d, u).normalize(), t = new Vector3().crossVectors(s, d), base = this.p.length / 3;
    for (const [c, r, v, ao] of [[a, r0, 0, ao0], [b, r1, Math.min(.98, L / (r0 * 14)), ao1]]) for (let i = 0; i <= sides; i++) {
      const q = i / sides * Math.PI * 2, n = s.clone().multiplyScalar(Math.cos(q)).addScaledVector(t, Math.sin(q));
      this.vert(c.clone().addScaledVector(n, r), n, BARK[0] + (BARK[2] - BARK[0]) * i / sides, BARK[1] + (BARK[3] - BARK[1]) * v, 0, ao, c.y / this.H * .3);
    }
    for (let i = 0; i < sides; i++) this.i.push(base + i, base + i + sides + 1, base + i + 1, base + i + 1, base + i + sides + 1, base + i + sides + 2);
    void caps;
  }
  /** One foliage card: grows from `at` along g, faces f; normals bulge around `heart`. */
  card(at, g, f, w, l, uv, heart, ao, bend = 0, roundness = .8) {
    const G = g.clone().normalize(), S = new Vector3().crossVectors(G, f).normalize(), F = new Vector3().crossVectors(S, G), rows = bend ? 2 : 1, base = this.p.length / 3;
    for (let j = 0; j <= rows; j++) for (const sx of [-1, 1]) {
      const t = j / rows, p = at.clone().addScaledVector(G, l * t).addScaledVector(S, sx * w / 2); p.y -= bend * l * t * t;
      const n = p.clone().sub(heart).normalize().multiplyScalar(roundness).addScaledVector(F, 1 - roundness).normalize();
      this.vert(p, n, sx < 0 ? uv[0] : uv[2], uv[1] + (uv[3] - uv[1]) * t, 1, typeof ao === 'function' ? ao(p) : ao, .35 + .65 * t);
    }
    for (let j = 0; j < rows; j++) { const b = base + j * 2; this.i.push(b, b + 1, b + 3, b, b + 3, b + 2); }
  }
  /** A clump of cards wrapped round a lobe of the crown. */
  lobe(c, r, cards, size, uv, shade, squash = .85, droop = 0) {
    const ga = Math.PI * (3 - Math.sqrt(5)), ph = this.rnd(0, 6.28);
    for (let i = 0; i < cards; i++) {
      const y = 1 - (i + .5) / cards * 1.72, q = Math.sqrt(Math.max(0, 1 - y * y)), a = ph + i * ga, o = new Vector3(q * Math.cos(a), y, q * Math.sin(a));
      const f = o.clone().add(this.dir(.80)).normalize(), g = UP.clone().multiplyScalar(.55).addScaledVector(o, .25).add(this.dir(.75));
      g.addScaledVector(f, -g.dot(f)); if (g.lengthSq() < .02) g.set(1, 0, 0);
      const s = size * this.rnd(.82, 1.18), at = c.clone().add(new Vector3(o.x, o.y * squash, o.z).multiplyScalar(r * this.rnd(.58, .92))).addScaledVector(g.normalize(), -s * .5);
      const tone = this.rnd(.80, 1.14); // one spray in more light than its neighbour
      this.card(at, g, f, s, s * 1.02, uv, c.clone().addScaledVector(UP, -r * .35), (p) => shade(p) * tone, droop);
    }
  }
  /** Fit the grown tree to the unit frame: top at 1, foliage corners at MODEL_REACH. */
  geometry(fit = true) {
    if (fit) {
      let top = 0, far = 0;
      for (let i = 0; i < this.p.length; i += 3) { top = Math.max(top, this.p[i + 1]); far = Math.max(far, Math.hypot(this.p[i], this.p[i + 2])); }
      const kx = MODEL_REACH / far, ky = 1 / top;
      for (let i = 0; i < this.p.length; i += 3) { this.p[i] *= kx; this.p[i + 1] *= ky; this.p[i + 2] *= kx; }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2)); g.setAttribute('aCard', new BufferAttribute(new Float32Array(this.a), 3));
    g.setIndex(this.i); return g;
  }
}

/** Broad crowns: lobes over an ellipsoid, from `lo` (share of the height) up. */
function broad(t, lod, { lo = .20, lobes = 8, cards = 10, size = .62, uv = LEAF, top = .93, spread = .56, lobeR = .52, trunk = .020, lean = .05, limbs = 6, inner = 6, flat = .85 }) {
  const { R, H } = t, y0 = H * lo, mid = (H * top + y0) / 2, half = (H * top - y0) / 2, heart = new Vector3(0, mid, 0), axis = new Vector3(t.rnd(-lean, lean) * H, 0, t.rnd(-lean, lean) * H);
  const shade = (p) => { const d = Math.hypot((p.x - axis.x) / R, (p.y - mid) / half * .92, (p.z - axis.z) / R); return (.36 + .64 * ss(.28, .95, d)) * (.60 + .40 * ss(y0 - half * .2, mid + half * .45, p.y)); };
  const tops = [], n = lobes;
  for (let i = 0; i < n; i++) {
    const cap = i === 0, ring = (i - 1) / (n - 1), lowRow = ring > .55, a = i * 2.39996 + t.rnd(-.35, .35);
    const rr = cap ? t.rnd(0, .12) : (lowRow ? spread * t.rnd(.92, 1.08) : spread * t.rnd(.72, 1)), yy = cap ? mid + half * .52 : lowRow ? mid - half * t.rnd(.30, .52) : mid + half * t.rnd(-.05, .34);
    const c = new Vector3(Math.cos(a) * rr * R + axis.x, yy, Math.sin(a) * rr * R + axis.z), r = R * lobeR * t.rnd(.86, 1.14);
    tops.push(c); t.lobe(c, r, lod ? Math.max(3, Math.round(cards * .30)) : cards, R * size * (lod ? 1.72 : 1), uv, shade, flat * Math.min(1.5, half / R), lod ? 0 : .24);
  }
  if (!lod) for (let i = 0; i < inner; i++) { const a = i * 2.1, g = new Vector3(Math.cos(a), .5, Math.sin(a)); t.card(heart.clone().addScaledVector(axis, .8).add(new Vector3(0, -half * .3, 0)), g, new Vector3(-Math.sin(a), .4, Math.cos(a)), R * .9, R * 1.0, uv, heart, .34); }
  const fork = new Vector3(axis.x * .6, y0 + half * .35, axis.z * .6), r0 = H * trunk;
  t.limb(new Vector3(0, -H * .04, 0), new Vector3(axis.x * .25, H * lo * .5, axis.z * .25), r0 * 1.25, r0 * .86, lod ? 4 : 7, .55, .8);
  t.limb(new Vector3(axis.x * .25, H * lo * .5, axis.z * .25), fork, r0 * .86, r0 * .55, lod ? 4 : 6, .8, .4);
  if (!lod) for (let i = 0; i < Math.min(limbs, n - 1); i++) t.limb(fork.clone().addScaledVector(UP, -half * t.rnd(.05, .4)), tops[i + 1].clone().lerp(fork, .15), r0 * .40, r0 * .13, 3, .5, .32);
}

/** Whorled conifers: tiers of drooping sprays, each tier a ragged skirt over the one below. */
function tiered(t, lod, { lo = .07, tiers = 16, each = 6, droop = .80, width = .74, uv = SPRAY, pow = .78, trunk = .011, rag = .24 }) {
  const { R, H } = t, N = lod ? Math.round(tiers * .72) : tiers, E = lod ? each - 2 : each;
  for (let k = 0; k < N; k++) {
    const f = 1 - Math.pow(1 - (k + .3) / N, 1.12), y = H * (lo + .06 + (.955 - lo) * f), reach = R * (Math.pow(1 - f, pow) * .92 + .13) * (1 + t.rnd(-rag, rag) * .6), ph = t.rnd(0, 6.28), fall = (droop * t.rnd(.8, 1.2) + .35 * f) * (lod ? 1.25 : 1);
    for (let i = 0; i < E; i++) {
      const a = ph + (i + t.rnd(-.25, .25)) / E * Math.PI * 2, o = new Vector3(Math.cos(a), 0, Math.sin(a)), across = reach * t.rnd(.80, 1.16) * 1.12, L = Math.max(across, H * .92 / N * 1.45);
      const g = o.clone().addScaledVector(UP, -fall), side = new Vector3(-o.z, 0, o.x), face = o.clone().multiplyScalar(fall + .22).addScaledVector(UP, 1).addScaledVector(side, t.rnd(-.55, .55));
      const at = new Vector3(0, y + H * .02, 0).addScaledVector(o, -L * .04), heart = new Vector3(0, y - reach * .9, 0);
      const shade = (p) => { const d = Math.hypot(p.x, p.z) / reach; return (.40 + .60 * ss(.05, .85, d)) * (.72 + .28 * f); };
      t.card(at, g, face, across * width * (lod ? 1.75 : 1.1) + R * .10, L, uv, heart, shade, fall * .30, .66);
    }
  }
  const spire = lod ? 2 : 3; // crossed uprights close the leader
  for (let i = 0; i < spire; i++) { const a = i / spire * Math.PI + .3; t.card(new Vector3(0, H * .85, 0), UP, new Vector3(Math.cos(a), .15, Math.sin(a)), R * .52, H * .205, uv, new Vector3(0, H * .74, 0), .95, 0, .6); }
  t.limb(new Vector3(0, -H * .03, 0), new Vector3(0, H * .5, 0), H * trunk * 1.25, H * trunk * .66, lod ? 4 : 6, .5, .34);
  if (!lod) t.limb(new Vector3(0, H * .5, 0), new Vector3(0, H * .96, 0), H * trunk * .66, H * trunk * .12, 4, .34, .5);
}

function pine(t, lod) {
  const { R, H } = t, lobes = lod ? 8 : 12, r0 = H * .013, bend = new Vector3(t.rnd(-.04, .04) * H, 0, t.rnd(-.04, .04) * H), at = (y) => new Vector3(bend.x * (y / H) ** 2, y, bend.z * (y / H) ** 2);
  for (let i = 0; i < lobes; i++) {
    const f = i / (lobes - 1), y = H * (.34 + .59 * f), a = i * 2.39996 + t.rnd(-.3, .3), rr = R * (.62 - .52 * f ** 1.4) * t.rnd(.8, 1.15), c = at(y).add(new Vector3(Math.cos(a) * rr, 0, Math.sin(a) * rr)), r = R * (.52 - .14 * f);
    const shade = (p) => (.42 + .58 * ss(c.y - r * .6, c.y + r * .5, p.y)) * (.68 + .32 * f);
    t.lobe(c, r, lod ? 4 : 10, R * (lod ? .86 : .52), TUFT, shade, .55, lod ? 0 : .2);
    if (!lod) t.limb(at(y - H * .03), c, r0 * .42, r0 * .16, 3, .6, .45);
  }
  t.limb(new Vector3(0, -H * .03, 0), at(H * .45), r0 * 1.2, r0 * .8, lod ? 4 : 7, .7, .75); t.limb(at(H * .45), at(H * .93), r0 * .8, r0 * .2, lod ? 3 : 5, .6, .5);
}

function palm(t, lod) {
  const { R, H } = t, r0 = H * .017, bend = t.rnd(.02, .08) * H, top = new Vector3(bend, H * .80, 0), mid = new Vector3(bend * .28, H * .42, 0), n = lod ? 9 : 15;
  t.limb(new Vector3(0, -H * .03, 0), mid, r0 * 1.35, r0, lod ? 4 : 7, .8, .9); t.limb(mid, top, r0, r0 * .8, lod ? 4 : 7, .9, .5);
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, e = 1 - i / n * 1.35, o = new Vector3(Math.cos(a), 0, Math.sin(a)), g = o.clone().multiplyScalar(1).addScaledVector(UP, .25 + .85 * e), f = UP.clone().addScaledVector(o, -.4);
    t.card(top.clone().addScaledVector(UP, H * .005), g, f, R * (lod ? .62 : .46), R * 1.12, FROND, top.clone().addScaledVector(UP, -R * .9), .58 + .42 * ss(-.3, .8, e), .55 + .35 * (1 - e) * .6, .75);
  }
}

function bare(t, lod, { dead = false } = {}) {
  const { R, H } = t, r0 = H * (dead ? .017 : .022), tips = [];
  const grow = (p, d, L, r, depth) => {
    const q = p.clone().addScaledVector(d, L); t.limb(p, q, r, r * .62, depth ? 3 : lod ? 4 : 6, 1 - depth * .1, .9 - depth * .1);
    if (depth >= (lod ? 1 : 2)) { tips.push([q, d]); return; }
    const kids = dead ? 2 : depth ? 3 : lod ? 4 : 5, ph = t.rnd(0, 6.28);
    for (let i = 0; i < kids; i++) {
      const a = ph + i / kids * 6.283 + t.rnd(-.3, .3), o = new Vector3(Math.cos(a), 0, Math.sin(a)), nd = d.clone().multiplyScalar(dead ? .5 : .85).addScaledVector(o, dead ? 1 : t.rnd(.55, 1.15)).normalize();
      grow(dead ? p.clone().lerp(q, t.rnd(.45, 1)) : q, nd, L * (dead ? t.rnd(.18, .34) : t.rnd(.72, 1.05)), r * .5, depth + 1);
    }
  };
  if (dead) { const top = new Vector3(t.rnd(-.03, .03) * H, H * .97, 0); t.limb(new Vector3(0, -H * .03, 0), top, r0 * 1.2, r0 * .16, lod ? 4 : 6, .8, 1);
    for (let i = 0; i < (lod ? 5 : 11); i++) { const y = H * t.rnd(.3, .9), a = i * 2.4, L = R * t.rnd(.5, 1.1) * (1.15 - y / H); const p = new Vector3(top.x * y / H, y, 0); t.limb(p, p.clone().add(new Vector3(Math.cos(a) * L, L * t.rnd(-.25, .3), Math.sin(a) * L)), r0 * .3, r0 * .08, 3); if (!lod && i % 3 === 0) t.card(p, new Vector3(Math.cos(a), .3, Math.sin(a)), UP, R * .7, R * .9, TWIGS, new Vector3(0, y - R, 0), .8); }
    return; }
  grow(new Vector3(0, -H * .03, 0), new Vector3(t.rnd(-.05, .05), 1, t.rnd(-.05, .05)).normalize(), H * .25, r0 * 1.05, 0);
  const heart = new Vector3(0, H * .42, 0);
  for (const [q, d] of tips) for (let i = 0; i < (lod ? 3 : 5); i++) {
    const g = d.clone().addScaledVector(UP, .35).add(t.dir(lod ? .55 : .85)).normalize(), f = t.dir(1); f.addScaledVector(g, -f.dot(g)); const L = R * (lod ? 1.25 : .92) * t.rnd(.8, 1.2);
    t.card(q.clone().addScaledVector(d, -R * t.rnd(.05, .45)), g, f, L * .95, L, TWIGS, heart, (p) => .55 + .45 * ss(H * .35, H * .85, p.y), 0, .6);
  }
}

function shrub(t, lod, uv, cards, size) {
  const { R, H } = t, c = new Vector3(0, H * .30, 0), shade = (p) => .42 + .58 * ss(0, H * .85, p.y);
  t.lobe(c, Math.min(R, H) * .78, lod ? Math.ceil(cards / 2.4) : cards, R * size * (lod ? 1.4 : 1), uv, shade, H / R);
}

const RECIPES = {
  [OAK]: (t, l) => broad(t, l, { lobes: 11, cards: 13, size: .50 }),
  [OAK2]: (t, l) => broad(t, l, { lobes: 9, cards: 14, lo: .16, spread: .66, lobeR: .47, lean: .07, top: .92, size: .50 }),
  [BEECH]: (t, l) => broad(t, l, { lobes: 12, cards: 12, lo: .17, spread: .46, lobeR: .54, top: .94, size: .54 }),
  [BIRCH]: (t, l) => broad(t, l, { lobes: 10, cards: 13, lo: .18, spread: .44, lobeR: .52, uv: FINE, size: .58, trunk: .010, top: .94, inner: 3 }),
  [SPRUCE]: (t, l) => tiered(t, l, {}),
  [FIR]: (t, l) => tiered(t, l, { tiers: 14, each: 7, droop: .52, width: .78, pow: .62, rag: .34, lo: .11 }),
  [PINE]: pine,
  [CYPRESS]: (t, l) => broad(t, l, { lobes: 8, cards: 7, lo: .06, spread: .16, lobeR: .82, uv: TUFT, size: .95, trunk: .012, limbs: 0, top: .97, inner: 0 }),
  [EMERGENT]: (t, l) => broad(t, l, { lobes: 12, cards: 11, lo: .52, spread: .68, lobeR: .40, uv: TROPIC, size: .40, trunk: .015, top: .95, flat: .9, limbs: 9 }),
  [RAIN]: (t, l) => broad(t, l, { lobes: 11, cards: 12, lo: .22, spread: .56, lobeR: .50, uv: TROPIC, size: .47, trunk: .015, top: .94 }),
  [PALM]: palm,
  [GUM]: (t, l) => broad(t, l, { lobes: 10, cards: 13, lo: .30, spread: .62, lobeR: .42, uv: FINE, size: .48, trunk: .013, lean: .08, top: .93, inner: 2, limbs: 8 }),
  [BARE]: (t, l) => bare(t, l), [SNAG]: (t, l) => bare(t, l, { dead: true }),
  [SHRUB]: (t, l) => shrub(t, l, FINE, 15, .92), [SCRUB]: (t, l) => shrub(t, l, FERN, 11, .95),
};
/** Crowns of a stand: where each stands in the unit disc, and what it is. */
const STANDS = { [STAND_BROAD]: [OAK, BEECH, OAK2, BIRCH, BEECH, OAK], [STAND_CONIFER]: [SPRUCE, FIR, PINE, SPRUCE, FIR, SPRUCE], [STAND_TROPIC]: [RAIN, EMERGENT, RAIN, RAIN, PALM, RAIN], [STAND_BARE]: [BARE, BARE, SPRUCE, BARE, BARE, BARE] };

export function buildTreeModel(form, lod = 0) {
  const F = FORMS[form];
  if (STANDS[form]) {
    const mix = STANDS[form], rand = rng(911 + form), count = form === STAND_CONIFER ? 14 : 9, parts = [];
    for (let i = 0; i < count; i++) {
      const q = Math.sqrt((i + .35) / count) * .84, a = i * 2.39996 + rand() * .9, T = FORMS[mix[i % mix.length]], k = .76 + rand() * .46;
      parts.push({ g: buildTreeModel(mix[i % mix.length], 1), x: Math.cos(a) * q * F.r, z: Math.sin(a) * q * F.r, r: T.r * k, h: Math.min(F.h, T.h * k), yaw: rand() * 6.28 });
    }
    const t = new Tree(1, F.r, F.h);
    for (const { g, x, z, r, h, yaw } of parts) {
      const b = t.p.length / 3, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, A = g.attributes.aCard, c = Math.cos(yaw), s = Math.sin(yaw);
      for (let i = 0; i < P.count; i++) {
        const px = P.getX(i) * r, pz = P.getZ(i) * r, y = P.getY(i) * h;
        t.vert(new Vector3(px * c + pz * s + x, y, -px * s + pz * c + z), new Vector3(N.getX(i) * c + N.getZ(i) * s, N.getY(i) + .45, -N.getX(i) * s + N.getZ(i) * c).normalize(), U.getX(i), U.getY(i), A.getX(i), A.getY(i) * (.62 + .38 * ss(.1, .7, y / F.h)), A.getZ(i));
      }
      for (const q of g.index.array) t.i.push(q + b);
      g.dispose();
    }
    return t.geometry(false);
  }
  const t = new Tree(7717 + form * 131, F.r, F.h);
  RECIPES[form](t, lod); return t.geometry();
}
