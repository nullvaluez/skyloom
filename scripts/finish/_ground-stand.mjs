/** The page of ground-stand.cjs, on top of _doorstep-stand.mjs: a street of our own as the workers would hand it over, painted by the game's painters, and the sheet of lib/fly/finish/foot/ground/ over it. Runs in the browser. */
import { BufferAttribute, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, MeshStandardMaterial, PlaneGeometry, Vector3 } from 'three';
import { GroundCanvas, KitGeometry } from '/lib/fly/finish/land/canvas.js';
import { CELLS, POLY, SHARE, STRIP, UNIT, packCells } from '/lib/fly/finish/land/kit-format.js';
import { regionAt } from '/lib/fly/finish/land/region.js';
import { HomePaint } from '/lib/fly/finish/homes/paint-pages.js';
import { PLOT } from '/lib/fly/finish/homes/plot-kinds.js';
import { OPEN, TONE } from '/lib/fly/finish/homes/yard.js';
import { SEASON_UNIFORMS, seasonOf, writeSeason } from '/lib/fly/finish/nature/season.js';
import { NearCanvas } from '/lib/fly/finish/foot/ground/near-canvas.js';
import { FOOT_LIFT, LIFT } from '/lib/fly/finish/foot/ground/lift.js';
import { GROUND_UNIFORMS, createSheetMaterial, openStuffs } from '/lib/fly/finish/foot/ground/sheet.js';
import { PHASE } from '/lib/fly/finish/foot/ground/sheet-shader.js';

const { stand } = globalThis, { scene, gl } = stand, old = scene.getObjectByName('ground'), anchor = { x: 1000, z: 1000 }, TILE = 8192, M = (2 * Math.PI * 6378137) / 2 ** 14 / 4096, u = UNIT / M;
const five = ([r, g, b]) => { const q = (v) => Math.max(0, Math.min(31, Math.round((v / 255) * 31))); return (q(r) << 10) | (q(g) << 5) | q(b); };

/** A street as paint.js writes one: x right as one sees the house, z towards the street, metres, the house at the middle. */
function street({ rgb = [176, 168, 155], drive = [178, 172, 160], lawn = [92, 98, 60], wide = 8.4 } = {}) {
  const strips = [], lots = [], put = (list, kind, a, b, w, seed, aux, caps = 0, along = 0) => list.push([(a[0] + anchor.x) * u, (a[1] + anchor.z) * u, (b[0] + anchor.x) * u, (b[1] + anchor.z) * u, w * 100, along * 10, kind, seed, aux, caps]);
  const bend = (x) => 21.3 + (x < 30 ? 0 : 0.0052 * (x - 30) ** 2) - (x > -45 ? 0 : 0.004 * (x + 45) ** 2), line = Array.from({ length: 30 }, (_, i) => -190 + i * 10).map((x) => [x, bend(x)]), tone = five(rgb), end = line.at(-1);
  const run = (off, kind, w, seed, aux) => { let s = 0; for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]], d = Math.hypot(b[0] - a[0], b[1] - a[1]), at = ([p, q], j) => { const k = Math.min(line.length - 2, Math.max(1, j)), dx = line[k + 1][0] - line[k - 1][0], dz = line[k + 1][1] - line[k - 1][1], l = Math.hypot(dx, dz); return [p - (dz / l) * off, q + (dx / l) * off]; }; put(strips, kind, at(a, i - 1), at(b, i), w, seed, aux, (i > 1 ? 1 : 0) | (i < line.length - 1 ? 2 : 0), s); s += d; } };
  for (const side of [-1, 1]) { run(side * (wide / 2 + 1.55), PLOT.verge, 4.2, 9, five(lawn)); run(side * (wide / 2 + 3.0), PLOT.walk, 1.45, 9, 0); }
  run(0, PLOT.kerb, wide + 0.44, 9, 0); run(0, PLOT.street, wide, 9, tone); // paint.js sorts by kind: so does packCells below
  for (const [kind, r, aux] of [[PLOT.kerb, 12.22, 0], [PLOT.street, 12, tone]]) put(strips, kind, end, [end[0] + 0.01, end[1]], 2 * r, 9, aux, 3);
  const home = (x, way, w, door, seed) => { const z0 = way > 0 ? 0.4 : 43, kerb = way > 0 ? bend(x + door) - wide / 2 : bend(x + door) + wide / 2, stuff = five(drive); put(strips, PLOT.drive, [x + door, z0], [x + door, kerb + way * 1.1], w, seed, stuff); put(strips, PLOT.path, [x - 1.6, z0 + way * 0.5], [x - 1.6, z0 + way * 3], 1.15, seed, 0, 2); put(strips, PLOT.path, [x - 1.6, z0 + way * 3], [x + door - Math.sign(door) * w * 0.5, z0 + way * 3], 1.15, seed, 0, 1); put(lots, 0, [x + 1, way > 0 ? -24 : 68], [x + 1, kerb - way * 0.4], 25, seed, five(lawn.map((v, i) => v * (0.93 + 0.14 * ((seed * (7 + i)) % 10) / 10)))); };
  home(0, 1, 5.6, 8, 4711); home(26, 1, 5.4, 7, 901); home(-25, 1, 5.4, -7, 77); home(-51, 1, 5.4, 7, 1201); home(52, 1, 5.4, -7, 3100); home(6, -1, 5.4, -7, 555); home(-20, -1, 5.4, 7, 1555); home(32, -1, 5.4, 7, 2555); home(-46, -1, 5.4, 7, 655);
  const box = (pad) => (r) => { const g = pad(r); return [Math.min(r[0], r[2]) - g, Math.min(r[1], r[3]) - g, Math.max(r[0], r[2]) + g, Math.max(r[1], r[3]) + g]; }, none = () => packCells(CELLS, [], 6, (r) => r);
  return { lots: packCells(CELLS, lots, STRIP, box((r) => (r[4] / 200 + 1) * u)), strips: packCells(CELLS, strips, STRIP, box((r) => (r[4] / 200 + 1.5) * u), (r) => r[6]), walls: none(), lamps: none() };
}
const open = new Uint8Array(OPEN * OPEN).fill(255), tones = (rgb) => { const t = new Uint8Array(TONE * TONE * 4); for (let i = 0; i < t.length; i += 4) t.set([...rgb, 0], i); return t; };
const empty = () => ({ data: new Int16Array(0), at: new Uint32Array(CELLS * CELLS + 1) });
const land = new KitGeometry({ full: true, polys: { data: new Int16Array(0), ground: 0, piers: 0, dry: 0, end: 0 }, share: new Uint8Array(SHARE * SHARE * 4).fill(160), strips: empty(), glow: empty(), walls: empty(), shores: empty(), lamps: empty(), room: null }, TILE, TILE, M);

