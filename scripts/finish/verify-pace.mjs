/**
 * PACE: the short way to a draw call must draw what three draws.
 *
 * One random scene, two renderers over recording contexts (fixtures/recording-gl.mjs): one plain, one with
 * lib/fly/finish/pace/submit.js. Between frames the scene changes in every way the game changes it. Draw for
 * draw, program, uniform values, textures, buffers and state must be equal; only draws of nothing may be missing.
 */
import { register } from 'node:module';
import assert from 'node:assert/strict';
register('../_node-resolve.mjs', import.meta.url);
const T = await import('three');
const { recordingCanvas } = await import('./fixtures/recording-gl.mjs');
const { installSubmit } = await import('../../lib/fly/finish/pace/submit.js');
const { installScene, sceneIndex } = await import('../../lib/fly/finish/pace/scene.js');
const { installLinks } = await import('../../lib/fly/finish/pace/links.js');
const { auditDraws, auditScene } = (await import('./pace-audit.cjs')).default;

let failed = 0, passed = 0;
const check = (name, ok, more = '') => { if (ok) { passed++; console.log(`  ok   ${name}`); } else { failed++; console.log(`  FAIL ${name} ${more}`); } };
const random = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const make = (lane) => {
  const canvas = recordingCanvas(), renderer = new T.WebGLRenderer({ canvas, context: canvas.getContext(), reversedDepthBuffer: true });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  renderer.debug.checkShaderErrors = false;
  return { renderer, draws: canvas.gl.draws, faults: canvas.gl.faults, lane: lane ? installSubmit(renderer) : null };
};

