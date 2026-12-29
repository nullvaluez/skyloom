/** PACE: who chooses only in every second picture never leaves out what is in this one (lib/fly/finish/pace/turns.js). Hard rolls and turns at 32:9, falls, a head thrown round, a jump, a cut, a new tile, the floating origin.
 * Three's own frustum and the layers' own choice made anew in every picture say what must be there; without the margin, and without the waking, this check is red (it tries both). */
import assert from 'node:assert/strict'; import fs from 'node:fs'; import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url); globalThis.window ??= { location: { search: '' } }; globalThis.window.__flyFinishSteadyOverride = { enabled: false }; // each part turns the turns on or off by itself
const { Frustum, Matrix4, PerspectiveCamera, Quaternion, Sphere, Vector3 } = await import('three'), { steady } = await import('../../lib/fly/finish/pace/steady.js'), { Turns, TURNS, whereIs } = await import('../../lib/fly/finish/pace/turns.js');
const { TreeDraw } = await import('../../lib/fly/finish/nature/tree-draw.js'), { Trees } = await import('../../lib/fly/finish/nature/trees.js'), { createForestUniforms } = await import('../../lib/fly/finish/nature/tree-material.js'), { forestTier } = await import('../../lib/fly/finish/nature/forest-config.js'), { FORM, encodeTrees } = await import('../../lib/fly/finish/nature/guests.js');
const { FarHomes } = await import('../../lib/fly/finish/homes/far-homes.js'), { FAR_WORDS, PAGE } = await import('../../lib/fly/finish/homes/far-rows.js'), { TowerStore } = await import('../../lib/fly/finish/homes/towers/store.js');
assert.equal(steady.turns, false, 'off with FINISH_STEADY off'); let seed = 7, passed = 0; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), ok = (s) => { passed++; console.log(`PASS  ${s}`); };

