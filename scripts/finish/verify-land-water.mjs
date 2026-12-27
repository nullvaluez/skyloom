// The sea of finish/land without a GPU: waves that fit their tile, slopes and foam as measured on real seas, boats that stay on the water.
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);
const { amplitudes, breaking, CASCADES, grown, LATTICE, phases, slopeVariance, surfaceAt, WAVES, whitecaps } = await import('../../lib/fly/finish/land/waves.js');
const { Fleet, TRAIL } = await import('../../lib/fly/finish/land/fleet.js');
const { Quays } = await import('../../lib/fly/finish/land/quays.js');

// On the first frame there may be neither a land kit nor a height map.
// Three uploads uniforms even for an empty draw range.
{
  const quays = new Quays();
  assert.equal(quays.group.visible, false);
  quays.update({ maps: null });
  assert.equal(quays.group.visible, false);
  const layers = Array.from({ length: 3 }, () => ({ w: -1 }));
  const maps = Object.fromEntries(['uWfHeights', 'uWfNowAt', 'uWfWasAt', 'uWfGround', 'uWfReach'].map(name => [name, { value: layers }]));
  quays.update({ renderer: { properties: { get: () => ({}) } }, maps, kits: { seaside: () => [] }, anchor: { x: 0, z: 0 }, eye: { x: 0, y: 1, z: 0 },
    bend: { uBendCenter: { value: { x: 0, y: 0 } }, uBendK: { value: 0 } }, x: 0, z: 0, k: 1, dt: 0, now: 0 });
  assert.equal(quays.group.visible, true);
  assert.equal(quays.uniforms.uWfNowAt.value, layers);
  assert.equal(quays.uniforms.uWfWasAt.value, layers);
  quays.dispose();
}

// The shaders of quay walls and decks borrow lines of the ground's. A place only the ground knows (vEarthFlat) once stood in one of them:
// the programs did not link, and no quay, pier or dock was drawn anywhere, with nothing but a warning a picture in the console.
{
  const { ShaderChunk, ShaderLib } = await import('three');
  const quays = new Quays(), full = (t) => t.replace(/^[ \t]*#include +<([\w\d./]+)>/gm, (_, n) => full(ShaderChunk[n] ?? ''));
  let seen = 0;
  quays.group.traverse(({ material }) => {
    if (!material) return;
    const shader = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
    material.onBeforeCompile(shader); seen++;
    const text = full(shader.fragmentShader).replace(/\/\/.*$/gm, ''), vertex = full(shader.vertexShader);
    for (const name of new Set(text.match(/\bv[A-Z]\w*/g))) {
      assert.match(text, new RegExp(`\\b(varying|float|vec2|vec3|vec4|mat3)\\b[^;{}()]*\\b${name}\\b`), `${material.customProgramCacheKey()}: ${name} is used and nowhere declared`);
      if (new RegExp(`varying[^;]*\\b${name}\\b`).test(text)) assert.match(vertex, new RegExp(`varying[^;]*\\b${name}\\b`), `${name} comes from nowhere`);
    }
  });
  assert.equal(seen, 2, 'walls and decks'); quays.dispose();
}

const { VESSELS, vesselGeometry } = await import('../../lib/fly/finish/land/boat-models.js');

// Every wave fits its tile, and the tile the 4,096 m the floating origin carries.
LATTICE.forEach((waves, c) => {
  assert.equal(waves.length, WAVES); assert.equal(4096 % CASCADES[c].periodM, 0);
  for (const w of waves) for (const k of [w.kx, w.kz]) { const turns = (k * CASCADES[c].periodM) / (2 * Math.PI); assert.ok(Math.abs(turns - Math.round(turns)) < 1e-9); }
});
// The tiles hold a good part of Cox and Munk's slope, never more; a turning wind moves energy, not waves.
for (const u of [5, 8, 12, 16]) for (const turn of [0, 2]) {
  const a = amplitudes(u * Math.cos(turn), u * Math.sin(turn)); let kept = 0; a.forEach((A, c) => A.forEach((h, i) => { kept += (h * LATTICE[c][i].k) ** 2 / 2; }));
  assert.ok(kept < slopeVariance(u) * 1.02 && kept > slopeVariance(u) * 0.4, `slope at ${u} m/s: ${kept}`);
}
// Foam: the drawn share of white, trail included, against Monahan's, on both tiles that break.
{
  const u = 12, a = amplitudes(u, 0), at = phases(77), step = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }; let white = 0;
  const big = 0.6 * Math.min(1, (u - 8) / 8), share = [big, 1 - big].map((s) => (s * whitecaps(u)) / 1.9);
  for (const c of [0, 1]) {
    let curl = 0; a[c].forEach((h, i) => { curl += (h * LATTICE[c][i].k) ** 2 / 2; }); const t = breaking(share[c]) - 0.25, g = 1 / Math.sqrt(curl), n = 96, cell = CASCADES[c].periodM / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const q = [0, 0, 0]; LATTICE[c].forEach((w, i) => { const p = w.kx * x * cell + w.kz * y * cell + at[c][i], m = w.k * a[c][i]; [0, 0.55, 1.5].forEach((s, j) => { q[j] += m * Math.cos(p + w.w * s); }); });
      white += Math.max(step(t, t + 0.5, q[0] * g), 0.62 * step(t, t + 0.5, q[1] * g), 0.34 * step(t, t + 0.5, q[2] * g)) / n / n;
    }
  }
  assert.ok(white > 0.7 * whitecaps(u) && white < 1.3 * whitecaps(u), `white ${white} against ${whitecaps(u)}`);
}
assert.ok(grown(1200, 5) < 0.2 && grown(6e4, 5) > 0.95, 'a river is calm and the open sea is grown');
// A wind dead against one of the waves once gave a sea of NaN, and with it a black picture.
for (const waves of LATTICE) for (const w of waves) for (const side of [1, -1]) assert.ok(amplitudes((side * 6 * w.kx) / w.k, (side * 6 * w.kz) / w.k).every((A) => A.every(Number.isFinite)), 'no number for this wind');
{ const s = surfaceAt(10, 20, amplitudes(8, 0), phases(3), [1, 1], {}); assert.ok(Math.abs(s.height) < 4 && Number.isFinite(s.dx + s.dz + s.velocity)); }