/** A world like ours: ground tiles that are clones with shared and own uniforms, chunks on one material, instances, glass, lines. */
function world(rnd) {
  const scene = new T.Scene(), group = new T.Group(); scene.add(group);
  const sun = new T.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.position.set(30, 60, 20); sun.shadow.mapSize.set(256, 256); scene.add(sun, sun.target, new T.HemisphereLight(0x88aaff, 0x443322, 0.6));
  scene.fog = new T.FogExp2(0xaabbcc, 0.001);
  const tex = (n = 4) => { const t = new T.DataTexture(new Uint8Array(n * n * 4), n, n); t.needsUpdate = true; return t; };
  const shared = { uTime: { value: 0 }, uSun: { value: new T.Vector3(0, 1, 0) }, uLight: { value: new T.Vector4(1, 0, 0, 1) }, uBorn: { value: new Float32Array(16) }, uCliffs: { value: Array.from({ length: 4 }, () => new T.Vector4()) },
    uAtlas: { value: tex(8) }, uClasses: { value: tex(8) }, uOn: { value: 1 }, uPhase: { value: new T.Vector2() } };
  const decl = 'uniform float uTime;uniform vec3 uSun;uniform vec4 uLight;uniform float uBorn[16];uniform vec4 uCliffs[4];uniform sampler2D uAtlas;uniform sampler2D uClasses;uniform float uOn;uniform vec2 uPhase;uniform vec4 uTileXf;uniform float uHasRelief;uniform sampler2D uRelief;\n';
  const box = () => { const g = new T.BoxGeometry(1 + rnd(), 1 + rnd(), 1 + rnd()); return rnd() < 0.3 ? g.toNonIndexed() : g; };
  const ground = new T.MeshStandardMaterial({ roughness: 0.9 }), tiles = [], chunks = [], others = [];
  const tileMaterial = () => {
    const m = ground.clone(), own = { uTileXf: { value: new T.Vector4(rnd(), rnd(), 1, 1) }, uHasRelief: { value: rnd() < 0.5 ? 1 : 0 }, uRelief: { value: tex(2) } };
    m.map = tex(); m.userData.own = own;
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, shared, own); s.fragmentShader = decl + s.fragmentShader; };
    m.customProgramCacheKey = () => 'ground';
    return m;
  };
  const place = (o) => { o.position.set((rnd() - 0.5) * 80, (rnd() - 0.5) * 30, -20 - rnd() * 80); o.castShadow = rnd() < 0.5; o.receiveShadow = rnd() < 0.8; group.add(o); return o; };
  for (let i = 0; i < 14; i++) tiles.push(place(new T.Mesh(new T.PlaneGeometry(4, 4, 2, 2), tileMaterial())));
  const facade = new T.MeshStandardMaterial({ map: tex(), vertexColors: true, roughness: 0.6 });
  facade.onBeforeCompile = (s) => { Object.assign(s.uniforms, shared, { uNight: { value: 0.25 } }); s.fragmentShader = decl + 'uniform float uNight;\n' + s.fragmentShader; };
  facade.customProgramCacheKey = () => 'facade';
  for (let i = 0; i < 12; i++) {
    const g = box(); g.setAttribute('color', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.5), 3));
    const m = place(new T.Mesh(g, facade)); chunks.push(m);
    if (i % 3 === 0) { // the game draws a chunk in several ranges from its own hook
      m.userData.paceRange = true;
      m.onBeforeRender = (r, sc, cam, geo, mat) => { const all = geo.index?.count ?? geo.attributes.position.count; geo.setDrawRange(0, 12); m.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, m.matrixWorld); m.normalMatrix.getNormalMatrix(m.modelViewMatrix); r.renderBufferDirect(cam, sc, geo, mat, m, null); geo.setDrawRange(18, rnd.hold > 0.5 ? 0 : Math.min(6, all - 18)); };
      m.onAfterRender = () => m.geometry.setDrawRange(0, Infinity);
    }
  }
  // A hook that writes into a uniform all four materials share, just before its own object is drawn.
  const live = { uK: { value: 0 } };
  for (let i = 0; i < 4; i++) {
    const hooked = new T.MeshLambertMaterial({ color: 0x668844 });
    hooked.onBeforeCompile = (s) => { Object.assign(s.uniforms, live); s.fragmentShader = 'uniform float uK;\n' + s.fragmentShader; }; hooked.customProgramCacheKey = () => 'hooked';
    const m = place(new T.Mesh(box(), hooked)); m.onBeforeRender = () => { live.uK.value = i * 0.1; }; others.push(m);
  }
  for (let i = 0; i < 3; i++) { const m = place(new T.InstancedMesh(box(), new T.MeshStandardMaterial({ color: 0x336633 }), 8)); m.count = i * 3; m.frustumCulled = false; if (i === 1) m.setColorAt(0, new T.Color(1, 0, 0)); others.push(m); }
  for (let i = 0; i < 3; i++) { const g = new T.InstancedBufferGeometry().copy(new T.BoxGeometry(1, 1, 1)); g.setAttribute('aBase', new T.InstancedBufferAttribute(new Float32Array(20), 2)); g.instanceCount = i * 4; others.push(place(Object.assign(new T.Mesh(g, others[0].userData.fill ??= new T.ShaderMaterial({ uniforms: { uA: { value: 1 }, uT: { value: tex() }, ...shared }, vertexShader: 'attribute vec2 aBase;void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position+aBase.xyx,1.);}', fragmentShader: decl.replace(/uniform vec4 uTileXf.*$/m, '') + 'uniform float uA;uniform sampler2D uT;void main(){gl_FragColor=vec4(uA);}' })), { frustumCulled: false }))); }
  for (let i = 0; i < 4; i++) others.push(place(new T.Mesh(box(), new T.MeshBasicMaterial({ color: 0xff8800, transparent: true, opacity: 0.4 + i * 0.1, side: i === 1 ? T.DoubleSide : T.FrontSide, depthWrite: i > 1, blending: i === 2 ? T.AdditiveBlending : T.NormalBlending, map: i === 3 ? tex() : null }))));
  others.push(place(new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(1, 1, 1)]), new T.LineBasicMaterial())), place(new T.Points(box(), new T.PointsMaterial())));
  // Many pieces of one mesh in one call, as the trees and LANDMARKS' towers have it: three's way to its multi-draw, with a program that knows nothing of it. One shares its material with an ordinary mesh.
  for (let i = 0; i < 2; i++) {
    const m = new T.MeshStandardMaterial({ map: tex() }), o = place(new T.Mesh(i ? new T.BoxGeometry(1, 1, 1).toNonIndexed() : new T.BoxGeometry(1, 1, 1), m));
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, shared); s.vertexShader = `#undef USE_BATCHING\n${s.vertexShader}`; s.fragmentShader = decl + s.fragmentShader; }; m.customProgramCacheKey = () => 'pieces';
    Object.assign(o, { isBatchedMesh: true, _matricesTexture: null, _indirectTexture: null, _colorsTexture: null, colorTexture: null, _multiDrawStarts: new Int32Array([0, 12, 24, 6]), _multiDrawCounts: new Int32Array([6, 3, 6, 3]), _multiDrawCount: 2 + i }); o.userData.pieces = true; others.push(o);
    if (i) others.push(place(new T.Mesh(box(), m)));
  }
  // Geometry without a position, addressed by the draw range alone, as LAND's painter has it; one with an index, one that says nothing about its length.
  const list = new T.InterleavedBuffer(new Float32Array(240), 4), paint = new T.RawShaderMaterial({ glslVersion: T.GLSL3, uniforms: { uA: { value: 0 } }, vertexShader: 'in vec4 aPoint;uniform float uA;void main(){gl_Position=aPoint+uA;}', fragmentShader: 'precision highp float;out vec4 c;void main(){c=vec4(1.);}' });
  for (const [from, n, index] of [[0, 12], [12, 30], [0, 9, [0, 1, 2, 2, 1, 3]], [0, Infinity]]) { const g = new T.BufferGeometry().setAttribute('aPoint', new T.InterleavedBufferAttribute(list, 4, 0)); g.setDrawRange(from, n); if (index) g.setIndex(index); const m = place(new T.Mesh(g, paint)); m.frustumCulled = m.castShadow = false; others.push(m); }
  const wire = place(new T.Mesh(box(), new T.MeshBasicMaterial({ wireframe: true }))); wire.geometry.setDrawRange(0, 12); others.push(wire);
  const multi = place(new T.Mesh(new T.BoxGeometry(2, 2, 2), Array.from({ length: 6 }, (_, i) => (i % 2 ? facade.clone() : new T.MeshPhysicalMaterial({ clearcoat: 0.5, color: i * 1000 }))))); multi.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(72).fill(1), 3)); others.push(multi);
  // Lacquer, silk and brushed metal: what live aircraft and one's own are made of. The last one has a map that only three knows.
  for (const more of [{ clearcoat: 0.5, clearcoatRoughness: 0.2 }, { clearcoat: 1 }, { sheen: 1, sheenColor: 0x223344 }, { iridescence: 0.4 }, { anisotropy: 0.5, anisotropyRotation: 1 }, { clearcoat: 0.3, clearcoatMap: tex() }]) others.push(place(new T.Mesh(box(), new T.MeshPhysicalMaterial({ color: 0x8899aa, ...more }))));
  // Two that share a buffer, one of which goes away again and again (homes and their guests).
  const host = place(new T.Mesh(new T.BoxGeometry(2, 1, 1), new T.MeshStandardMaterial({ color: 0x88aa22 }))), guest = place(new T.Mesh(new T.BoxGeometry(1, 2, 1), new T.MeshStandardMaterial({ color: 0x22aa88 })));
  guest.geometry.setAttribute('uv', host.geometry.attributes.uv); guest.frustumCulled = host.frustumCulled = guest.castShadow = host.castShadow = false; others.push(host, guest); // no shadow: three's one depth material takes a picture along or not, whoever came first
  const nested = place(new T.Mesh(box(), new T.MeshStandardMaterial({ color: 0x2244ff })));
  return { scene, group, sun, shared, tiles, chunks, facade, others, nested, tex, tileMaterial, box, place, host, guest };
}