const { composeTrueScaleMatrix } = await import('../../lib/fly/true-scale.js'); let stretched = false; // the game's own camera: the map is stretched, the picture is not
// name, where one is, speed (scene units a second), degrees a second of yaw, pitch and roll at most, height, the picture's opening
const FLIGHTS = [['straight on', 0, 230, 3, 2, 3, 300, 55], ['a hard turn, low', 0, 230, 40, 25, 120, 200, 60], ['the hardest roll, from the seat', 0, 300, 20, 30, 320, 260, 75], ['falling, looking round', 1, 80, 200, 90, 20, 900, 60], ['under the canopy', 1, 12, 120, 60, 40, 250, 55], ['on foot', 2, 1.5, 90, 60, 0, 1.7, 60], ['the head thrown round', 2, 1.5, 500, 100, 0, 1.7, 60]];
/** 32:9. Every so often: a jump, a cut (the camera stands elsewhere and looks the other way), a late picture, another opening. */
function* fly([, , speed, yaw, pitch, roll, up, fov], pictures = 420) {
  const cam = new PerspectiveCamera(fov, 5120 / 1440, 0.05, 60000); if (stretched) { const own = cam.updateMatrixWorld; cam.updateMatrixWorld = function (f) { own.call(this, f); composeTrueScaleMatrix(this.position, this.quaternion, 1.31, this.matrixWorld); this.matrixWorldInverse.copy(this.matrixWorld).invert(); }; } const way = new Quaternion(), spin = new Quaternion(), axis = new Vector3(), D = Math.PI / 180; cam.position.set(0, up, 0); let a = rnd() * 7, epoch = 0;
  for (let i = 0; i < pictures; i++) {
    const dt = i % 37 === 36 ? 0.05 : 1 / 60, w = (f, k) => Math.sin(i * f + k + a); if (i % 140 === 139) { epoch++; cam.position.set((rnd() - 0.5) * 4000, up, (rnd() - 0.5) * 4000); } if (i % 97 === 96) way.multiply(spin.setFromAxisAngle(axis.set(0, 1, 0), 2.5)); // epoch: a jump; the other is a cut nobody has announced
    way.multiply(spin.setFromAxisAngle(axis.set(0, 1, 0), w(0.05, 0) * yaw * D * dt)).multiply(spin.setFromAxisAngle(axis.set(1, 0, 0), w(0.031, 1) * pitch * D * dt)).multiply(spin.setFromAxisAngle(axis.set(0, 0, 1), w(0.043, 2) * roll * D * dt)).normalize();
    if (Math.abs(axis.set(0, 0, -1).applyQuaternion(way).y) > 0.8) way.slerp(spin.identity(), 0.2);
    cam.quaternion.copy(way); axis.set(0, 0, -1).applyQuaternion(way); cam.position.addScaledVector(axis.setY(axis.y * 0.2), speed * dt); cam.position.y = Math.max(1.6, cam.position.y); cam.fov = fov + 6 * Math.sin(i * 0.02); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); yield { cam, i, dt, epoch };
  }
}
const F = new Frustum(), M = new Matrix4(), look = (c) => F.setFromProjectionMatrix(M.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
/** Does a ball really reach into the picture? Six planes say yes to many a large one behind the eye that does not. The nearest point of the picture's pyramid, found by going from side to side (Dykstra). */
function reaches(cam, x, y, z, r) { look(cam); const p = new Vector3(x, y, z), from = new Vector3(x, y, z), back = [0, 1, 2, 3].map(() => new Vector3()), q = new Vector3(); for (let n = 0; n < 80; n++) for (let s = 0; s < 4; s++) { q.copy(p).add(back[s]); const d = F.planes[s].distanceToPoint(q); p.copy(q); if (d < 0) p.addScaledVector(F.planes[s].normal, -d); back[s].copy(q).sub(p); } return p.distanceTo(from) <= r; }

// ---- ten thousand balls round the eye
const balls = Array.from({ length: 10000 }, () => { const r = 20 + 6000 * rnd() ** 2, a = rnd() * 7; return new Sphere(new Vector3(Math.cos(a) * r, (rnd() - 0.4) * 300, Math.sin(a) * r), 2 + rnd() * 50); });
function round(spoil) {
  let missing = 0; const said = [];
  for (const flight of FLIGHTS) {
    const T = new Turns(), c = T.of('trees'); if (spoil === 'narrow') T.eye = (camera) => camera; if (spoil === 'asleep') c.holds = () => true; let list = null, miss = 0, there = 0, more = 0, n = 0;
    for (const { cam, i, dt, epoch } of fly(flight)) { T.begin(i === 0, epoch, flight[1]); if (c.due(cam, 0, dt)) { look(c.eye); list = balls.map((b) => F.intersectsSphere(b)); n++; } if (i % 3) continue; look(cam); balls.forEach((b, k) => { if (F.intersectsSphere(b)) { there++; if (!list[k]) miss++; } if (list[k]) more++; }); }
    missing += miss; said.push(`${flight[0]}: ${n} choices in 420 pictures, ${(100 * (more / there - 1)).toFixed(0)} % more than in sight, ${T.stats.woken} times woken`); assert.ok(spoil || n < (flight[4] > 400 ? 300 : 260), `${flight[0]}: ${n} choices`);
  }
  return [missing, said];
}
steady.turns = true; { const [missing, said] = round(); assert.equal(missing, 0, 'nothing in sight is missing'); assert.ok(round('narrow')[0] > 100 && round('asleep')[0] > 100, 'red without the margin, red without the waking'); said.forEach((s) => console.log(`      ${s}`)); stretched = true; const [gone] = round(); assert.equal(gone, 0, 'nor with the stretched map of the true scale'); assert.ok(round('narrow')[0] > 100); ok('ten thousand balls: every one in the picture is in the choice, with the plain camera and with the game\'s own'); }

// ---- the layers themselves: one chooses in turns, the other in every picture; whatever the second has the first has too
{
  const { forms } = JSON.parse(fs.readFileSync(new URL('../../public/finish/nature/trees/trees.json', import.meta.url))), bin = fs.readFileSync(new URL('../../public/finish/nature/trees/trees.bin', import.meta.url)), tier = forestTier('ultra'), span = 2048, k = 1.3, height = (x, z) => 40 * Math.sin(x / 700) * Math.cos(z / 900);
  const forest = () => { const d = new TreeDraw(createForestUniforms(), true, new Trees({ forms }, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length))); d.warmed = 9; return d; }, own = forest(), kept = forest(), tiles = new Map(); let start = 0;
  for (let ty = -2; ty < 2; ty++) for (let tx = -2; tx < 2; tx++) { const list = []; for (let i = 0; i < 9000; i++) list.push(rnd(), rnd(), [FORM.maple, FORM.oak ?? FORM.maple][i & 1], 4, 14, 0); const { rows: _r, ...made } = encodeTrees(new Float32Array(list), 8), cx = (tx + 0.5) * span, cz = (ty + 0.5) * span; tiles.set(`${tx}/${ty}`, { ...made, ring: 'near', slot: tiles.size, birth: 1, B: 8, span, cx, cz, start, shapedAt: 1, formsIn: [...new Set([FORM.maple, FORM.oak ?? FORM.maple])], ids: made.nearIds.map((v) => v + start), shape: Float64Array.from({ length: 256 }, (_, i) => { const x = cx + ((i >> 2) % 8 - 3.5) * 256, z = cz + ((i >> 5) - 3.5) * 256; return [x, height(x, z), z, 30][i & 3]; }) }); start += 9000; }
  const farOwn = new FarHomes([2150, 2550]), farKept = new FarHomes([2150, 2550]), S = (2 * Math.PI * 6378137) / 2 ** 14, card = { properties: { get: () => ({ __webglTexture: 1 }) }, copyTextureToTexture() {} }, X = (4411 - 8192) * S, Z = (6192 - 8192) * S;
  for (let j = -4; j < 4; j++) for (let i = -4; i < 4; i++) { const rows = new Uint32Array(PAGE * FAR_WORDS * 6); for (let q = 0; q < PAGE * 6; q++) { const p = Math.floor(q / PAGE); rows[q * FAR_WORDS] = ((((p % 3) * 20000 + rnd() * 18000) | 0) | ((((p / 3 | 0) * 30000 + rnd() * 28000) | 0) << 16)) >>> 0; rows[q * FAR_WORDS + 1] = 1 << 30; } for (const f of [farOwn, farKept]) f.setTile(4411 + i, 6192 + j, { n: PAGE * 6, rows }); }
  const store = () => { const list = () => ({ at: new Set(), n: 0, clear() { this.at.clear(); this.n = 0; }, add(from) { this.at.add(from); this.n++; } }), t = new TowerStore(); t.base = [X, Z]; t.mesh = { eye: list(), sun: list(), show() {}, visible: false }; for (let j = -4; j < 4; j++) for (let i = -4; i < 4; i++) { const n = (j + 4) * 16 + i + 4; t.tiles.set(`${i}/${j}`, { tx: 4411 + i, ty: 6192 + j, list: [1], n: 1, mass: [n * 2, 3], fine: [n * 2 + 1, 3] }); } return t; }, tOwn = store(), tKept = store();
  const pageBall = (row) => { for (const t of farOwn.tiles.values()) { const i = (row / 1024 - t.set.line) * 1024 / PAGE; if (t.set.line >= 0 && i >= 0 && i * 3 < t.set.pages.length) return [(t.tx - 8192 + t.set.pages[i * 3]) * S - X, 0, (t.ty - 8192 + t.set.pages[i * 3 + 1]) * S - Z, t.set.pages[i * 3 + 2] * S + 60]; } return null; }, towerBall = (at) => { const n = at >> 1; return [((n & 15) - 4 + 4411 - 8192 + 0.5) * S - X, 0, ((n >> 4) - 4 + 6192 - 8192 + 0.5) * S - Z, S * 0.71 + 120]; };
  const pagesOf = (f) => [f.mesh, f.crowns].map((m) => { const a = m.geometry.attributes.aPage.array, s = new Set(); for (let i = 0; i < m.geometry.instanceCount / PAGE; i++) s.add(a[i * 4 + 2]); return s; });
  const test = (spoil) => {
    const lost = { blocks: 0, models: 0, homes: 0, towers: 0 }; let had = 0;
    for (const flight of FLIGHTS) { const T = new Turns(), trees = T.of('trees'), homes = T.of('far homes'); if (spoil === 'asleep') trees.holds = homes.holds = () => true; let version = 0;
      for (const { cam, i, dt, epoch } of fly(flight, 200)) {
        T.begin(i === 0, epoch, flight[1]); if (i % 50 === 49) { const t = [...tiles.values()][Math.floor(rnd() * tiles.size)]; t.birth = t.birth ? 0 : 1; version++; } // a tile comes or goes
        const view = { ax: 0, az: 0, eye: cam.position, k, bend: { cx: cam.position.x, cz: cam.position.z, k: 6e-8 }, tier, weight: 1, now: i * dt, covered: () => false, nearCell: (t) => t.ids, height, season: 1, bare: () => 0 }; own.update({ tiles }, { ...view, camera: cam }); if (trees.due(cam, version, dt)) kept.update({ tiles }, { ...view, camera: spoil === 'narrow' ? cam : trees.eye, loose: spoil ? 0 : trees.m });
        const has = new Map(); for (let q = 0; q < kept.far._multiDrawCount; q++) has.set(kept.far._multiDrawStarts[q], kept.far._multiDrawCounts[q]); for (let q = 0; q < own.far._multiDrawCount; q++) { had++; if (!((has.get(own.far._multiDrawStarts[q]) ?? 0) >= own.far._multiDrawCounts[q])) lost.blocks++; }
        for (const [id, m] of own.models) if (m.count && m.count < m.cap * 0.9) { const w = kept.models.get(id), s = new Set(w?.geometry.attributes.aTree.array.subarray(0, w.count)); if (w && w.count > w.cap * 0.98) continue; for (let q = 0; q < m.count; q++) if (!s.has(m.geometry.attributes.aTree.array[q])) lost.models++; } // a full list keeps the nearest
        const see = { dt, curtain: true, near: () => 0.5, wood: () => 0.5, ground: 0 }, origin = { x: X, z: Z }, tower = { eye: cam.position, anchor: origin, k, clock: 0, hour: 0, curtain: true, ground: 0 }; farOwn.update(card, cam, origin, k, see); tOwn.update({ ...tower, frustum: farOwn.frustum }); const due = homes.due(cam, 0, dt); if (due) farKept.update(card, spoil === 'narrow' ? cam : homes.eye, origin, k, { ...see, dt: homes.dt, loose: spoil ? 0 : homes.m }); tKept.update({ ...tower, frustum: farKept.frustum, keep: !due, loose: spoil ? 0 : homes.m });
        if (i > 3) { const [a, b] = [pagesOf(farOwn), pagesOf(farKept)]; a.forEach((s, q) => { for (const p of s) if (!b[q].has(p) && reaches(cam, ...pageBall(p))) lost.homes++; }); for (const list of ['eye', 'sun']) for (const at of tOwn.mesh[list].at) if (!tKept.mesh[list].at.has(at) && (list === 'sun' || reaches(cam, ...towerBall(at)))) lost.towers++; }
      } }
    assert.ok(had > 10000, 'there was a wood'); return lost;
  };
  assert.deepEqual(test(), { blocks: 0, models: 0, homes: 0, towers: 0 }, 'the layers'); for (const spoil of ['narrow', 'asleep']) { const l = test(spoil); assert.ok(l.blocks > 20 && l.homes > 20 && l.towers > 5 && l.models > 0, `${spoil} must be red: ${JSON.stringify(l)}`); console.log(`      spoiled (${spoil}): missing ${JSON.stringify(l)}`); }
  ok('trees far and near, far homes and towers: nothing the layers would choose for this picture is missing from an older choice');
}

