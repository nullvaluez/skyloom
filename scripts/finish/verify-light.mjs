// FINISH LIGHT: the sun maps. Which maps are drawn when, what they hold, that their grids stand still, and that every lit
// material asks them. The lookup itself is judged on a page (.graphics-review/finish/light/t/sun-page.js).
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);
globalThis.window = { innerWidth: 5120, innerHeight: 1440, localStorage: { getItem: () => null }, matchMedia: () => ({ matches: false }), location: { search: '' }, __flyFinishLightOverride: { enabled: true, glass: true } };
const { Matrix4, PerspectiveCamera, Vector3 } = await import('three');
const { frameData, FRAME_GLSL } = await import('../../lib/fly/finish/image/frame-block.js');
const { gateShader } = await import('../../lib/fly/finish/image/shader-gate.js');
const { SUN_MAPS_ON } = await import('../../lib/fly/finish/light/gate.js');
const { HERO, MAPS, MAP_H, MAP_W, SUN_CELLS, SUN_FIELDS, sunGlsl, WAS } = await import('../../lib/fly/finish/light/sun-glsl.js');
const { createSunMaps } = await import('../../lib/fly/finish/light/sun.js');
let n = 0;
const check = (name, run) => { run(); n++; console.log(`PASS  ${name}`); };

check('the switch is on for a desktop, and the block holds the fields of the lookup', () => {
  assert.equal(SUN_MAPS_ON, true);
  for (const [k, size] of Object.entries(SUN_FIELDS)) assert.ok(FRAME_GLSL.includes(`vec4 ${k}${size > 1 ? `[${size}]` : ''};`), k);
});

const LIT = '#define varying in\n#define HIGH_PRECISION\nuniform mat4 viewMatrix;\nuniform bool receiveShadow;\nvoid main(){\nvec3 geometryPosition = - vViewPosition;\n\t\tgetDirectionalLightInfo( directionalLight, directLight );\n';
check('every lit material asks the maps, one that shows light from behind for that too, others nothing', () => {
  const out = gateShader(LIT), leaf = gateShader(`${LIT}vec3 through = material.diffuseContribution * directionalLights[0].color;}`);
  assert.equal(out.split('float flySunShadow(').length, 2);
  assert.ok(out.indexOf('float flySunShadow(') > out.indexOf('uniform mat4 viewMatrix;'));
  assert.ok(out.includes('directLight.color *= flySunLit;') && out.includes('flySunStepX = dFdx( geometryPosition )'));
  assert.ok(leaf.includes('#define FLY_SUN_THROUGH') && leaf.includes('directionalLights[0].color * flySunLit'));
  assert.ok(!gateShader('#define varying in\n#define HIGH_PRECISION\nvoid main(){}').includes('flySunMap'));
});

// A renderer that only counts.
const gl = new Proxy({ getExtension: () => ({ DEPTH_CLAMP_EXT: 1 }) }, { get: (t, k) => t[k] ?? (/^[A-Z_0-9]+$/.test(String(k)) ? String(k) : () => ({})) });
const drawn = [], bound = new Map(); let clock = 0, slow = 0; // slow: seconds a thing that is drawn takes
const renderer = {
  getContext: () => gl, domElement: { addEventListener() {}, removeEventListener() {} },
  properties: { get: (o) => { if (!bound.has(o)) bound.set(o, {}); return bound.get(o); } },
  state: { buffers: { depth: { getReversed: () => true, setMask() {} } }, activeTexture() {}, bindFramebuffer() {} },
  shadowMap: { render(lights, root) { if (lights[0]?.shadow?.camera) { drawn.push([lights[0].shadow.map, root.children.length]); clock += slow * root.children.length; } } },
};
const maps = createSunMaps(renderer), camera = new PerspectiveCamera(60, 32 / 9, 2.5, 6e5), anchor = { x: 8.2e6, z: 4.97e6 };
const real = performance.now.bind(performance); performance.now = () => clock * 1000;
const sun = (deg, az = -1.4) => new Vector3(Math.sin(az) * Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180), Math.cos(az) * Math.cos(deg * Math.PI / 180));
const frame = (over = {}) => {
  camera.updateMatrixWorld();
  maps.order({ scene: {}, camera, anchor, direction: sun(7), strength: 1, k: 1.32, vx: 0, vz: 0, dt: 1 / 60, cut: false, heights: () => [-10, 560], hero: () => null, wing: () => null, casters: { refresh() {}, take: () => [{ parent: { isScene: true } }], show() {}, release() {} }, ...over });
  renderer.shadowMap.render([], {}, camera);
  clock += 1 / 60;
  return [...maps.stats.last];
};
/** Where a scene point lies in map i: 0 the middle, 1 the edge. */
const at = (i, p) => {
  const m = maps.maps[i], q = p.clone().add(new Vector3(anchor.x, 0, anchor.z)).applyMatrix4(m.at);
  return { edge: Math.max(Math.abs(q.x) / m.hx, Math.abs(q.y) / m.hy), z: q.z / m.range };
};