/** One thing the game does between two frames. */
function change(w, rnd) {
  const pick = (a) => a[Math.floor(rnd() * a.length)], n = Math.floor(rnd() * 28);
  if (n === 0) w.shared.uTime.value += 0.016;
  else if (n === 1) w.shared.uSun.value.set(rnd(), rnd(), rnd());
  else if (n === 2) { w.shared.uBorn.value[3] = rnd(); w.shared.uCliffs.value[1].x = rnd(); }
  else if (n === 3) w.shared.uAtlas.value = w.tex(8);
  else if (n === 4) w.shared.uClasses.value.needsUpdate = true;
  else if (n === 5) { const m = pick(w.tiles).material; m.userData.own.uTileXf.value.x = rnd(); m.userData.own.uHasRelief.value = rnd(); }
  else if (n === 6) pick(w.tiles).material.userData.own.uRelief.value = rnd() < 0.3 ? null : w.tex(2);
  else if (n === 7) { const m = pick(w.tiles).material; m.map.offset.x = rnd(); m.color.setRGB(rnd(), 1, 1); }
  else if (n === 8) pick(w.tiles).material.map = w.tex();
  else if (n === 9) { const t = pick(w.tiles); w.group.remove(t); t.geometry.dispose(); t.material.dispose(); w.tiles[w.tiles.indexOf(t)] = w.place(new T.Mesh(new T.PlaneGeometry(4, 4, 2, 2), w.tileMaterial())); }
  else if (n === 10) { const c = pick(w.chunks), g = c.geometry; g.setAttribute('color', g.attributes.color.clone()); }
  else if (n === 11) { const c = pick(w.chunks), g = c.geometry; if (g.index) { if (rnd() < 0.5) g.setIndex(Array.from(g.index.array).reverse()); else g.index.needsUpdate = true; } }
  else if (n === 12) { w.facade.roughness = rnd(); w.facade.opacity = rnd(); }
  else if (n === 13) w.facade.needsUpdate = true;
  else if (n === 14) w.sun.intensity = 1 + rnd();
  else if (n === 15) { if (w.fill?.parent) w.scene.remove(w.fill); else w.scene.add((w.fill = new T.DirectionalLight(0xff0000, rnd()))); }
  else if (n === 16) w.scene.fog = w.scene.fog ? null : new T.FogExp2(0x112233, 0.002);
  else if (n === 17) { const i = pick(w.others.filter((o) => o.isInstancedMesh)); i.count = Math.floor(rnd() * 8); i.instanceMatrix.needsUpdate = true; if (rnd() < 0.2) i.instanceMatrix = i.instanceMatrix.clone(); }
  else if (n === 18) { const o = pick([...w.chunks, ...w.others, ...w.tiles]); o.visible = !o.visible; }
  else if (n === 19) { const o = pick([...w.chunks, ...w.tiles]); o.position.x += rnd() - 0.5; o.receiveShadow = rnd() < 0.5; o.scale.x = rnd() < 0.2 ? -1 : 1; }
  else if (n === 20) pick(w.others).geometry?.setDrawRange?.(0, rnd() < 0.5 ? 0 : Infinity);
  else if (n === 21) pick(w.others.filter((o) => o.isInstancedMesh)).dispose(); // gives its buffers back and is drawn on
  else if (n === 23) { const a = pick(w.chunks).geometry.attributes.position, i = Math.floor(rnd() * a.count); a.setX(i, rnd()); if (rnd() < 0.5) a.addUpdateRange(3 * i, 3); a.needsUpdate = true; }
  else if (n === 24) { const i = pick(w.others.filter((o) => o.isInstancedMesh)); i.setMatrixAt(0, new T.Matrix4().makeTranslation(rnd(), rnd(), rnd())); i.instanceMatrix.needsUpdate = true; if (i.instanceColor) { i.instanceColor.setX(0, rnd()); i.instanceColor.needsUpdate = true; } }
  else if (n === 25) { const { uv } = w.guest.geometry.attributes; w.guest.geometry.dispose(); if (rnd() < 0.5) { w.guest.geometry = new T.BoxGeometry(1, 2, 1 + rnd()); w.guest.geometry.setAttribute('uv', uv); } }
  else if (n === 26) { const { uv } = w.host.geometry.attributes; uv.setX(1, rnd()); uv.needsUpdate = true; if (rnd() < 0.4) w.host.material = new T.MeshLambertMaterial({ map: w.tex(), color: 0x112233 }); }
  else if (n === 27) { const o = pick([...w.chunks, ...w.tiles]); o.renderOrder = Math.floor(rnd() * 3) - 1; }
  else if (n === 22) { const o = pick(w.others.filter((x) => x.userData.pieces)); o._multiDrawCount = Math.floor(rnd() * 5); o._multiDrawStarts[1] = 3 * Math.floor(rnd() * 8); }
  else { const o = pick(w.others.filter((x) => x.material?.isMaterial)); o.material.opacity = rnd();
    if (o.material.isMeshPhysicalMaterial) { const m = o.material; m.specularIntensity = rnd(); m.specularColor.setRGB(rnd(), 1, 1); m.ior = 1 + rnd(); if (m.clearcoat > 0) m.clearcoatRoughness = rnd(); if (m.anisotropy > 0) m.anisotropyRotation = rnd(); if (rnd() < 0.3) m.clearcoat = rnd() < 0.5 ? 0 : rnd(); } if (o.material.uniforms?.uA) o.material.uniforms.uA.value = rnd(); }
}

const empty = (d) => (d.call.includes('Elements') ? d.args[1] : d.args[2]) === 0; // three asks for no pieces only by itself
/**
 * Targets and pictures without an array have a number, in the order in which they were made. three makes the program of an object with nothing to draw
 * and binds what belongs to it, the lane does not: from then on all its numbers are smaller. So a number says nothing by itself: what counts is that
 * f34 of three is f33 of the lane at every use, and that nothing else is.
 */
