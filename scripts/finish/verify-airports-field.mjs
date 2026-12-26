/** AIRPORTS: a field from the catalogue and the map (lib/fly/finish/airports). A made-up airport, and every runway of the catalogue. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);
const { buildField } = await import('../../lib/fly/finish/airports/field.js');
const { fromHalf } = await import('../../lib/fly/finish/airports/half.js');
const { gradeAt, planeAt } = await import('../../lib/fly/finish/airports/grade.js');
const { runwayAt, onRunway } = await import('../../lib/fly/finish/airports/layout.js');
const { AIM, GLIDE, HUE, LAMP } = await import('../../lib/fly/finish/airports/lamps.js');
const { BUILT } = await import('../../lib/fly/finish/airports/solid.js');
const { gradeTile, tilesUnder } = await import('../../lib/fly/finish/airports/terrain.js');
const { geometryStep } = await import('../../lib/fly/finish/airports/slices.js');
const { SatBuildingEngine } = await import('../../lib/fly/toy-world/sat-building-engine.js');
const { BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } = await import('three');
const { designator } = await import('../../lib/fly/finish/airports/glyphs.js');
let n = 0;
const ok = (name, test) => { test(); n++; console.log(`ok ${n} ${name}`); };

// Two crossing runways, a taxiway beside the first, an apron with a hall and four gates, a hill to the north.
const LAT = 40, LON = -83, R = 6378137, rad = Math.PI / 180, k = 1 / Math.cos(LAT * rad), X0 = R * LON * rad, Z0 = -R * Math.log(Math.tan(Math.PI / 4 + (LAT * rad) / 2));
const geo = (x, z) => ({ lon: (X0 + x * k) / R / rad, lat: (2 * Math.atan(Math.exp(-(Z0 + z * k) / R)) - Math.PI / 2) / rad });
const row = (id, name, ref, a, b, ya, yb, more = {}) => ({ id: `XTST:${name}-${ref}`, ident: 'XTST', name: 'Test Field', runway: name, reciprocal: ref, width: 45, a: { ...geo(...a), elevation: ya }, b: { ...geo(...b), elevation: yb }, lighted: true, authored: false, ...more });
const rows = [row(1, '09', '27', [-1500, 0], [1500, 0], 240, 246, { thresholdA: 200 }), row(2, '18L', '36R', [900, -1200], [900, 900], 243, 244)];
const flat = (p) => p.flatMap(([x, z]) => [X0 + x * k, Z0 + z * k]), ring = (x0, z0, x1, z1) => flat([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
const data = {
  z: 14, runwayLines: [], labels: [], cover: [], roads: [{ cls: 'service', pts: flat([[-300, 420], [300, 420]]) }],
  taxiwayLines: [{ ref: 'A', pts: flat([[-1450, 0], [-1450, 180], [700, 180], [900, 180]]) }, { ref: 'B', pts: flat([[-200, 180], [-200, 0]]) }, { ref: 'C', pts: flat([[-100, 180], [-100, 330]]) }],
  pavements: [{ cls: 'apron', rings: [ring(-400, 260, 400, 520)] }], aerodromes: [{ rings: [ring(-2200, -1800, 2200, 1500)] }],
  buildings: [{ id: 1, height: 14, minHeight: 0, area: 600 * 40 * k * k, cx: X0, cz: Z0 + 540 * k, pieces: [[ring(-300, 520, 300, 560)]] }],
  gates: [-200, -90, 20, 130].map((x, i) => ({ ref: `B${i}`, x: X0 + x * k, z: Z0 + 520 * k })),
};
const hill = (X, Z) => { const z = (Z - Z0) / k; return 243 + 3 * Math.sin((X - X0) / 90) * 0.4 + Math.max(0, -z - 1900) * 0.1; };
const f = buildField(rows, data, { relief: hill, photo: () => [0.2, 0.2, 0.18], wet: () => false }), at = {}, east = (X0 - f.x0) / f.k, south = (Z0 - f.z0) / f.k; // the field's own middle lies elsewhere

ok('the ground is the plane of the runway, to a millimetre, away from crossings', () => {
  const r = f.runways[0];
  for (let s = 0; s <= r.len; s += 50) for (const c of [-22, 0, 22]) {
    const p = onRunway(r, s, c);
    if (Math.abs(runwayAt(f.runways[1], ...p)[1]) < 270) continue;
    assert.ok(gradeAt(f.grade, ...p, at) && at.w > 0.999);
    assert.ok(Math.abs(at.h - planeAt(r, s)) < 0.0015, `${s} ${at.h - planeAt(r, s)}`);
  }
});
ok('no step in it anywhere: under 6 cm a metre on paving, and it runs out into the real terrain', () => {
  const g = f.grade;
  for (let j = 1; j < g.nz - 1; j++) for (let i = 1; i < g.nx - 1; i++) { const m = j * g.nx + i; if (g.share[m] === 255) assert.ok(Math.abs(g.height[m + 1] - g.height[m]) / g.step < 0.06); }
  assert.equal(g.share[0], 0);
});
ok('stands: one a gate, nose to the wall, clear of runways, taxiways and the hall', () => {
  const gates = f.stands.filter((s) => s.kind === 'gate');
  assert.ok(gates.length >= 4, `${gates.length}`);
  for (const s of gates) {
    assert.ok(s.uz > 0.97, `${s.ref} points ${s.ux} ${s.uz}`);
    for (const r of f.runways) { const [a, c] = runwayAt(r, s.x - s.ux * s.length, s.z - s.uz * s.length); assert.ok(Math.abs(c) > r.half + 60 || a < -60 || a > r.len + 60); }
    assert.ok(s.z < 520 + south, `${s.ref} ${s.x.toFixed(1)} ${s.z.toFixed(1)} wall ${s.wall}`);
  }
});
ok('a pier whose outline has its bridges in it, and a hall without gates, have aircraft square to their walls; the lounge looks past every mast', () => {
  const side = (s) => [500, 440, 380].flatMap((z) => (s > 0 ? [[16, z + 7], [36, z + 7], [36, z - 7], [16, z - 7]] : [[-16, z - 7], [-36, z - 7], [-36, z + 7], [-16, z + 7]])), west = side(-1), pier = [[-16, 519], [16, 519], ...side(1), [16, 340], [-16, 340], ...[8, 9, 10, 11, 4, 5, 6, 7, 0, 1, 2, 3].map((i) => west[i])];
  const more = { ...data, taxiwayLines: data.taxiwayLines.slice(0, 2), gates: [500, 440, 380].flatMap((z) => [30, -30].map((x) => ({ ref: `P${x > 0 ? 'E' : 'W'}${z}`, x: X0 + x * k, z: Z0 + (z - 7) * k }))), buildings: [...data.buildings, { id: 2, height: 12, minHeight: 0, area: 7000 * k * k, cx: X0, cz: Z0 + 430 * k, pieces: [[flat(pier)]] }, { id: 3, height: 12, minHeight: 0, area: 4200 * k * k, cx: X0 + 290 * k, cz: Z0 + 470 * k, pieces: [[ring(250, 440, 330, 492)]] }] };
  const g = buildField(rows, more, { relief: hill, photo: () => [0.2, 0.2, 0.18], wet: () => false }), ox = (X0 - g.x0) / g.k, oz = (Z0 - g.z0) / g.k, by = g.stands.filter((s) => s.kind === 'gate');
  for (const [name, u] of [['PE', -1], ['PW', 1]]) assert.ok(by.filter((s) => s.ref.startsWith(name) && s.ux * u > 0.98).length >= 2, `${name}: ${by.map((s) => `${s.ref} ${s.ux.toFixed(2)}`)}`);
  assert.ok(by.every((s) => s.ref)); assert.equal(new Set(by.map((s) => s.ref)).size, by.length, 'every gate has a name of its own');
  assert.ok(by.some((s) => !s.ref.startsWith('P') && Math.hypot(s.x - ox - 290, s.z - oz - 466) < 90), 'nobody at the hall without gates');
  const q = g.balcony, n = g.lamps.length / 12;
  for (let i = 0; i < n; i++) if (g.lamps[i * 12 + 8] === HUE.flood && g.lamps[i * 12 + 10] === 5200) { const dx = g.lamps[i * 12] - q.x, dz = g.lamps[i * 12 + 2] - q.z, ahead = dx * q.nx + dz * q.nz; assert.ok(ahead < 3 || ahead > 76 || Math.abs(dz * q.nx - dx * q.nz) > ahead, `mast ${ahead.toFixed(0)} m before the glass`); }
});
ok('a taxiway that enters a runway has its holding position, one beside it has none', () => {
  const hold = f.marks.length / 12;
  let holds = 0;
  for (let i = 0; i < hold; i++) if (f.marks[i * 12 + 5] === 2) holds++;
  assert.ok(holds >= 3 && holds <= 6, `${holds}`);
});
const all = Array.from({ length: f.lamps.length / 12 }, (_, i) => f.lamps.subarray(i * 12, i * 12 + 12));
ok('PAPI: four boxes left of who lands, at PHYSICS\' aiming point, two white and two red on the glide path', () => {
  const papi = all.filter((l) => l[3] === LAMP.papi && l[4] < -0.9); // shines west, at who comes in from the west: runway 09
  assert.equal(papi.length, 4);
  for (const l of papi) { const [s, c] = runwayAt(f.runways[0], l[0], l[2]); assert.ok(Math.abs(s - 200 - AIM) < 1, `${s}`); assert.ok(c < -22); }
  assert.equal(papi.filter((l) => l[7] < GLIDE).length, 2);
  const outer = papi.sort((a, b) => Math.abs(runwayAt(f.runways[0], b[0], b[2])[1]) - Math.abs(runwayAt(f.runways[0], a[0], a[2])[1]))[0];
  assert.ok(outer[7] < 2.6, 'the outer box is the lowest');
});
ok('edge lamps: red before a displaced threshold, amber over the last 2,000 ft, white between', () => {
  const edge = all.filter((l) => l[3] === LAMP.two && l[10] === 9000 && Math.abs(runwayAt(f.runways[0], l[0], l[2])[1]) < 30);
  const seen = (s) => edge.filter((l) => Math.abs(runwayAt(f.runways[0], l[0], l[2])[0] - s) < 35).map((l) => l[8]);
  assert.ok(seen(100).every((h) => h === HUE.red)); assert.ok(seen(1200).every((h) => h === HUE.white)); assert.ok(seen(2800).every((h) => h === HUE.amber));
});
ok('no lamp but those let into the paving stands on a runway', () => {
  for (const l of all) if (l[8] === HUE.blue || l[8] === HUE.flood) for (const r of f.runways) { const [s, c] = runwayAt(r, l[0], l[2]); assert.ok(s < 0 || s > r.len || Math.abs(c) > r.half); }
});
ok('what one can hit: every hall, bridge and mast has its own triangles and box, and none stands on a runway', () => {
  const { solids, index, position } = f.built;
  assert.ok(solids.length > 4); const { wall } = f.built, held = new Uint8Array(index.length); for (const s of solids) held.fill(1, s.from, s.from + s.count);
  for (let i = 0; i < index.length; i++) assert.ok(held[i] || wall[index[i] * 4 + 2] === BUILT.sock, 'only the cloth of a windsock gives way');
  for (const s of solids) {
    for (let i = s.from; i < s.from + s.count; i++) for (let c = 0; c < 3; c++) assert.ok(position[index[i] * 3 + c] >= s.box[c] - 1e-3 && position[index[i] * 3 + c] <= s.box[c + 3] + 1e-3);
    for (const r of f.runways) { const [a, c] = runwayAt(r, (s.box[0] + s.box[3]) / 2, (s.box[2] + s.box[5]) / 2); assert.ok(a < 0 || a > r.len || Math.abs(c) > r.half + 20); }
  }
});
ok('the edge map: negative on paving, positive on grass', () => {
  const e = f.edge, d = (x, z) => fromHalf(e.data[Math.round((z + south - e.z0) / e.step) * e.nx + Math.round((x + east - e.x0) / e.step)]);
  assert.ok(d(0, 0) < -10); assert.ok(d(-600, 180) < -8); assert.ok(d(-600, 90) > 30); assert.ok(d(0, 400) < -5);
});
ok('numerals: 4L in America, 04L elsewhere', () => {
  assert.equal(designator('04L', true) % 32, 0); assert.equal(designator('04L', false) % 32, 1);
  assert.equal(Math.floor(designator('22R', true) / 1024), 12); assert.equal(designator('', true), 0);
});
ok('terrain tiles get a grid on that height, with their skirt, and keep what lies outside', () => {
  const span = 2600 * k, cx = X0, cz = Z0, anchor = { x: X0 - 500, y: 0, z: Z0 + 300 };
  const g = new BufferGeometry();
  g.type = 'TileGeometry';
  const raw = 251; // m, level: two triangles and one piece of skirt, as three-tile leaves flat land
  g.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, -0.5, raw, 0.5, -0.5, raw, 0.5, 0.5, raw, -0.5, 0.5, raw, -0.5, -0.5, raw - 700, 0.5, -0.5, raw - 700]), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0]), 2));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(18), 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 0, 4, 1, 1, 4, 5]);
  const map = new Group(), mesh = new Mesh(g, new MeshBasicMaterial()), field = { ident: f.ident, grade: f.grade, x0: f.x0, z0: f.z0, k: f.k };
  map.rotation.x = -Math.PI / 2; map.add(mesh);
  mesh.position.set(cx - anchor.x, -(cz - anchor.z), 0); mesh.scale.set(span, span, 1);
  assert.equal(gradeTile(mesh, { _anchor: anchor }, [field]), true);
  assert.equal(gradeTile(mesh, { _anchor: anchor }, [field]), false, 'once is enough');
  const p = g.attributes.position, v = new Vector3(), away = [];
  let low = 0;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
    if (v.y < raw - 600) { low++; continue; }
    const inField = gradeAt(f.grade, (v.x + anchor.x - f.x0) / f.k, (v.z + anchor.z - f.z0) / f.k, at), want = inField ? raw + (at.h - 0.04 - raw) * at.w : raw; // four centimetres under the paving, or a low sun throws the land's shadow through it
    away.push(Math.abs(v.y - want));
  }
  assert.ok(Math.max(...away) < 0.01, `${Math.max(...away)}`); assert.ok(low > 200); assert.ok(g.index.array.every((i) => i < p.count));
  const a = new Vector3().fromBufferAttribute(p, g.index.getX(0)), b = new Vector3().fromBufferAttribute(p, g.index.getX(1)), c = new Vector3().fromBufferAttribute(p, g.index.getX(2));
  assert.ok(b.sub(a).cross(c.sub(a)).z > 0, 'faces up');
});
ok('a tile keeps its height when its preview is taken off before the field has come to it', () => {
  const SPAN = 40075016.68557849, z = 15, X = -9227000, Z = -4865000, n = 400, high = 249, square = { x0: -2800, z0: -2800, nx: n, nz: n, step: 14, height: new Float32Array(n * n).fill(high), share: new Uint8Array(n * n).fill(255) };
  const world = new Group(), map = new Group(), tile = new Group(), g = new BufferGeometry();
  world.position.set(-X, 0, -Z); map.rotation.x = -Math.PI / 2; map.scale.set(SPAN, SPAN, 1); tile.position.set(X / SPAN, -Z / SPAN, 0); tile.scale.set(2 ** -z, 2 ** -z, 1); tile.isTile = true; tile._maxZ = 248; world.add(map.add(tile));
  g.type = 'TileGeometry';
  g.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, -0.5, 248, 0.5, -0.5, 248, 0.5, 0.5, 248, -0.5, 0.5, 248]), 3)).setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)).setIndex([0, 1, 2, 0, 2, 3]);
  const mesh = new Mesh(g, new MeshBasicMaterial()), preview = new Mesh(g, new MeshBasicMaterial()), engine = { object: map, _anchor: new Vector3(X, 0, Z) }, field = { ident: 'KTST', x0: X, z0: Z, k: 1.305, grade: square };
  preview.userData.__terrainPreview = true; tile.add(mesh.add(preview));
  const tiles = tilesUnder(engine, field);
  preview.removeFromParent(); // its lit program is there
  assert.equal(gradeTile(preview, engine, [field]), false, 'what hangs nowhere has no height');
  while (tiles.length) gradeTile(tiles.pop(), engine, [field]);
  const p = g.attributes.position, v = new Vector3();
  assert.ok(p.count > 1000, 'the tile was levelled');
  for (const i of [0, 500, 1000]) { const { y } = v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); assert.ok(Math.abs(y - high) < 0.1, `it stands at ${y} m, the field at ${high}`); }
  assert.ok(tile._maxZ > 248.5, 'and the tile knows it');
});
ok('houses that lie on the card only do not stop the city when it counts the scene', () => {
  const nothing = () => null;
  class Card { createBuffer() { return {}; } }
  for (const k of ['bindBuffer', 'bufferData', 'bufferSubData', 'bindVertexArray', 'createVertexArray', 'deleteVertexArray', 'getParameter']) Card.prototype[k] = nothing;
  const g = new BufferGeometry(), scene = new Group(), object = new Group(), step = geometryStep({ getContext: () => new Card() }, g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3)).setIndex(new BufferAttribute(new Uint32Array([0, 1, 2]), 1)));
  for (let i = 0; step(); i++) assert.ok(i < 9);
  assert.ok(g.index.isGLBufferAttribute && g.attributes.position.isGLBufferAttribute);
  scene.add(object, new Mesh(g));
  assert.equal(SatBuildingEngine.prototype._otherGeometryBytes.call({ object, _stat: {} }), 0);
});
ok('every hundredth airport of the catalogue gives a field with nothing from the map', () => {
  const dir = new URL('../../public/data/runways/v1/regions/', import.meta.url), none = { z: 14, runwayLines: [], taxiwayLines: [], pavements: [], aerodromes: [], buildings: [], gates: [], roads: [] };
  let done = 0, seen = 0;
  for (const file of readdirSync(dir)) {
    const by = new Map();
    for (const a of JSON.parse(readFileSync(new URL(file, dir), 'utf8')).airports) by.set(a.ident, [...(by.get(a.ident) ?? []), a]);
    for (const list of by.values()) {
      if (seen++ % 100) continue;
      const q = buildField(list, none, { relief: () => list[0].a.elevation, photo: () => null, wet: () => false });
      assert.ok(q.sheet.index.length > 0 && q.sheet.position.every(Number.isFinite) && q.lamps.every(Number.isFinite), list[0].id);
      done++;
    }
  }
  assert.ok(done > 90, `${done}`);
});
{
  const { ShaderLib } = await import('three');
  const { createSheetMaterial } = await import('../../lib/fly/finish/airports/sheet-shader.js');
  const { createMarksMaterial } = await import('../../lib/fly/finish/airports/marks-shader.js');
  // The standard's own lobe (three, BRDF_GGX) for an eye that looks 5 degrees down along the runway into a sun of 12: how bright it is beside the ground's own light.
  const shine = (f90, rough, albedo) => {
    const at = (d) => [Math.cos(d * rad), Math.sin(d * rad)], [lx, ly] = at(12), [vx, vy] = at(5), H = [lx - vx, ly + vy], h = Math.hypot(...H), nh = H[1] / h, vh = (-vx * H[0] + vy * H[1]) / h, a2 = rough ** 4;
    const F = 0.04 + (f90 - 0.04) * 2 ** ((-5.55473 * vh - 6.98316) * vh), D = a2 / Math.PI / (nh * nh * (a2 - 1) + 1) ** 2, V = 0.5 / (ly * Math.sqrt(a2 + (1 - a2) * vy * vy) + vy * Math.sqrt(a2 + (1 - a2) * ly * ly));
    return F * D * V / (albedo / Math.PI);
  };
  const f90 = (make, paved, rough) => {
    const s = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
    make({}).onBeforeCompile(s, {});
    const m = s.fragmentShader.match(/material\.specularF90 = mix\(material\.specularF90, mix\(([\d.]+), ([\d.]+), (\S+?)\), smoothstep\(\.55, \.85, material\.roughness\)\);/);
    if (!m) return 1;
    const t = Math.min(1, Math.max(0, (rough - 0.55) / 0.3)), k = t * t * (3 - 2 * t);
    return 1 + (+m[1] + (+m[2] - +m[1]) * paved - 1) * k;
  };
  ok('no airfield is a mirror: into a low sun grass keeps its own colour, dry paving glares no more than twice its own light, wet paving as before', () => {
    const grass = shine(f90(createSheetMaterial, 0, 0.97), 0.97, 0.14), stone = shine(f90(createSheetMaterial, 1, 0.9), 0.9, 0.29), line = shine(f90(createMarksMaterial, 1, 0.84), 0.84, 0.6);
    assert.ok(grass < 1.8, `grass ${grass.toFixed(2)} times its own light`);
    assert.ok(stone < 2 && line < 2, `paving ${stone.toFixed(2)}, lines ${line.toFixed(2)}`);
    assert.equal(f90(createSheetMaterial, 1, 0.34), 1);
  });
}
console.log(`airports field: ${n} checks passed`);
