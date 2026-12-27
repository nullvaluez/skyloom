import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import { SAT_ROADS } from './fly-constants.js';
import { hexToRGB } from './toy-world/toy-palette.js';
import { FINISH_LANDMARKS_ON } from './finish-line.js';
import { deckStations } from './finish/landmarks/outlines.js';
import { boxChangedSince, groundChanges, worldBoxLonLat } from './terrain-ground-query.js';

/**
 * The shape of a real deck for every mapped bridge that is no landmark: what it is and why stands at components/fly/WpBridgeLayer.jsx, which
 * draws all of them as one; finish/pace/decks.js draws them road tile by road tile.
 */
const R = 6378137, RAD = 180 / Math.PI;
export const toLon = (x) => (x / R) * RAD;
export const toLat = (z) => (2 * Math.atan(Math.exp(-z / R)) - Math.PI / 2) * RAD;
const smooth = (t) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };

// Lean (measured first build at the Tokyo title stop: 1,904 chains, 260 k
// triangles, 19.4 MiB): every deck to 4 km, only decks of 10 m clearance or
// more beyond it to 7 km, piers every 50 m (90 m on high decks) only where the
// deck stands 4 m up, 36 bytes a vertex (no colour attribute: the surface code
// picks the colour), a vertex ceiling of 200 k at Ultra (7.2 MiB) and 100 k at
// High (3.6 MiB), filled nearest chunk first. A rebuild runs as a
// job, at most `frameMs` of a frame (one deck at a time: Tokyo's 695 decks
// cost 250 ms of ground samples in one frame before this), and the finished
// geometry replaces the old one in a single frame.
export const BRIDGE_DRAW = Object.freeze({ nearM: 4000, maxDistM: 7000, farMinClearM: 10, maxVerts: 200000, maxVertsHigh: 100000, grade: 0.06, parapetM: 1.0, minAboveM: 0.15, pierM: 50, pierHighM: 90, pierMinM: 4, frameMs: 1.5, glowLiftM: 0.3, hideNearM: 12 });

/** The flat road ribbon's look, per class code (SAT_ROADS.classes / colors). */
const GLOW = (() => {
  const w = [];
  for (const c of Object.values(SAT_ROADS.classes)) w[c.cls] = c.w;
  return { w, artery: hexToRGB(SAT_ROADS.colors.artery), street: hexToRGB(SAT_ROADS.colors.street) };
})();

/** The ball round both boxes of a tile, seen from its origin. */
function ballOf(boxes, low, high, ox, oz) {
  const [a, b] = boxes, x0 = Math.min(a[0], b[0]) - ox, x1 = Math.max(a[2], b[2]) - ox, z0 = Math.min(a[1], b[1]) - oz, z1 = Math.max(a[3], b[3]) - oz;
  return new Sphere(new Vector3((x0 + x1) / 2, (low + high) / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, high - low, z1 - z0) / 2);
}

/**
 * Build one merged deck geometry and one glow ribbon geometry from the ready
 * chunks' bridge chains; a generator that yields after each deck.
 * `side`: also write aRoadSide (the road material's R23 lane attribute).
 * `tile` (finish/pace/decks.js): `chunks` is one road tile, all of it whatever the distance, those that are seen from afar first (`tall`: how
 * much of each list that is), with the box of either part.
 */