function handles() {
  const there = new Map(), back = new Map(), NAME = /\b[ft]\d+\b/g;
  const one = (x, y) => { if (!there.has(x) && !back.has(y)) { there.set(x, y); back.set(y, x); } return there.get(x) === y && back.get(y) === x; };
  const same = (x, y) => { if (typeof x !== 'string' || typeof y !== 'string') return x === y; const a = x.match(NAME) ?? [], b = y.match(NAME) ?? []; return a.length === b.length && x.replace(NAME, '#') === y.replace(NAME, '#') && a.every((n, i) => one(n, b[i])); };
  return Object.assign(same, { there });
}
{
  const same = handles();
  check('a number counts through its use: f34 is f33 always, and nothing else is', same('f34', 'f33') && same('t2,f34', 't9,f33') && !same('f34', 'f34') && !same('f33', 'f33') && !same('t2', 't2') && !same('Uint8Array#3', 'Uint8Array#4') && same('canvas', 'canvas'));
}
// three leaves the normal matrix of the last main pass in place for the shadows. With two renderers on one scene that is the other one's.
function compare(a, b, label, same, shadowNormals = true) {
  const A = a.filter((d) => !empty(d)), B = b.filter((d) => !empty(d));
  if (A.length !== B.length) { if (process.env.PACE_DEBUG) { const f = (d) => d.map((x) => `${x.target}:${x.program.length}:${x.index ?? x.buffers.map((b) => b[2])[0]}`), p = f(A), q = f(B); console.log('only three:', p.filter((x) => !q.includes(x))); console.log('only the lane:', q.filter((x) => !p.includes(x))); } return `${label}: ${A.length} draws by three, ${B.length} by the lane`; }
  for (let i = 0; i < A.length; i++) {
    const x = A[i], y = B[i];
    if (x.program !== y.program && process.env.PACE_DEBUG) { const p = x.program.split('\n'), q = y.program.split('\n'); let n = 0; for (let j = 0; j < Math.max(p.length, q.length) && n < 8; j++) if (p[j] !== q[j]) { n++; console.log(j, '<', p[j], '>', q[j]); } console.log(A.map((d) => d.program.length + (empty(d) ? '-' : '')).join(' ')); console.log(B.map((d) => d.program.length).join(' ')); }
    // The edges of a wireframe are made by each renderer for itself: its lines (mode 1) have an index of their own.
    for (const k of ['call', 'program', 'target', 'state', 'index']) if (!(k === 'target' ? same(x[k], y[k]) : x[k] === y[k]) && !(k === 'index' && x.args[0] === 1)) return `${label}, draw ${i}: ${k} ${k === 'program' ? 'differs' : `${x[k]} | ${y[k]}`}`;
    if (JSON.stringify(x.args) !== JSON.stringify(y.args)) return `${label}, draw ${i}: arguments ${x.args} | ${y.args}`;
    if (JSON.stringify(x.buffers) !== JSON.stringify(y.buffers)) return `${label}, draw ${i}: buffers ${JSON.stringify(x.buffers)} | ${JSON.stringify(y.buffers)}`;
    for (const k of Object.keys(x.uniforms)) if ((shadowNormals || k !== 'normalMatrix' || x.target === 'canvas') && !same(typeof x.uniforms[k] === 'string' ? x.uniforms[k] : JSON.stringify(x.uniforms[k]), typeof y.uniforms[k] === 'string' ? y.uniforms[k] : JSON.stringify(y.uniforms[k]))) return `${label}, draw ${i}: ${k} ${JSON.stringify(x.uniforms[k])} | ${JSON.stringify(y.uniforms[k])}`;
  }
  return null;
}

const SEEDS = Number(process.env.PACE_SEEDS || 12), FRAMES = Number(process.env.PACE_FRAMES || 24);
let problem = null, renamed = 0, handled = 0, faults = 0, short = 0, long = 0, skipped = 0, total = 0; const why = {};
for (let seed = 1; seed <= SEEDS && !problem; seed++) {
  const rnd = random(seed * 7919), w = world(rnd), a = make(false), b = make(true), camera = new T.PerspectiveCamera(60, 16 / 9, 0.1, 2000), mirror = new T.PerspectiveCamera(40, 1, 0.1, 500);
  // three learns a camera's depth direction while it draws with it the first time; the two renderers share the cameras.
  for (const c of [camera, mirror, w.sun.shadow.camera]) { c._reversedDepth = true; c.updateProjectionMatrix(); }
  mirror.position.set(3, -4, 5);
  const targets = [a, b].map(() => new T.WebGLRenderTarget(64, 64, { type: T.HalfFloatType })), inner = [a, b].map(() => new T.WebGLRenderTarget(32, 32));
  const doNested = rnd() < 0.5, same = handles();
  for (let frame = 0; frame < FRAMES && !problem; frame++) {
    for (let i = Math.floor(rnd() * 5); i > 0; i--) change(w, rnd);
    rnd.hold = rnd(); camera.position.x = Math.sin(frame) * 3; camera.updateMatrixWorld(); mirror.updateMatrixWorld();
    [a, b].forEach((r, side) => {
      r.draws.length = 0;
      let within = false;
      w.nested.onBeforeRender = (R, sc) => { if (!doNested || within) return; within = true; const t = R.getRenderTarget(); R.setRenderTarget(inner[side]); R.render(sc, mirror); R.setRenderTarget(t); within = false; };
      r.renderer.setRenderTarget(targets[side]); r.renderer.render(w.scene, camera);
      r.renderer.setRenderTarget(null); r.renderer.render(w.scene, camera);
      if (frame % 3 === 0) r.renderer.render(w.scene, mirror);
    });
    total += a.draws.length;
    problem = compare(a.draws, b.draws, `seed ${seed} frame ${frame}`, same);
  }
  renamed += [...same.there].filter(([x, y]) => x !== y).length; handled += same.there.size;
  short += b.lane.stats.short; long += b.lane.stats.long; skipped += b.lane.stats.empty; faults += b.faults.length;
  for (const [k, v] of Object.entries(b.lane.stats.why)) why[k] = (why[k] ?? 0) + v;
}
check(`every draw equal, ${SEEDS} worlds of ${FRAMES} frames, ${total} draws; ${renamed} of ${handled} targets and empty pictures have another number`, !problem, problem);
check('nothing is bound that has been deleted', faults === 0, `${faults} times`);
// This world shows every material to the canvas and to a target and switches lights: far more changes than the game makes.
check('a good part takes the short way', short > 0.25 * long, `${short} short, ${long} long`);