check('after a cut every map is drawn at once, and each holds all it is there for', () => {
  camera.position.set(-266, 310, 262);
  assert.deepEqual(frame({ cut: true }).sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
  for (let i = 0; i < MAPS; i++) {
    const R = SUN_CELLS[i] * (MAP_W / 2) * 0.88 * 1.32;
    for (let a = 0; a < 16; a++) for (const y of [0, 250, 550]) {
      const h = Math.sqrt(R * R - (y - 310) ** 2); if (!(h > 0)) continue;
      const q = at(i, new Vector3(-266 + Math.cos(a) * h * 0.99, y, 262 + Math.sin(a) * h * 0.99));
      assert.ok(q.edge < 1 && q.z > 0 && q.z < 1, `map ${i}: ${JSON.stringify(q)}`);
    }
  }
});

check('what lies far down a low light is not asked of a fine map, though its frame holds it', () => {
  const p = new Vector3(-266, 20, 262).addScaledVector(sun(0), -1500), q = at(0, p);
  assert.ok(q.edge < 1 && q.z < 0, JSON.stringify(q)); // inside the frame, behind its far plane
  assert.ok(at(3, p).edge < 1 && at(3, p).z > 0, 'a coarser one knows it');
  assert.ok(sunGlsl().includes('land&&(q.z<0.'));
});

check('a resting eye draws a map about every tenth frame, and turning the head none', () => {
  let count = 0;
  for (let i = 0; i < 600; i++) { camera.rotation.y += 0.05; count += frame().length; }
  assert.ok(count > 20 && count < 90, `${count} in ten seconds`);
});

check('in flight at 250 m/s one map in four frames at most, never two in a frame, and the point below stays held', () => {
  let count = 0;
  for (let i = 0; i < 1200; i++) {
    camera.position.x += (250 * 1.32) / 60; camera.position.z -= (100 * 1.32) / 60;
    const last = frame({ vx: 250 * 1.32, vz: -100 * 1.32 }); count += last.length;
    if (i > 5) assert.ok(last.length <= 1, `${last}`);
    for (const m of [1, 2, 3, 5, 7]) assert.ok(at(m, new Vector3(camera.position.x, 20, camera.position.z)).edge < 0.98, `map ${m} in frame ${i}`);
  }
  assert.ok(count < 300, `${count} in twenty seconds`);
});

check('after a jump nothing of the old place passes over', () => {
  let i = 0; while (frameData.sunInfo[3] < 0 && i++ < 2000) { camera.position.x += 5; frame({ vx: 400 }); }
  assert.ok(frameData.sunInfo[3] >= 3, 'a far map is passing over');
  camera.position.x += 9000; frame({ cut: true });
  assert.equal(frameData.sunInfo[3], -2);
});

check('what was taken out with the group above it is not drawn any more', () => {
  drawn.length = 0; camera.position.x += 9000; // a cut draws only what is due
  frame({ cut: true, casters: { refresh() {}, take: () => [{ parent: { isScene: true } }, { parent: { parent: null } }], show() {}, release() {} } });
  assert.ok(drawn.length > 0 && drawn.every((d) => d[1] === 1), JSON.stringify(drawn.map((d) => d[1])));
});

check('a map of three hundred things takes several frames, in a layer nobody reads, and shows all of them at once', () => {
  slow = 2e-5; const crowd = Array.from({ length: 300 }, () => ({ parent: { isScene: true } })), casters = { refresh() {}, take: () => crowd, show() {}, release() {} };
  let most = 0, whole = 0;
  for (let i = 0; i < 240; i++) {
    const shown = new Set(maps.maps.map((m) => m.layer)); drawn.length = 0;
    whole += frame({ casters, vx: 200 }).length; camera.position.x += 200 / 60;
    most = Math.max(most, drawn.reduce((n, d) => n + d[1], 0));
    for (const [target] of drawn) assert.ok(!maps.maps.some((m) => shown.has(m.layer) && maps.layerOf(target) === m.layer), 'drawn into a map that is read');
  }
  slow = 0;
  assert.ok(most <= 96 && whole > 12, `${most} things in a frame, ${whole} maps`);
});

check('on the ground at walking pace the first map is for what stands before the window: 5 cm across, 15 cm along a light 27 degrees high, 80 m far', () => {
  const was = camera.position.clone(), wide = 2 * maps.maps[0].hx / MAP_W / 1.32, low = { low: true, direction: sun(26.6), heights: (x, z, r) => (r > 500 * 1.32 ? [-10, 560] : [-3, 35]) };
  camera.position.set(-266, 8, 262);
  for (let i = 0; i < 60; i++) frame({ ...low, cut: i === 0 });
  const [a, b] = maps.maps, along = (m) => (2 * m.hy) / MAP_H / 1.32 / Math.sin(26.6 * Math.PI / 180);
  assert.ok((2 * a.hx) / MAP_W / 1.32 < 0.05 && along(a) < 0.15 && a.cell * MAP_W * 0.44 > 78, `${along(a)}`);
  assert.ok((2 * b.hx) / MAP_W / 1.32 < 0.13 && along(b) < 0.35, `${along(b)}`);
  camera.position.copy(was); frame({ cut: true });
  assert.ok(Math.abs((2 * maps.maps[0].hx) / MAP_W / 1.32 - wide) < 1e-6, 'and in flight as before');
});

check('no point asks the old state of a map as if it were an aircraft', () => {
  // After the land come the aircraft (8) and the traffic (9). At 10 lies what a map was before: all it holds would throw a shadow on whatever lies behind it, for as long as a map passes over.
  const text = sunGlsl(), steps = text.slice(text.indexOf('for(int left='), text.indexOf('{', text.indexOf('for(int left=')));
  assert.match(steps, /&&s<n\+2;/); assert.equal(WAS, MAPS + 2);
});

check('a grid stands still: a map drawn again lies whole texels beside its last place', () => {
  const m = maps.maps[2], { x, y, hy } = m, tx = SUN_CELLS[2] * 1.32;
  camera.position.x += 400; frame({ vx: 0, vz: 0 }); while (m.x === x) frame();
  const steps = (m.x - x) / tx, rows = (m.y - y) / ((2 * m.hy) / MAP_H);
  assert.ok(Math.abs(steps - Math.round(steps)) < 1e-3, `${steps}`);
  if (m.hy === hy) assert.ok(Math.abs(rows - Math.round(rows)) < 1e-3, `${rows}`);
});

check('the block takes view space to the map, wherever the floating origin is', () => {
  frame();
  const p = new Vector3(camera.position.x + 100, 40, camera.position.z - 200), v = p.clone().applyMatrix4(camera.matrixWorldInverse), row = (r) => { const o = (3 * 3 + r) * 4, d = frameData.sunAt; return d[o] * v.x + d[o + 1] * v.y + d[o + 2] * v.z + d[o + 3]; };
  const q = p.clone().add(new Vector3(anchor.x, 0, anchor.z)).applyMatrix4(maps.maps[3].at);
  for (const [r, want] of [[0, q.x], [1, q.y], [2, q.z]]) assert.ok(Math.abs(row(r) - want) < 0.05, `${row(r)} ${want}`);
  assert.equal(frameData.sunTile[HERO * 4 + 3], -1);
});

check('every lens says that its map is kept, and the buildings then draw all of themselves', async () => {
  for (const m of [...maps.maps, maps.hero, maps.wing]) assert.equal(m.lens.userData.keeps, true);
  const { readFileSync } = await import('node:fs');
  assert.ok(readFileSync(new URL('../../lib/fly/architecture-draw-range.js', import.meta.url), 'utf8').includes('thrift && !shadowCamera?.userData?.keeps ?'));
});

check('the maps that are kept hold what stands, seen or not, and nothing that moves', async () => {
  const { createCasters } = await import('../../lib/fly/finish/light/casters.js'), { SceneIndex } = await import('../../lib/fly/finish/pace/scene.js');
  const { BoxGeometry, Group, Mesh, MeshStandardMaterial, OrthographicCamera, Scene } = await import('three');
  const box = (name) => Object.assign(new Mesh(new BoxGeometry(), new MeshStandardMaterial()), { name, castShadow: true });
  const scene = new Scene(), rig = new Group(), town = new Group(), hull = box('hero-skin'), old = box('fuselage'), seen = box('city-1'), behind = box('city-2'), taxi = box('live-type-3');
  rig.add(hull, old); town.add(seen, behind); scene.add(rig, town, taxi); scene.updateMatrixWorld();
  const index = new SceneIndex(scene), casters = createCasters({ flight: { playerRig: rig } }), own = scene.children;
  scene.children = [seen, hull, old, taxi]; // what three is given while it draws: the flat list of what this eye sees
  assert.equal(casters.refresh(scene, { x: 0, z: 0 }), true);
  scene.children = own;
  assert.deepEqual(casters.take(new OrthographicCamera(), 0.125, { x: 0, z: 0 }).map((o) => o.name), ['city-1', 'city-2']);
  casters.release(); index.dispose();
});

check('near glass asks the heights what it mirrors, far glass and other materials do not', async () => {
  const { townInGlass } = await import('../../lib/fly/finish/light/town-glass.js'), { readFileSync } = await import('node:fs');
  const text = readFileSync(new URL('../../lib/fly/finish/city/material.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n'), from = text.indexOf('const SURFACE = '), surface = text.slice(from, text.indexOf('\n`;', from));
  const out = townInGlass(surface); // throws when CITY has changed the lines it replaces
  assert.ok(out.includes('real = flyTownHit(-vViewPosition') && out.includes('if (known > .5)'));
  assert.ok(text.includes('distant ? SURFACE : townInGlass(SURFACE)'));
  const lit = gateShader(LIT.replace('void main(){', `void main(){\n${out}`));
  assert.equal(lit.split('vec3 flyTownHit(').length, 2);
  assert.ok(lit.indexOf('vec3 flyTownHit(') > lit.indexOf('float flySunShadow(') && !gateShader(LIT).includes('flyHeights'));
});

check('what is paved says that it is wet, in every text the ground has', async () => {
  const { readFileSync } = await import('node:fs'), text = readFileSync(new URL('../../lib/fly/earth-surface-material.js', import.meta.url), 'utf8');
  const ends = text.split("replace('#include <opaque_fragment>'").length - 1, said = text.split('#include <opaque_fragment>${').length - 1; // the last output, and the flag right behind it (light/wet-flag.js)
  assert.equal(ends, 2); assert.equal(said, ends); assert.equal(text.split('LAND_WET').length - 2, ends);
});

check('the streaks in a wet street are made of the lamps LAND and HOMES have, two to a strip, and come on with the windows', async () => {
  const { Traffic } = await import('../../lib/fly/finish/land/traffic.js'), { streetVertex, suburbVertex } = await import('../../lib/fly/finish/light/wet-lamps.js'), { createLampPoints } = await import('../../lib/fly/finish/homes/lamp-points.js'), { lampsLit } = await import('../../lib/fly/finish/land/night-palette.js');
  const text = streetVertex(new Traffic().lights.material.vertexShader); // throws when LAND has changed the lines it takes
  assert.ok(suburbVertex(createLampPoints({}).material.vertexShader).includes('wetStrip(at')); // and HOMES
  assert.ok(text.includes('carRead(gl_InstanceID)') && !text.includes('gl_VertexID >> 1') && !text.includes('sqrt(flyPointGain'));
  assert.deepEqual([[0.12, 0], [-0.052, 0.028], [-0.34, 1]].map(([y, night]) => Math.round(lampsLit({ sunDir: [0, y, 0], night }))), [0, 1, 1]);
});

check('a tile above the sea knows how deep its land goes, though three-tile says 0 and its skirt hangs below', async () => {
  const { createCasters } = await import('../../lib/fly/finish/light/casters.js'), { BufferAttribute, BufferGeometry, Mesh, Scene } = await import('three');
  const scene = new Scene(), tile = (z, heights) => {
    const g = new BufferGeometry(), drop = 2e5 / z ** 2, at = heights.flatMap((h, i) => [i / heights.length - 0.5, 0, h, i / heights.length - 0.5, 0, h - drop]); // a surface and its skirt
    g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.userData.surfaceMinZ = Math.min(0, ...heights);
    const t = Object.assign(new Mesh(), { isTile: true, isLeaf: true, z, loadState: 'loaded' }), m = new Mesh(g); m.rotation.x = -Math.PI / 2; m.scale.set(1000, 1000, 1); t.model = m; t.add(m); scene.add(t); scene.updateMatrixWorld(true);
    return t;
  };
  const low = (z, heights) => { scene.clear(); const casters = createCasters({ engine: { map: { rootTile: tile(z, heights) } } }); casters.refresh(scene, { x: 0, z: 0 }, true); return casters.heights(0, 0, 400, 0)[0]; };
  assert.equal(low(15, [270, 281, 300]), 270 - 10); // Ohio; ten metres of air below
  assert.equal(low(15, [1600, 1640]), 1600 - 10); // Denver
  assert.equal(low(14, [-20, 4]), -20 - 10); // what three-tile does know
  assert.equal(low(12, [300, 900, 1500, 2100, 2700, 3300]), 0 - 10); // as deep as its skirt: nobody can tell
});

check('a pane beside the aircraft finds in its picture what a mirror would show there, on both sides', async () => {
  const { createMirrorJet } = await import('../../lib/fly/finish/light/mirror-jet.js'), { runStages } = await import('../../lib/fly/finish/image/stages.js'), { Object3D, Scene } = await import('three');
  const rig = new Object3D(), heading = 0.7, X = new Vector3(Math.cos(heading), 0, Math.sin(heading)), back = new Vector3(-Math.sin(heading), 0, Math.cos(heading)); let lens = null;
  rig.position.set(120, 300, -80); rig.updateMatrixWorld(true);
  const flight = { playerRig: rig, pos: rig.position, heading }, gl = { capabilities: {}, state: { activeTexture() {} }, properties: { get: () => ({}) }, getContext: () => ({ bindTexture() {} }), getClearColor() {}, getClearAlpha: () => 0, setClearColor() {}, setRenderTarget() {}, clear() {}, render(_, c) { lens = c; } };
  const wall = (side) => ({ x: rig.position.x + X.x * 40 * side, z: rig.position.z + X.z * 40 * side, topY: 400, r: 10 }); // its face is 30 m away
  frameData.fieldUp[2] = 1;
  for (const side of [1, -1]) {
    const jet = createMirrorJet(gl, { flight, satBuildings: { queryColumns: () => [wall(side)] } }, () => {}), camera = new PerspectiveCamera();
    camera.position.copy(rig.position).addScaledVector(back, 22).addScaledVector(X, 3).setY(306); camera.updateMatrixWorld(true);
    for (let i = 0; i < 40; i++) runStages(330, 331, { scene: new Scene(), camera, view: { dt: 0.05 } });
    const j = frameData.jet, R = new Vector3(j[4], j[5], j[6]), U = new Vector3(j[8], j[9], j[10]), F = U.clone().cross(R), eye = camera.position.clone().sub(rig.position); assert.equal(j[7], 1);
    for (const [wallAt, u, v] of [[side, 0.2, 0.1], [side, -0.3, -0.15], [-side, 0.25, 0.05]]) { // the last: a wall as far away on the other side, which shows the other half
      const Q = R.clone().multiplyScalar(u * j[3]).addScaledVector(U, v * j[3]); if (wallAt !== side) Q.addScaledVector(X, -2 * Q.dot(X));
      const seen = Q.clone().addScaledVector(X, 2 * (30 * wallAt - Q.dot(X))), way = seen.clone().sub(eye), pane = eye.clone().addScaledVector(way, (30 * wallAt - eye.dot(X)) / way.dot(X)), d = way.normalize(); d.addScaledVector(X, -2 * d.dot(X));
      const o = pane.clone(); if (d.dot(X) * F.dot(X) < 0) for (const w of [o, d]) w.addScaledVector(X, -2 * w.dot(X)); // as flyJetSeen (town-glass.js)
      const e = o.addScaledVector(d, -o.dot(F) / d.dot(F)); assert.ok(Math.abs(e.dot(R) / j[3] - u) < 0.01 && Math.abs(e.dot(U) / j[3] - v) < 0.01, `${e.dot(R) / j[3]} ${e.dot(U) / j[3]}`);
      if (wallAt === side) { const n = Q.clone().add(rig.position).project(lens); assert.ok(Math.abs(n.x / 2 - u) < 1e-4 && Math.abs(n.y / 2 - v) < 1e-4, `${n.x / 2} ${n.y / 2}`); }
    }
    jet.dispose();
  }
  frameData.fieldUp[2] = 0;
});

check('high above everything the fine maps rest, and without a sun nothing is asked', () => {
  camera.position.y = 9500; for (let i = 0; i < 30; i++) frame();
  assert.deepEqual(maps.maps.map((m) => m.live), [false, false, false, false, false, true, true, true]);
  maps.off(); frame();
  assert.equal(frameData.sunInfo[1], 1);
  maps.off(); assert.equal(frameData.sunInfo[1], 0);
});
performance.now = real; maps.dispose(); void new Matrix4();
// The shade of far trees, and the map of the woods that the ground reads: a renderer that draws nothing, one tile of trees, an origin far away.
{
  const { TreeShade } = await import('../../lib/fly/finish/light/tree-shade.js'), { CanopyMap } = await import('../../lib/fly/finish/nature/canopy-map.js');
  const { WebGLRenderTarget } = await import('three'); void WebGLRenderTarget;
  const seen = [], u = (value) => ({ value }), forest = Object.fromEntries(['uWfRows', 'uWfTable', 'uWfCover', 'uWfTile', 'uWfTileB', 'uWfHand', 'uWfCoverAt'].map((k) => [k, u(null)]));
  const quiet = { ...renderer, autoClear: true, getRenderTarget: () => null, setRenderTarget() {}, getClearColor: (c) => c, getClearAlpha: () => 0, setClearColor() {}, clear() {}, render(scene) { seen.push(scene.children[0]._multiDrawCount); } };
  const k = 1.3, anchor = { x: -9.2e6, z: -4.9e6 }, eye = new Vector3(-160, 850, 150), tile = { ring: 'near', slot: 0, state: 'live', birth: 1, line: 0, start: 0, nLines: 12, cx: anchor.x + 300, cz: anchor.z - 500, span: 2446 };
  const tiles = new Map([['a', tile]]), canopy = new CanopyMap(forest), shade = new TreeShade(forest), way = [Math.sin(0.6), -Math.cos(0.6)];
  const run = (o, now) => shade.update(quiet, { tiles, eye: o.eye, ax: o.ax, az: o.az, k, way, ground: 260, weight: 1, hurry: true, now, dt: 0.02, cast: [260, 400] });
  const place = (p, o) => { const T = frameData.tree, x = p[0] * k + T[8] * (p[1] - T[10]) - 0, z = p[2] * k + T[9] * (p[1] - T[10]); void o; return [x * T[0] + z * T[1] + T[2], x * T[4] + z * T[5] + T[6]]; };
  check('the ground knows of the trees round the eye, wherever the floating origin is', () => {
    canopy.update(quiet, tiles, eye, anchor.x, anchor.z, k, 10, 0.02, 1); assert.equal(seen.pop(), 1);
  });
  check('a far tree shades the place its light would fall on, one behind does not, and the picture stays where it is when the origin moves', () => {
    frameData.sunDir.set([-0.36, 0.39, 0.847]); frameData.sunE.set([5, 4.5, 3.5]); run({ eye, ax: anchor.x, az: anchor.z }, 10);
    assert.equal(frameData.tree[25], 1); assert.equal(seen.pop(), 1);
    const crown = [200, 268, -900], d = 8 / 0.39, foot = [200 + 0.36 * d, 260, -900 - 0.847 * d], a = place(crown), b = place(foot);
    assert.ok(Math.hypot((a[0] - b[0]) * 9200, (a[1] - b[1]) * 9200) < 0.5, 'the crown and the end of its shadow are one place in the picture'); assert.ok(a.every((v) => v > 0.05 && v < 0.95));
    const eyeAt = place([eye.x / k, 260, eye.z / k]); assert.ok(eyeAt.every((v) => v > 0.2 && v < 0.8), 'and the eye stands well inside it');
    const by = 45056, moved = { eye: new Vector3(eye.x - by, eye.y, eye.z), ax: anchor.x + by, az: anchor.z }; run(moved, 10.1); const c = place([crown[0] - by / k, crown[1], crown[2]]); assert.ok(Math.hypot(a[0] - c[0], a[1] - c[1]) < 1e-3);
  });
  check('its grid stands still: drawn again farther on it lies whole texels beside its last place', () => {
    const p = [500, 250, -1500], home = { eye, ax: anchor.x, az: anchor.z }; run(home, 29); const was = place(p); seen.length = 0; eye.x += 1234.5; eye.z -= 987.6; for (let t = 0; t < 60; t++) run(home, 60 + t / 60); assert.equal(seen.pop(), 1); const now = place(p), du = (now[0] - was[0]) * 4096, dv = (now[1] - was[1]) * 2048;
    assert.ok(Math.abs(du) + Math.abs(dv) > 100 && Math.abs(du - Math.round(du)) < 0.02 && Math.abs(dv - Math.round(dv)) < 0.02, `${du} ${dv}`);
  });
  check('the ground and the homes ask for that shade, what flies does not', () => {
    const land = gateShader(LIT.replace('void main(){', 'uniform sampler2D uEarthClasses;\nvoid main(){')); assert.ok(land.includes('#define FLY_UNDER_TREES') && land.includes('float flyAbove=0.;')); assert.ok(!gateShader(LIT).includes('#define FLY_UNDER_TREES'));
  });
}
console.log(`${n} checks passed`);