// ---- the work lies evenly, no time is lost, nobody sits out behind the curtain
{
  const T = new Turns(), cam = new PerspectiveCamera(55, 3.56, 0.1, 1e4), names = Object.keys(TURNS).filter((n) => TURNS[n][0][0] > 1), per = []; cam.updateMatrixWorld(); let time = 0; T.begin(true, 0); for (const n of names) assert.ok(T.of(n).due(cam, 0, 0.02), 'all behind the curtain');
  for (let i = 0; i < 240; i++) { T.begin(false, 0); let now = 0; for (const n of names) if (T.of(n).due(cam, 0, 0.01)) { now++; if (n === 'trees') time += T.of(n).dt; } per.push(now); } assert.ok(Math.max(...per.slice(2)) <= Math.ceil(names.length / 2) && Math.abs(time - 2.4) < 0.03, `at most half of them a picture, ${time.toFixed(2)} of 2.40 s given`);
  T.begin(false, 0); steady.turns = false; for (const n of names) { assert.ok(T.of(n).due(cam, 0, 0.01)); assert.equal(T.of(n).eye, cam); assert.equal(T.of(n).m, 0); } ok('half of the layers in one picture, half in the other; turned off, everybody chooses in every picture, with the camera itself');
}
// ---- out of the aircraft
{ steady.turns = steady.rest = true; assert.deepEqual([undefined, { on: false, mode: 'walk' }, { on: true, mode: 'fall' }, { on: true, mode: 'canopy' }, { on: true, mode: 'touch' }, { on: true, mode: 'walk' }, { on: true, mode: 'rise' }].map(whereIs), [0, 0, 1, 1, 2, 2, 1]);
  const count = (where) => { const T = new Turns(); T.begin(true, 0, where); const out = {}; for (let i = 0; i < 120; i++) { T.begin(false, 0, where); for (const n of Object.keys(TURNS)) if (T.of(n).turn(0.01)) out[n] = (out[n] ?? 0) + 1; } return out; }, seat = count(0), air = count(1), walk = count(2);
  assert.ok(seat.airports === 120 && seat['sea tiles'] === 120, 'in the seat they do as before'); assert.ok(Object.keys(TURNS).every((n) => walk[n] <= air[n] && air[n] <= seat[n])); steady.rest = false; assert.equal(whereIs({ on: true, mode: 'walk' }), 0); ok(`turns in 120 pictures: ${Object.keys(TURNS).map((n) => `${n} ${seat[n]}/${air[n]}/${walk[n]}`).join(', ')} (seat, air, ground)`); }
console.log(`${passed} passed`); process.exit(0);