// Full-screen triangles between the renders of a world (finish/image/quad.js and its like): a render of one is its draw alone, and what is not that simple goes three's way.
{
  let bad = null, quads = 0, slow = 0; const seen = new Set();
  for (let seed = 1; seed <= 6 && !bad; seed++) {
    const rnd = random(seed * 104729), w = world(rnd), a = make(false), b = make(true), camera = new T.PerspectiveCamera(60, 16 / 9, 0.1, 2000), flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), same = handles();
    camera._reversedDepth = true; camera.updateProjectionMatrix(); flat._reversedDepth = rnd() < 0.5; flat.updateProjectionMatrix();
    const lane = installScene(b.renderer, w.scene), shared = { uTime: { value: 0 }, uRow: { value: [new T.Vector2(1, 2), new T.Vector2(3, 4)] }, uFar: { value: [new T.Vector3(1, 2, 3), new T.Vector3()] }, uTint: { value: [new T.Color(1, 0, 0), new T.Color(0, 1, 0)] }, uFour: { value: [new T.Vector4(), new T.Vector4(1, 1, 1, 1)] }, uNumbers: { value: new Float32Array(8) } };
    const sides = [a, b].map(() => ({ one: new T.WebGLRenderTarget(64, 64, { type: T.HalfFloatType }), small: new T.WebGLRenderTarget(16, 16), mip: new T.WebGLRenderTarget(32, 32, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }) }));
    const triangle = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const quad = (i) => { const own = { uK: { value: i }, uFrom: { value: null } }, material = new T.RawShaderMaterial({ glslVersion: T.GLSL3, uniforms: { ...shared, ...own }, blending: T.NoBlending, depthTest: false, depthWrite: false, vertexShader: 'in vec3 position;void main(){gl_Position=vec4(position,1.);}',
      fragmentShader: `precision highp float;uniform float uTime;uniform vec2 uRow[2];uniform vec3 uFar[2];uniform vec3 uTint[2];uniform vec4 uFour[2];uniform vec4 uNumbers[2];uniform float uK;uniform sampler2D uFrom;out vec4 c;void main(){c=vec4(${i}.);}` }), scene = new T.Scene(), mesh = new T.Mesh(triangle, material); scene.matrixWorldAutoUpdate = false; mesh.frustumCulled = false; scene.add(mesh); return { scene, material, mesh, own }; };
    const Q = Array.from({ length: 5 }, (_, i) => quad(i % 3)); // two pairs share a program
    for (let frame = 0; frame < 24 && !bad; frame++) {
      for (let i = Math.floor(rnd() * 3); i > 0; i--) change(w, rnd);
      const plan = Array.from({ length: 9 }, () => [Math.floor(rnd() * 5), Math.floor(rnd() * 4), rnd() < 0.15, rnd()]), n = Math.floor(rnd() * 9), v = rnd();
      if (n === 0) shared.uTime.value = v; else if (n === 1) shared.uRow.value[1].x = v; else if (n === 2) shared.uFar.value[0].z = v; else if (n === 3) shared.uTint.value[1].b = v; else if (n === 4) shared.uFour.value[0].w = v; else if (n === 5) shared.uNumbers.value[3] = v;
      else if (n === 6) shared.uFour.value = [new T.Vector4(v), new T.Vector4()]; else if (n === 7) Q[2].material.needsUpdate = true; else Q[1].mesh.onBeforeRender = v < 0.5 ? () => { Q[1].own.uK.value = v; } : T.Object3D.prototype.onBeforeRender;
      const fresh = rnd() < 0.3 ? w.tex(2) : null; camera.position.x = frame * 0.1; camera.updateMatrixWorld();
      [a, b].forEach((r, side) => {
        r.draws.length = 0; const T3 = sides[side];
        plan.forEach(([q, t, clear, x], i) => {
          const target = [T3.one, T3.small, T3.mip, null][t]; Q[q].own.uK.value = x; Q[q].own.uFrom.value = i % 2 ? (target === T3.one ? T3.small.texture : T3.one.texture) : fresh;
          r.renderer.autoClear = clear; r.renderer.setRenderTarget(target); r.renderer.render(Q[q].scene, flat); r.renderer.autoClear = true;
          if (i === 4) { r.renderer.setRenderTarget(T3.one); r.renderer.render(w.scene, camera); }
        });
      });
      bad = compare(a.draws, b.draws, `quads, seed ${seed} frame ${frame}`, same);
    }
    quads += b.lane.stats.quads; slow += b.lane.stats.long; lane.dispose();
  }
  check(`full-screen triangles between worlds, ${quads} of them by their draw alone`, !bad && quads > 200, bad ?? `${quads} quads, ${slow} long`);
}