export function* buildDecks(chunks, sample, ox, oz, kOf, px, pz, maxVerts, side, tile = false) {
  const P = [], N = [], D = [], I = [];
  const GP = [], GC = [], GA = [], GL = [], GI = [];
  const drawn = FINISH_LANDMARKS_ON && !tile ? deckStations() : []; // [x, z, reach] of every drawn deck station (absolute world)
  let held = 0, built = 0, piers = 0, maxZ = 0, minZ = 99, glowChains = 0;
  const heights = [], boxes = [0, 1].map(() => [Infinity, Infinity, -Infinity, -Infinity]), reachOut = (b, x, z, r) => { b[0] = Math.min(b[0], x - r); b[1] = Math.min(b[1], z - r); b[2] = Math.max(b[2], x + r); b[3] = Math.max(b[3], z + r); };
  let low = 0, high = 0, tall = null;
  const vtx = (x, y, z, nx, ny, nz, col, u, arc, surf) => {
    if (P.length === 0) low = high = y; else if (y < low) low = y; else if (y > high) high = y;
    P.push(x - ox, y, z - oz); N.push(nx, ny, nz); D.push(u, arc, surf);
    return P.length / 3 - 1;
  };
  const quadStrip = (a, b) => { // a, b: arrays of vertex ids along two rails
    for (let i = 0; i + 1 < a.length; i++) I.push(a[i], b[i], a[i + 1], a[i + 1], b[i], b[i + 1]);
  };
  for (const part of tile ? [1, 0] : [2]) { // 1: seen from afar, 0: from near only, 2: whoever is near enough now
  for (const ch of chunks) {
    const br = ch.bridges, pts = br.pts, cs = br.chains;
    for (let c = 0; c < cs.length; c += 10) {
      if (P.length / 3 + GP.length / 3 > maxVerts) break;
      const first = cs[c], n = cs[c + 1], widthM = cs[c + 2], clear = cs[c + 3], cls = cs[c + 4];
      const landA = cs[c + 5] > 0.5, landB = cs[c + 6] > 0.5;
      if (part < 2) { if ((clear >= BRIDGE_DRAW.farMinClearM ? 1 : 0) !== part) continue; } else {
        const mid = first + (n >> 1), k0 = kOf(ch.cz);
        const dm = Math.hypot(ch.cx + pts[mid * 2] - px, ch.cz + pts[mid * 2 + 1] - pz) / k0;
        if (dm > BRIDGE_DRAW.maxDistM || (dm > BRIDGE_DRAW.nearM && clear < BRIDGE_DRAW.farMinClearM)) continue;
      }
      const xs = new Float64Array(n), zs = new Float64Array(n), g = new Float64Array(n), arc = new Float64Array(n);
      let ok = true;
      for (let i = 0; i < n; i++) {
        xs[i] = ch.cx + pts[(first + i) * 2];
        zs[i] = ch.cz + pts[(first + i) * 2 + 1];
        const s = sample(xs[i], zs[i]);
        if (!s || !Number.isFinite(s.elev) || s.tileZ < 10) { ok = false; break; } // a coarse tile knows the mean height of half a state
        g[i] = s.elev; maxZ = Math.max(maxZ, s.tileZ); minZ = Math.min(minZ, s.tileZ);
        if (i) arc[i] = arc[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]);
      }
      if (!ok) { held++; yield; continue; }
      const k = kOf(zs[0]);
      const L = arc[n - 1] || 1, Ltrue = L / k;
      // round 2: a clearance per station (each OSM way's own, ramped between ways)
      const cl = br.clr ? (i) => br.clr[first + i] : () => clear;
      const rampOf = (c) => Math.min(c / BRIDGE_DRAW.grade, Ltrue * (landA && landB ? 0.45 : 0.9)) * k;
      const rampA = rampOf(cl(0)), rampB = rampOf(cl(n - 1));
      const gA = g[0], gB = g[n - 1];
      const y = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const t = arc[i] / L;
        const fa = landA ? smooth(arc[i] / Math.max(1e-3, rampA)) : 1;
        const fb = landB ? smooth((L - arc[i]) / Math.max(1e-3, rampB)) : 1;
        y[i] = Math.max(gA + (gB - gA) * t + cl(i) * fa * fb, g[i] + BRIDGE_DRAW.minAboveM);
      }
      heights.push(+(Math.max(...Array.from(y, (v, i) => v - Math.min(gA, gB))).toFixed(1)));
      // per-station side vector (miter, world units)
      const half = (widthM / 2) * k, thick = (clear > 3 ? 1.4 : 0.7), par = BRIDGE_DRAW.parapetM;
      const top = cls >= 8 ? [0.2, 0.18, 0.16] : [0.17, 0.17, 0.18];
      const side = [0.42, 0.41, 0.39], under = [0.28, 0.28, 0.27];
      const TL = [], TR = [], LT = [], LB = [], RT = [], RB = [], BL = [], BR = [];
      for (let i = 0; i < n; i++) {
        const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
        let dx = xs[i1] - xs[i0], dz = zs[i1] - zs[i0];
        const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const nx = -dz, nz = dx; // left
        const lx = xs[i] + nx * half, lz = zs[i] + nz * half, rx = xs[i] - nx * half, rz = zs[i] - nz * half;
        const a = arc[i] / k, surf = cls >= 8 ? 2 : 1;
        TL.push(vtx(lx, y[i], lz, 0, 1, 0, top, 0, a, surf));
        TR.push(vtx(rx, y[i], rz, 0, 1, 0, top, 1, a, surf));
        LT.push(vtx(lx, y[i] + par, lz, nx, 0, nz, side, 0, a, 0));
        LB.push(vtx(lx, y[i] - thick, lz, nx, 0, nz, side, 0, a, 0));
        void under;
        RT.push(vtx(rx, y[i] + par, rz, -nx, 0, -nz, side, 0, a, 0));
        RB.push(vtx(rx, y[i] - thick, rz, -nx, 0, -nz, side, 0, a, 0));
        BL.push(vtx(lx, y[i] - thick, lz, 0, -1, 0, under, 0, a, 3));
        BR.push(vtx(rx, y[i] - thick, rz, 0, -1, 0, under, 0, a, 3));
      }
      // The flat road's night ribbon, carried onto the deck top (same layout
      // as worker pushSatRoadQuads: four vertices a quad, a+n, a-n, b+n, b-n).
      const gcls = cs[c + 9];
      if (gcls > 0) {
        const hw = (Math.min(GLOW.w[gcls] ?? widthM, widthM) / 2) * k, col = gcls <= 3 ? GLOW.artery : GLOW.street;
        for (let i = 0; i + 1 < n; i++) {
          let dx = xs[i + 1] - xs[i], dz = zs[i + 1] - zs[i];
          const l = Math.hypot(dx, dz);
          if (l < 0.01) continue;
          dx /= l; dz /= l;
          const nx = -dz * hw, nz = dx * hw, b = GP.length / 3;
          const ya = y[i] + BRIDGE_DRAW.glowLiftM, yb = y[i + 1] + BRIDGE_DRAW.glowLiftM;
          GP.push(xs[i] + nx - ox, ya, zs[i] + nz - oz, xs[i] - nx - ox, ya, zs[i] - nz - oz, xs[i + 1] + nx - ox, yb, zs[i + 1] + nz - oz, xs[i + 1] - nx - ox, yb, zs[i + 1] - nz - oz);
          for (let q = 0; q < 4; q++) { GC.push(col[0], col[1], col[2]); GL.push(gcls); }
          const a0 = arc[i] / k, a1 = arc[i + 1] / k;
          GA.push(a0, a0, a1, a1);
          GI.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
        }
        glowChains++;
      }
      for (let i = 0; i < n; i++) { drawn.push(xs[i], zs[i], half); if (tile) reachOut(boxes[part], xs[i], zs[i], half); }
      quadStrip(TR, TL); // top, facing up
      quadStrip(LT, LB); // left side, facing out
      quadStrip(RB, RT); // right side
      quadStrip(BL, BR); // soffit, facing down
      // piers where the deck stands well above its ground
      const spacing = (clear > 15 ? BRIDGE_DRAW.pierHighM : BRIDGE_DRAW.pierM) * k;
      for (let s = spacing * 0.5; s < L - spacing * 0.25; s += spacing) {
        let i = 1;
        while (i < n - 1 && arc[i] < s) i++;
        const t = (s - arc[i - 1]) / Math.max(1e-6, arc[i] - arc[i - 1]);
        const qx = xs[i - 1] + (xs[i] - xs[i - 1]) * t, qz = zs[i - 1] + (zs[i] - zs[i - 1]) * t;
        const py = y[i - 1] + (y[i] - y[i - 1]) * t - thick, pg = g[i - 1] + (g[i] - g[i - 1]) * t;
        if (py - pg < BRIDGE_DRAW.pierMinM) continue;
        let dx = xs[i] - xs[i - 1], dz = zs[i] - zs[i - 1];
        const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const ax = dx * 1.6 * k, az = dz * 1.6 * k, bx = -dz * half * 0.55, bz = dx * half * 0.55;
        const corners = [[ax + bx, az + bz], [-ax + bx, -az + bz], [-ax - bx, -az - bz], [ax - bx, az - bz]];
        for (let f = 0; f < 4; f++) {
          const [x0, z0] = corners[f], [x1, z1] = corners[(f + 1) % 4];
          let fnx = (z1 - z0), fnz = -(x1 - x0);
          const fl = Math.hypot(fnx, fnz) || 1; fnx /= fl; fnz /= fl;
          const a = vtx(qx + x0, pg - 2, qz + z0, fnx, 0, fnz, under, 0, 0, 3), b = vtx(qx + x1, pg - 2, qz + z1, fnx, 0, fnz, under, 0, 0, 3);
          const c2 = vtx(qx + x1, py, qz + z1, fnx, 0, fnz, side, 0, 0, 3), d = vtx(qx + x0, py, qz + z0, fnx, 0, fnz, side, 0, 0, 3);
          I.push(a, c2, b, a, d, c2);
        }
        piers++;
      }
      built++;
      yield;
    }
  }
  // FINISH LANDMARKS: the mapped towers of suspension and cable bridges, which are no houses (landmarks/outlines.js):
  // a wide one stands on two legs with cross beams, a narrow one is a shaft.
  if (part) for (const ch of chunks) for (let t = 0, w = ch.bridges.towers; t < (w?.length ?? 0); t += 6) {
    const x = ch.cx + w[t], z = ch.cz + w[t + 1], k = kOf(z), [L, W, bearing, h] = w.slice(t + 2, t + 6);
    if (P.length / 3 > maxVerts || (!tile && Math.hypot(x - px, z - pz) / k > BRIDGE_DRAW.maxDistM)) continue;
    if (tile) reachOut(boxes[1], x, z, L * k);
    const s = sample(x, z);
    if (!s || !Number.isFinite(s.elev) || s.tileZ < 10) { held++; continue; }
    const y0 = s.elev - 4, y1 = s.elev + h, c = Math.cos(bearing) * k, d = Math.sin(bearing) * k, legs = L > 11 && L > 1.7 * W;
    const block = (u0, u1, v, lo, hi, taper) => { // u along the outline, v half its width
      const at = (u, q, y, f) => [x + (((u0 + u1) / 2 + (u - (u0 + u1) / 2) * f) * c - q * f * d), y, z + (((u0 + u1) / 2 + (u - (u0 + u1) / 2) * f) * d + q * f * c)], ring = [[u0, -v], [u1, -v], [u1, v], [u0, v]];
      for (let i = 0; i < 4; i++) {
        const [a, b] = [ring[i], ring[(i + 1) % 4]], n = [(b[1] - a[1]) * c + (b[0] - a[0]) * d, -(b[0] - a[0]) * c + (b[1] - a[1]) * d], l = Math.hypot(...n) || 1, ids = [at(...a, lo, 1), at(...b, lo, 1), at(...b, hi, taper), at(...a, hi, taper)].map((p) => vtx(...p, n[0] / l, 0, n[1] / l, null, 0, 0, 0));
        I.push(ids[0], ids[2], ids[1], ids[0], ids[3], ids[2]);
      }
      const top = ring.map((p) => vtx(...at(...p, hi, taper), 0, 1, 0, null, 0, 0, 0)), low = ring.map((p) => vtx(...at(...p, lo, 1), 0, -1, 0, null, 0, 0, 0));
      I.push(top[0], top[2], top[1], top[0], top[3], top[2], low[0], low[1], low[2], low[0], low[2], low[3]);
    };
    if (legs) { const g = Math.min(6, 0.2 * L); for (const e of [-1, 1]) block(e < 0 ? -L / 2 : L / 2 - g, e < 0 ? -L / 2 + g : L / 2, W / 2, y0, y1, 0.8); for (const f of [0.94, 0.66, 0.3]) block(-L / 2 + g / 2, L / 2 - g / 2, W * 0.36, s.elev + h * f - 1.6, s.elev + h * f + 1.6, 1); } else block(-L / 2, L / 2, W / 2, y0, y1, 0.7);
    built++;
    yield;
  }
  if (part === 1) tall = { index: I.length, glow: GI.length, drawn: drawn.length, verts: (P.length + GP.length) / 3 };
  }
  if (!I.length) return { geometry: null, glow: null, drawn, tall, boxes, verts: (P.length + GP.length) / 3, held, built, piers, heights, maxZ, minZ, glowChains };
  const geometry = new BufferGeometry();
  // Each of these copies takes milliseconds over a city: one a frame.
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); yield;
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(N), 3)); yield;
  geometry.setAttribute('aDeck', new BufferAttribute(new Float32Array(D), 3)); yield;
  geometry.setIndex(P.length / 3 > 65535 ? new BufferAttribute(new Uint32Array(I), 1) : new BufferAttribute(new Uint16Array(I), 1));
  if (tile) geometry.boundingSphere = ballOf(boxes, low, high, ox, oz); else geometry.computeBoundingSphere();
  let glow = null;
  yield;
  if (GI.length) {
    glow = new BufferGeometry();
    glow.setAttribute('position', new BufferAttribute(new Float32Array(GP), 3));
    glow.setAttribute('color', new BufferAttribute(new Float32Array(GC), 3));
    glow.setAttribute('aRoadArc', new BufferAttribute(new Float32Array(GA), 1));
    glow.setAttribute('aRoadCls', new BufferAttribute(new Float32Array(GL), 1));
    if (side) {
      const sd = new Float32Array(GL.length);
      for (let i = 0; i < sd.length; i++) sd[i] = i & 1 ? -1 : 1;
      glow.setAttribute('aRoadSide', new BufferAttribute(sd, 1));
    }
    glow.setIndex(GP.length / 3 > 65535 ? new BufferAttribute(new Uint32Array(GI), 1) : new BufferAttribute(new Uint16Array(GI), 1));
    if (tile) glow.boundingSphere = geometry.boundingSphere.clone(); else glow.computeBoundingSphere();
  }
  return { geometry, glow, drawn, tall, boxes, verts: (P.length + GP.length) / 3, held, built, piers, heights, maxZ, minZ, glowChains };
}