const canvas = new GroundCanvas(); canvas.place(regionAt(40.17, -83.09)); canvas.prepare(gl);
let paint = null, shown = ''; canvas.guests = (page) => paint?.page(page);
const near = new NearCanvas(canvas), sheet = new Mesh(new PlaneGeometry(700, 700, 90, 90).rotateX(-Math.PI / 2), createSheetMaterial()); sheet.name = 'foot-sheet'; sheet.receiveShadow = true; sheet.renderOrder = -0.5; sheet.position.y = -LIFT; scene.add(sheet);
const terrain = new Mesh(new PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: 0x4a502c, roughness: 1 })); terrain.position.y = -LIFT; terrain.renderOrder = -1; terrain.receiveShadow = true; scene.add(terrain);
await openStuffs(gl);
const plainSheet = sheet.material, looks = new Map();
/** For finding faults: say, a piece of GLSL, is shown instead of the light: "vec3(footSun)". */
function shows(say) { if (!say) return plainSheet; if (!looks.has(say)) { const m = createSheetMaterial(), before = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = (s, r) => { before(s, r); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight = ${say};\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => `${key}|${say}`; looks.set(say, m); } return looks.get(say); }
const quiet = async (done) => { while (!done()) { if (stand.errors.length) throw Error(stand.errors[0]); await new Promise((go) => { setTimeout(go, 20); }); } };
await quiet(() => canvas.ready);

let pages = 0;
async function lay(s) {
  sheet.material = shows(s.show);
  const key = JSON.stringify([s.street ?? 0]); old.visible = !!s.plain_; sheet.visible = terrain.visible = !old.visible;
  if (key !== shown) { shown = key; const now = s.street ?? {}; paint?.dispose(); paint = new HomePaint({ open, tone: tones(now.lawn ?? [92, 98, 60]), ...street(now) }); for (const _ of paint.load(gl)); near.reset(); if (!near.ready) await near.prepare(gl, paint.strips.find(Boolean)); }
  const [x, y, z] = s.eye, look = new Vector3(...s.at).sub(new Vector3(x, y, z)), season = seasonOf(40.17, -83.09, Date.UTC(2026, 11, 28, 20)); writeSeason({ ...season, by: 9 });
  for (let i = 0; i < 400; i++) { const wanted = near.update({ x: x + anchor.x, z: z + anchor.z, k: 1, look, anchor, now: 100, dt: 99 }); if (!wanted.length) break; for (const p of wanted) { near.paint(gl, p, land, 1); pages++; } }
  near.own.filter(gl); near.update({ x: x + anchor.x, z: z + anchor.z, k: 1, look, anchor, now: 100, dt: 99 });
  FOOT_LIFT.value.set(x, z, 100, LIFT); GROUND_UNIFORMS.uFootEye.value = y; GROUND_UNIFORMS.uFootPhase.value.set((x + 512) % PHASE, (z + 512) % PHASE); GROUND_UNIFORMS.uFootKerb.value.fromArray(regionAt(40.17, -83.09).kerb);
}
globalThis.ground = { near, canvas, sheet, GROUND_UNIFORMS, async take(s) { await lay(s); const r = await stand.take(s); r.said = `${r.said}, ${pages} pages`; return r; } };