// An index that lives on the card only (LANDMARKS' towers, the carrier): no array says its kind, so it says it itself. A part of it is drawn, of 16 and of 32 bits.
{
  const lists = [[0x1403, new Uint16Array([0, 1, 2, 2, 1, 3, 0, 2, 3])], [0x1405, new Uint32Array([0, 1, 2, 3, 2, 1, 1, 0, 3])]], position = new T.BufferAttribute(new Float32Array(12).map((_, i) => i), 3), material = new T.MeshBasicMaterial({ color: 0x8090a0 });
  const sides = [make(false), make(true)], camera = new T.PerspectiveCamera(60, 1, 0.1, 100), errors = []; camera._reversedDepth = true; camera.updateProjectionMatrix();
  for (const r of sides) {
    const gl = r.renderer.getContext(), scene = new T.Scene();
    for (const [type, array] of [...lists, ...lists]) {
      const buffer = gl.createBuffer(), geometry = new T.BufferGeometry().setAttribute('position', position); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, array, gl.STATIC_DRAW);
      geometry.setIndex({ isGLBufferAttribute: true, buffer, type, elementSize: array.BYTES_PER_ELEMENT, itemSize: 1, count: 9, version: 0 }); geometry.setDrawRange(3, 6);
      const mesh = new T.Mesh(geometry, material); mesh.frustumCulled = false; scene.add(mesh);
    }
    r.draws.length = 0;
    try { for (let i = 0; i < 3; i++) r.renderer.render(scene, camera); } catch (e) { errors.push(e.message); }
  }
  const [a, b] = sides, bad = errors[0] ?? compare(a.draws, b.draws, 'card', handles()), offsets = [...new Set(b.draws.map((d) => d.args.join()))];
  check(`an index that lives on the card only, ${b.draws.length} draws, ${b.lane.stats.short} the short way`, !bad && b.draws.length === 12 && b.lane.stats.short > 0 && offsets.length === 2, bad ?? offsets.join(' | '));
}
console.log(`  ${short} short, ${long} by three, ${skipped} empty ones left out; by three because: ${Object.entries(why).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v}`).join(', ')}`);

/** The same world in a tree: nested groups that move, hide, change order and parents, a level of detail that swaps its children, matrices set by hand. */
function forest(w, rnd) {
  const groups = Array.from({ length: 9 }, (_, i) => { const g = i % 4 === 3 ? new T.Object3D() : new T.Group(); g.position.set(rnd(), rnd(), rnd()); return g; });
  groups.forEach((g, i) => (i < 4 ? w.scene : groups[Math.floor(rnd() * i)]).add(g));
  for (const o of [...w.tiles, ...w.chunks, ...w.others]) if (rnd() < 0.8) groups[Math.floor(rnd() * groups.length)].add(o);
  w.chunks[0].add(w.chunks[1]); // a drawable with a child of its own
  const lod = new T.Object3D(); lod.isLOD = true; lod.autoUpdate = true; lod.turn = 0;
  const parts = Array.from({ length: 4 }, () => new T.Mesh(w.box(), w.facade)); for (const p of parts) p.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(p.geometry.attributes.position.count * 3).fill(1), 3));
  lod.update = () => { const want = parts[lod.turn % 4]; if (!lod.children.includes(want)) { for (const p of [...lod.children]) lod.remove(p); lod.add(want); want.position.z = -10 - lod.turn; want.updateMatrixWorld(true); } };
  lod.add(parts[0]); groups[1].add(lod);
  const byHand = w.tiles[1]; byHand.matrixAutoUpdate = false; byHand.updateMatrix();
  const own = w.tiles[2]; own.updateMatrixWorld = function (f) { this.position.y += 0; T.Object3D.prototype.updateMatrixWorld.call(this, f); };
  return () => {
    const n = Math.floor(rnd() * 12), g = groups[Math.floor(rnd() * groups.length)], all = [...w.tiles, ...w.chunks, ...w.others], o = all[Math.floor(rnd() * all.length)];
    if (n === 0) g.position.x += rnd() - 0.5; else if (n === 1) g.visible = !g.visible; else if (n === 2) g.rotation.y += 0.1; else if (n === 3) g.renderOrder = rnd() < 0.5 ? 0 : 2;
    else if (n === 4) lod.turn++; else if (n === 5) { byHand.position.z -= 1; byHand.updateMatrix(); } else if (n === 6) { byHand.matrix.makeTranslation(rnd(), 0, -30); byHand.matrixWorldNeedsUpdate = true; }
    else if (n === 7 && o !== w.chunks[0] && o !== w.chunks[1]) g.add(o); else if (n === 8) o.geometry.boundingSphere && (o.geometry.boundingSphere.radius += 0.2);
    else if (n === 9) { const p = g.position.clone(); g.position.set(50, 50, 50); g.updateWorldMatrix(true, false); g.position.copy(p); } // measured with a borrowed pose
    else if (n === 10) byHand.matrix.elements[12] += 1; // by hand and without a word
    else o.layers.set(rnd() < 0.8 ? 0 : 3);
  };
}
{
  let bad = null, draws = 0, moved = 0, nodes = 0, renumbered = 0;
  for (let seed = 1; seed <= SEEDS && !bad; seed++) {
    const rnd = random(seed * 104729), w = world(rnd), step = forest(w, rnd), a = make(false), b = make(true), camera = new T.PerspectiveCamera(60, 16 / 9, 0.1, 2000), mirror = new T.PerspectiveCamera(40, 1, 0.1, 500);
    for (const c of [camera, mirror, w.sun.shadow.camera]) { c._reversedDepth = true; c.updateProjectionMatrix(); }
    mirror.position.set(4, 9, -70); mirror.lookAt(0, 0, -40);
    const inner = [a, b].map(() => new T.WebGLRenderTarget(32, 32)), same = handles(), stray = new T.Group(); stray.add(new T.Mesh(w.box(), new T.MeshStandardMaterial())); stray.position.z = -20; stray.traverse((o) => { o.frustumCulled = false; });
    // LAND's far shore: the scene with another list of children for one render, some of them no part of the tree, with and without their own shadows.
    const instead = (R, list, shadows) => { const { children } = w.scene, was = R.shadowMap.autoUpdate; w.scene.children = list; R.shadowMap.autoUpdate = shadows; stray.position.x += 1; try { R.render(w.scene, mirror); } finally { w.scene.children = children; R.shadowMap.autoUpdate = was; } };
    const lane = installScene(b.renderer, w.scene);
    for (let frame = 0; frame < FRAMES && !bad; frame++) {
      for (let i = Math.floor(rnd() * 4); i > 0; i--) change(w, rnd);
      for (let i = Math.floor(rnd() * 5); i > 0; i--) step();
      rnd.hold = rnd(); camera.position.x = Math.sin(frame) * 6; camera.rotation.y = Math.sin(frame * 0.7) * 0.6;
      // The index draws first: what it leaves stale, the plain walk after it puts right.
      const list = [w.sun, stray, w.tiles[3], w.tiles[4]], shadows = rnd() < 0.5, inside = rnd() < 0.5;
      for (const [r, on] of [[b, true], [a, false]]) {
        r.draws.length = 0; lane.on = on; stray.position.x = frame;
        // A mirror rendered out of the middle of the main render sees what itself sees, not what the main camera does.
        let within = false; w.nested.frustumCulled = false; w.nested.onBeforeRender = (R, sc) => { if (!inside || within) return; within = true; const t = R.getRenderTarget(); R.setRenderTarget(inner[on ? 1 : 0]); R.render(sc, mirror); R.setRenderTarget(t); within = false; };
        r.renderer.render(w.scene, camera);
        if (frame % 2) instead(r.renderer, list, shadows);
      }
      draws += a.draws.length; bad = compare(a.draws, b.draws, `seed ${seed} frame ${frame}`, same, false);
      if (frame === FRAMES - 1) renumbered += [...same.there].filter(([x, y]) => x !== y).length;
      nodes += lane.index.nodes.length; moved += lane.index.moved.reduce((s, x) => s + (x & 1), 0);
    }
  }
  check(`the indexed scene draws the same, ${draws} draws; ${renumbered} targets have another number`, !bad, bad ?? '');
  console.log(`  ${((100 * moved) / nodes).toFixed(0)} % of the matrices were made again`);
}

/** A hook that writes into the buffer of its own mesh, just before it is drawn: three sends that with the next picture, and so do we. And a buffer that is changed while its mesh is out of the picture. */
{
  const run = (lane) => {
    const r = make(lane), scene = new T.Scene(), camera = new T.PerspectiveCamera(60, 1, 0.1, 100), out = []; camera._reversedDepth = true; camera.updateProjectionMatrix();
    const late = new T.Mesh(new T.PlaneGeometry(), new T.MeshBasicMaterial()), away = new T.Mesh(new T.PlaneGeometry(), new T.MeshBasicMaterial({ color: 0xff0000 })); late.position.z = away.position.z = -5; scene.add(late, away);
    if (lane) installScene(r.renderer, scene);
    let frame = 0; late.onBeforeRender = () => { late.geometry.attributes.uv.setX(0, frame); late.geometry.attributes.uv.needsUpdate = true; };
    for (; frame < 24; frame++) {
      away.position.x = frame % 6 < 3 ? 0 : 500; if (frame % 6 === 4) { away.geometry.attributes.uv.setY(1, frame); away.geometry.attributes.uv.needsUpdate = true; }
      r.draws.length = 0; r.renderer.render(scene, camera); out.push(r.draws.map((d) => d.buffers.map((b) => String(b[2]).split('=')[1]).join()).sort().join(' '));
    }
    return { out, own: r.lane?.stats.short ?? 0 };
  };
  const three = run(false), ours = run(true), i = three.out.findIndex((x, k) => x !== ours.out[k]);
  check(`what a hook or a change out of sight writes reaches the card in the same picture, ${ours.own} the short way`, i < 0 && ours.own > 20, i < 0 ? '' : `picture ${i}: ${three.out[i]} | ${ours.out[i]}`);
}

/** What has nothing to draw has no program. In the picture in which it gets something it asks for one, and nobody stands still for it: it is left out until its program has linked.
 *  The same for the sun's maps, whose materials nobody else asks for. Whoever is not patient (a picture that is made once and kept) draws at once, as three does. */
{
  const camera = new T.PerspectiveCamera(60, 16 / 9, 0.1, 2000); camera._reversedDepth = true; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  const canvas = recordingCanvas(), gl = canvas.getContext(), answer = gl.getProgramParameter, begin = gl.linkProgram; let slow = [], waits = 0; const begun = [];
  gl.getProgramParameter = (p, what) => { const late = slow.some((s) => p.text.includes(s)); if (what === 0x91b1) return !late; if (late) waits++; return answer(p, what); };
  gl.linkProgram = (p) => { begin(p); begun.push(p.text.match(/LATE_\w+/)?.[0] ?? ''); };
  const renderer = new T.WebGLRenderer({ canvas, context: gl, reversedDepthBuffer: true }); renderer.debug.checkShaderErrors = false; renderer.shadowMap.enabled = true;
  const links = (renderer.__flyLinks = installLinks(renderer)), lane = installSubmit(renderer), scene = new T.Scene(), sun = new T.DirectionalLight(); sun.castShadow = true; sun.position.set(0, 50, 0); scene.add(sun);
  for (const c of [sun.shadow.camera]) { c._reversedDepth = true; c.updateProjectionMatrix(); }
  const paint = (name) => new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: `// ${name}\nin vec3 position;void main(){gl_Position=vec4(position,1.);}`, fragmentShader: 'precision highp float;out vec4 c;void main(){c=vec4(1.);}' });
  const floor = new T.Mesh(new T.PlaneGeometry(4, 4), new T.MeshStandardMaterial()), pool = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), paint('LATE_pool'), 8);
  pool.count = 0; for (const o of [floor, pool]) { o.frustumCulled = false; o.position.z = -10; scene.add(o); }
  const drawn = (name) => gl.draws.filter((d) => d.program.includes(name)).length, times = (name) => begun.filter((n) => n === name).length;
  const picture = (patient = camera) => { gl.draws.length = 0; links.startFrame(false); lane.left = 0; lane.patient = patient; renderer.render(scene, camera); lane.patient = null; links.endFrame(); return gl.draws.length; };
  for (let i = 0; i < 4; i++) picture();
  const quiet = times('LATE_pool'); slow = ['LATE_']; pool.count = 3;
  const first = [picture(), lane.left, drawn('LATE_pool'), times('LATE_pool'), waits]; for (let i = 0; i < 3; i++) picture();
  const still = [lane.left, drawn('LATE_pool'), times('LATE_pool'), waits]; slow = []; for (let i = 0; i < 3; i++) picture();
  const plain = make(false), there = [lane.left, drawn('LATE_pool'), times('LATE_pool'), waits], ours = gl.draws.slice(); for (let i = 0; i < 2; i++) { plain.draws.length = 0; plain.renderer.render(scene, camera); }
  check('what gets something to draw asks first, holds up no picture and is drawn once it has linked', quiet === 0 && first.join() === '1,1,0,1,0' && still.join() === '1,0,1,0' && there.join() === '0,1,1,0', JSON.stringify({ quiet, first, still, there }));
  const other = compare(plain.draws, ours, 'after it', handles()); check('and then every draw is three\'s again', !other, other);
  { // A program that never links, or whose turn never comes: it is named, and once the driver itself says yes it is drawn, turn or no turn.
    const real = performance.now, lost = new T.Mesh(floor.geometry, paint('LATE_never')); let ahead = 0; performance.now = () => real.call(performance) + ahead; lost.name = 'the lost one'; lost.frustumCulled = false; scene.add(lost); slow = ['LATE_never'];
    picture(); ahead = 40000; picture(); const names = lane.stillOut(), out = drawn('LATE_never'); slow = []; const { startFrame } = links; links.startFrame = () => {}; ahead = 80000; picture();
    check('what is out of the picture for long is named, and comes when the driver says that it has linked', names.length === 1 && /the lost one for 4\d s/.test(names[0]) && out === 0 && drawn('LATE_never') === 1, JSON.stringify([names, out, drawn('LATE_never')]));
    links.startFrame = startFrame; performance.now = real; scene.remove(lost); waits = 0; }
  slow = ['LATE_once']; const once = new T.Mesh(floor.geometry, paint('LATE_once')); once.frustumCulled = false; scene.add(once); picture(null);
  check('a picture that is made once gets it at once', drawn('LATE_once') === 1 && lane.left === 0 && waits > 0, `${drawn('LATE_once')} drawn, ${waits} waits`);
  // The sun's maps are drawn within the picture, with a lens of their own.
  waits = 0; slow = ['LATE_shade']; floor.castShadow = true; floor.customDepthMaterial = paint('LATE_shade'); const inner = renderer.shadowMap.render, lens = sun.shadow.camera; let short = 0;
  renderer.shadowMap.render = function render(...a) { const { patient, left } = lane; lane.patient = lens; try { inner.apply(renderer.shadowMap, a); } finally { lane.patient = patient; } short = lane.left - left; };
  picture(); const dark = [short, drawn('LATE_shade'), times('LATE_shade'), waits]; slow = []; for (let i = 0; i < 3; i++) picture();
  check('a shadow map stands without what has not linked, and says so', dark.join() === '1,0,1,0' && short === 0 && drawn('LATE_shade') === 1, JSON.stringify({ dark, short, drawn: drawn('LATE_shade') }));
}