/**
 * Hide the flat glow ribbon of every bridge way a drawn deck carries, and show
 * it again where no deck is drawn: blank (or restore) its index range in the
 * road chunk's own index buffer. `hash` is the drawn deck stations, or null.
 */
export function applyRibbonHide(engine, hash, cell) {
  let hidden = 0, shown = 0;
  const under = hash && ((x, z) => {
    const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const list = hash.get((gx + a) * 73856093 + (gz + b) * 19349663);
      if (list) for (let i = 0; i < list.length; i += 3) if ((list[i] - x) ** 2 + (list[i + 1] - z) ** 2 <= list[i + 2] * list[i + 2]) return true;
    }
    return false;
  });
  for (const ch of engine.chunks.values()) { const n = hideRibbons(ch, under); hidden += n; shown += ch.state === 'ready' && ch.mesh ? (ch.bridges?.ribbon?.length ?? 0) / 8 - n : 0; }
  return { hidden, shown };
}

/** The same for one road tile: under(x, z) says whether a drawn deck carries that spot; null: none does. How many are hidden now. */
export function hideRibbons(ch, under) {
  let hidden = 0;
    const rib = ch.bridges?.ribbon, mesh = ch.mesh;
    if (ch.state !== 'ready' || !rib || !mesh) return 0;
    const idx = mesh.geometry.index;
    if (ch._wpRibMesh !== mesh) {
      // a new mesh carries a pristine index: remember the ranges once
      ch._wpRibMesh = mesh;
      ch._wpRibSave = [];
      ch._wpRibHid = new Uint8Array(rib.length / 8);
      for (let r = 0; r < rib.length; r += 8) ch._wpRibSave.push(idx.array.slice(rib[r], rib[r] + rib[r + 1]));
    }
    let dirty = false;
    // (three clears the update ranges itself after the upload)
    for (let r = 0, row = 0; r < rib.length; r += 8, row++) {
      let hide = !!under;
      for (let p = 0; p < 3 && hide; p++) hide = under(ch.cx + rib[r + 2 + p * 2], ch.cz + rib[r + 3 + p * 2]);
      if (hide) hidden++;
      if ((hide ? 1 : 0) === ch._wpRibHid[row]) continue;
      ch._wpRibHid[row] = hide ? 1 : 0;
      const a = idx.array, o = rib[r], save = ch._wpRibSave[row];
      if (hide) a.fill(0, o, o + save.length); else a.set(save, o);
      idx.addUpdateRange(o, save.length);
      dirty = true;
    }
    if (dirty) idx.needsUpdate = true;
  return hidden;
}

/** Has the drawn ground under these road tiles (z13) changed since an epoch of the change log? */
export const HALF_TILE = (Math.PI * R) / 2 ** 13;
export const groundMoved = (chunks, epoch) => !groundChanges.live() || chunks.some((c) => boxChangedSince(groundChanges, epoch, worldBoxLonLat(c.cx - HALF_TILE, c.cz - HALF_TILE, c.cx + HALF_TILE, c.cz + HALF_TILE)));