// A strait 1,400 m wide with an island: nobody runs aground, and every wake has its length.
{
  const room = (x, z) => Math.max(0, Math.min(700 - Math.abs(z), Math.hypot(x - 900, z) - 220)), fleet = new Fleet(7);
  let sailed = 0; for (let t = 0; t < 900; t += 0.1) { fleet.update({ x: 0, z: 0, k: 1, dt: 0.1, night: 0, room }); for (const b of fleet.boats) if (b.on && b.fade > 0.5) { sailed++; assert.ok(room(b.x, b.z) > 15, `aground at ${b.x | 0} ${b.z | 0}, kind ${b.kind}`); assert.ok(b.trail.length <= TRAIL); } }
  assert.ok(sailed / 9000 > 5, `only ${(sailed / 9000).toFixed(1)} boats under way`);
}
// A reservoir a kilometre wide: sails and small motor boats, never a ship. The same water by the sea has them.
for (const lake of [true, false]) {
  const room = (x, z) => Math.max(0, 500 - Math.abs(z)), fleet = new Fleet(3), seen = new Set();
  for (let t = 0; t < 600; t += 0.1) { fleet.update({ x: 0, z: 0, k: 1, dt: 0.1, night: 0, room, fresh: () => lake }); for (const b of fleet.boats) if (b.on) seen.add(VESSELS[b.kind].long * b.size); }
  if (lake) assert.ok(seen.size > 0 && [...seen].every((m) => m < 15), `on a lake: ${[...seen]} m long`); else assert.ok([...seen].some((m) => m > 60), 'no ship on the sea');
}
// Ferries on a line of two pieces, as two tiles cut it: they stay on it, lie at both slips and come back.
{
  const lanes = [[-2600, 0, -1400, 60, -300, 40], [-300, 40, 900, -80, 2100, 0]], fleet = new Fleet(11), far = (x, z) => Math.min(...lanes.flatMap((l) => l.slice(0, -2).flatMap((_, i) => { if (i % 2) return []; const [ax, az, bx, bz] = l.slice(i, i + 4), t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2))); return [Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z)]; }))), slips = new Set(); let off = 0, plied = 0;
  for (let t = 0; t < 1500; t += 0.1) { fleet.update({ x: 0, z: 0, k: 1, dt: 0.1, night: 0, room: () => 0, lanes }); for (const b of fleet.boats) if (b.on && b.lane) { plied++; off = Math.max(off, far(b.x, b.z)); if (b.lie > 0) slips.add(`${b.id} ${Math.sign(b.x)}`); assert.ok(Number.isFinite(b.x + b.z + b.heading)); } }
  assert.ok(plied > 15000 && off < 60, `ferries under way ${plied}, ${off.toFixed(0)} m off their line`); assert.ok([...slips].some((s) => s.endsWith(' 1')) && [...slips].some((s) => s.endsWith('-1')), `lay at ${[...slips]}`);
}
{ const g = vesselGeometry(), part = g.attributes.aPart; assert.ok(g.attributes.position.count / 3 < 3000); const long = VESSELS.map(() => 0); for (let i = 0; i < part.count; i++) long[part.getX(i)] = Math.max(long[part.getX(i)], Math.abs(g.attributes.position.getZ(i))); VESSELS.forEach((v, k) => assert.ok(Math.abs(long[k] * 2 - v.long) < v.long * 0.12 + 4, `length of kind ${k}: ${long[k] * 2}`)); }
console.log('PASS  land water: waves, slopes, foam, fetch, fourteen vessels in a strait, small boats alone on a lake, ferries from slip to slip');