/** LAND's ground canvas paints its pages once and keeps them: a draw left out there is missing for good. */
{
  const { GroundCanvas, KitGeometry } = await import('../../lib/fly/finish/land/canvas.js'), { CELLS, LAMP, POLY, SHARE, STRIP, WALL } = await import('../../lib/fly/finish/land/kit-format.js');
  const cells = (size, n) => ({ data: new Float32Array(size * n * CELLS * CELLS), at: Array.from({ length: CELLS * CELLS + 1 }, (_, i) => i * n) });
  const kit = { full: true, share: new Uint8Array(SHARE * SHARE * 2), polys: { data: new Float32Array(POLY * 90), ground: 30, piers: 60, dry: 60, end: 90 }, strips: cells(STRIP, 3), glow: cells(STRIP, 1), walls: cells(WALL, 2), shores: cells(WALL, 1), lamps: cells(LAMP, 1) };
  const canvas = new GroundCanvas(), geometry = new KitGeometry(kit, 4823, 6160, 2.4), sides = [make(false), make(true)];
  canvas.camera._reversedDepth = true; canvas.camera.updateProjectionMatrix();
  let bad = null, polygons = 0; const same = handles();
  for (let i = 0; i < 24 && !bad; i++) {
    const zoom = 14 + (i % 5), page = { zoom, x: (4823 << (zoom - 14)) + (i % 2 ** (zoom - 14)), y: 6160 << (zoom - 14), level: zoom % 5 };
    for (const r of sides) { r.draws.length = 0; canvas.paint(r.renderer, page, geometry, i); }
    polygons += sides[0].draws.filter((d) => d.call === 'drawArrays' && d.args[2] >= 30).length; bad = compare(sides[0].draws, sides[1].draws, `page ${i}`, same);
  }
  check(`the ground canvas gets every strip and polygon, ${polygons} polygons`, !bad && polygons === 72, bad ?? '');
}

/** A world under the audit of the running game; `plant` puts a fault in, the audit has to name it. */
function audited(seed, plant = null, frames = 10) {
  const rnd = random(seed), w = world(rnd), b = make(true), camera = new T.PerspectiveCamera(60, 16 / 9, 0.1, 2000);
  for (const c of [camera, w.sun.shadow.camera]) { c._reversedDepth = true; c.updateProjectionMatrix(); }
  installScene(b.renderer, w.scene); plant?.(w, b);
  const draws = auditDraws({ renderer: b.renderer, every: 2 }), scene = auditScene({ renderer: b.renderer, scene: w.scene, every: 1 });
  for (let frame = 0; frame < frames; frame++) { if (!plant) for (let i = 0; i < 3; i++) change(w, rnd); camera.position.x = Math.sin(frame) * 6; b.renderer.render(w.scene, camera); }
  return { draws, scene, found: [...draws.faults].map(([k, v]) => `${k} ${v.lane} | ${v.three}`).concat([...scene.faults.keys()]) };
}
{
  const clean = [11, 12, 13].map((seed) => audited(seed));
  check(`the audit of the running game finds nothing here, ${clean.reduce((n, a) => n + a.draws.stats.compared, 0)} draws made twice, ${clean.reduce((n, a) => n + a.scene.stats.objects, 0)} objects walked`, clean.every((a) => !a.found.length), clean.flatMap((a) => a.found)[0]);
  // It must be able to fail: values, textures, draws left out, objects forgotten, stale matrices.
  const planted = [
    ['a value that changes behind everybody\'s back', /uOn/, (w) => { let n = 0; Object.defineProperty(w.shared.uOn, 'value', { get: () => ++n }); }],
    ['a texture that changes likewise', /texture uAtlas/, (w) => { const two = [w.tex(8), w.tex(8)]; let n = 0; w.shared.uClasses.value = two[1]; Object.defineProperty(w.shared.uAtlas, 'value', { get: () => two[(++n >> 3) & 1] }); }],
    ['a draw taken for empty', /left out/, (w, b) => { const direct = b.renderer.renderBufferDirect; b.renderer.renderBufferDirect = function (c, s, g, m, o, group) { if (o === w.tiles[0] && b.lane.on) { b.lane.stats.empty++; return; } direct.call(this, c, s, g, m, o, group); }; }],
    ['an object forgotten', /not drawn/, (w) => { const index = sceneIndex(w.scene), list = index.listIn; index.listIn = function (f, e, m, own, rest) { list.call(this, f, e, m, own, rest); const i = own.findIndex((it) => w.tiles.includes(it.object)); if (i >= 0) own.splice(i, 1); }; }],
    ['a matrix that is stale', /matrix of/, (w) => { const index = sceneIndex(w.scene), update = index.updateMatrices; w.group.name = 'group'; index.updateMatrices = function (force) { update.call(this, force); w.group.position.x += 0.1; }; }],
  ];
  for (const [name, pattern, plant] of planted) { const { found } = audited(5, plant); check(`it names ${name}`, found.some((f) => pattern.test(f)), found[0] ?? 'nothing found'); }
}

assert.equal(failed, 0, `${failed} of ${failed + passed} checks failed`);
console.log(`verify-pace: ${passed} checks passed`);
