import { Frustum, Matrix4, OrthographicCamera, Vector2, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { flushFrameBlock, frameData } from '../image/frame-block.js';
import { stands } from './casters.js';
import { HERO, MAPS, MAP_H, MAP_W, SLOTS, SUN_CELLS, SUN_UNIT, WAS, WING } from './sun-glsl.js';

/**
 * The shadows of the key light (audit/light.md, section 1): eight nested maps
 * round the eye, one of the player's aircraft and one of the traffic beside it,
 * in the layers of one depth texture. A map's grid stands still in the world and the size of its texels
 * never changes, so a map drawn again shows the same edges in the same places,
 * and turning the head draws nothing. It is drawn again when the eye has used
 * up its margin or when it is old, at most one a frame.
 */
const LAYERS = SLOTS + 1; // two more than are read: one holds the old state of a map while it passes, into the other the next one is drawn
const SUN_HALF = Math.tan((0.533 / 2) * (Math.PI / 180));
const REACH = 0.88; // share of a map's half width it is there for; the rest is what the eye may move before it is drawn again
const AGE_S = [0.5, 0.6, 0.8, 1.2, 2.5, 5, 9, 15]; // the world grows and changes: no map stays older than this
const GROWS_S = 0.8; // nor than this while the world comes in behind the curtain
const PASSES = 3, PASS_S = 0.35; // from this map on the new state passes over the old one; nearer ones hold the same things to the texel
const FARTHEST_M = 6000; // how far toward the light a map knows distances; what is beyond counts as this far
const HIGHEST_M = 570; // and whatever its own things measure, it knows the shadow of a tower as far off as this
const LOW_CELLS = [0.045, 0.125]; // of the first two maps on the ground at walking pace: what stands before a window of the lounge is 40 m away
const STEP = Math.cos(0.03 * (Math.PI / 180)), TURNED = Math.cos(0.8 * (Math.PI / 180)); // the light moves on in steps too small to see; or somebody has turned it
const NOW = 800; // an urgency that cannot wait for its turn
export const WORK_MS = 1.1;
const PART = 24; // a frame draws so many meshes at a time, until this much of it is used

/** A map outlives the view it was drawn in: the buildings must not leave out what that one view does not need (architecture-draw-range.js). */
export const KEEPS = { keeps: true };

const X = new Vector3(), Y = new Vector3(), Z = new Vector3(), up = new Vector3(0, 1, 0), eye = new Vector3(), lead = new Vector3(), m4 = new Matrix4();

/** One 16-bit depth texture with a layer for each of the targets. A depth layer and nothing else is a target three cannot make, only bind. */
export function depthLayers(renderer, targets, unit) {
  const gl = renderer.getContext(), { state, properties } = renderer, texture = gl.createTexture(), { width, height } = targets[0];
  state.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT16, width, height, targets.length);
  targets.forEach((target, i) => {
    const buffer = gl.createFramebuffer();
    state.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, texture, 0, i);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    Object.assign(properties.get(target), { __webglFramebuffer: buffer, __useDefaultFramebuffer: false });
  });
  state.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { texture, dispose() { gl.deleteTexture(texture); for (const t of targets) gl.deleteFramebuffer(properties.get(t).__webglFramebuffer); } };
}
export function plainSampler(gl, filter) {
  const s = gl.createSampler();
  gl.samplerParameteri(s, gl.TEXTURE_MIN_FILTER, filter); gl.samplerParameteri(s, gl.TEXTURE_MAG_FILTER, filter);
  gl.samplerParameteri(s, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.samplerParameteri(s, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return s;
}

export function createSunMaps(renderer, { width = MAP_W, height = MAP_H } = {}) {
  const gl = renderer.getContext(), { state } = renderer, reversed = state.buffers.depth.getReversed();
  const layers = Array.from({ length: LAYERS }, () => new WebGLRenderTarget(width, height, { depthBuffer: false }));
  let depth = null, samplers = [], clamp = null;
  frameData.sunSize.set([MAPS, width, height]); // also without a sun: the counts of loops stand here

  function create() {
    depth = depthLayers(renderer, layers, SUN_UNIT);
    samplers = [plainSampler(gl, gl.LINEAR), plainSampler(gl, gl.NEAREST)];
    gl.samplerParameteri(samplers[0], gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.samplerParameteri(samplers[0], gl.TEXTURE_COMPARE_FUNC, reversed ? gl.GEQUAL : gl.LEQUAL);
    clamp = gl.getExtension('EXT_depth_clamp');
    for (const m of maps) m.live = false;
  }
  function bind() {
    samplers.forEach((sampler, i) => {
      state.activeTexture(gl.TEXTURE0 + SUN_UNIT + i);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, depth.texture);
      gl.bindSampler(SUN_UNIT + i, sampler);
    });
  }

  // What three's caster loop asks of a light. One object serves every map in turn, each with a lens of its own: three sends matrices only when the camera is another one.
  const frustum = new Frustum(), extent = new Vector2(1, 1), whole = new Vector4(0, 0, 1, 1);
  const shadow = { map: null, mapSize: new Vector2(width, height), camera: null, autoUpdate: true, needsUpdate: true, getFrameExtents: () => extent, getViewport: () => whole, getFrustum: () => frustum, updateMatrices() {} };
  const asLight = { shadow }, idle = { shadow: { autoUpdate: false, needsUpdate: false } };
  const root = { visible: true, layers: { test: () => false }, children: [], traverse() {} };
  // three can draw casters only while it renders. So ours are drawn where it would draw its own: the scene is up to date, nothing is drawn yet.
  const shadowMap = renderer.shadowMap, casters = shadowMap.render, { clear } = renderer, leave = () => {};

  /** Draw what `meshes` cover, seen through `lens` along `axis`, into a target of one depth layer. more: over what is in it. Only inside a render.
   *  Returns how many are not in it because their programs have not linked yet: the map stands without them, and is drawn again soon (pace/submit.js). */
  function cast(target, lens, axis, meshes, camera, more = false) {
    shadow.map = target; shadow.camera = lens; shadow.mapSize.set(target.width, target.height); root.children = meshes;
    lens.matrixWorldInverse.copy(lens.matrixWorld).invert();
    frustum.setFromProjectionMatrix(m4.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse), lens.coordinateSystem, lens.reversedDepth);
    // What stands nearer to the light than the map is pressed onto its near plane instead of cut away.
    if (clamp) { gl.enable(clamp.DEPTH_CLAMP_EXT); for (const p of frustum.planes) if (Math.abs(p.normal.dot(axis)) > 0.99) p.constant = Infinity; }
    state.buffers.depth.setMask(true);
    if (more) renderer.clear = leave;
    const lane = renderer.__flyPace ?? {}, { patient, left } = lane;
    lane.patient = lens;
    try { casters.call(shadowMap, [asLight], root, camera); } finally { lane.patient = patient; renderer.clear = clear; if (clamp) gl.disable(clamp.DEPTH_CLAMP_EXT); root.children = []; }
    return lane.left - left;
  }
  /** Go on with a map: { target, lens, axis, meshes, at, lost }. A few things a frame, into a layer that nobody reads yet, until the clock says `until`. True: everything stands in it. */
  function go(work, j, camera, until) {
    const { meshes } = work;
    do {
      const part = meshes.slice(work.at, work.at + PART).filter((o) => stands(o) || ((work.lost = true), false));
      j.casters.show(part, work.above); if (cast(work.target, work.lens, work.axis, part, camera, work.at > 0)) work.lost = true; j.casters.release();
      work.at += PART;
    } while (work.at < meshes.length && performance.now() < until);
    return work.at >= meshes.length;
  }

  const map = (i, layer) => ({ i, layer, cell: SUN_CELLS[i], lens: Object.assign(new OrthographicCamera(), { matrixAutoUpdate: false, matrixWorldAutoUpdate: false, userData: KEEPS }), live: false, when: 0, dir: new Vector3(), at: new Matrix4(), x: 0, y: 0, hx: 1, hy: 1, range: 1, half: 0, lo: 0, hi: 0, measured: -Infinity, need: null, short: false });
  const maps = Array.from({ length: MAPS }, (_, i) => map(i, i)), hero = map(HERO, HERO), wing = map(WING, WING), was = map(WAS, -1), next = map(-1, -1), all = [...maps, hero, wing, was];
  const held = new Vector3(); // the direction the maps are drawn along
  let passing = null, passed = 1, work = null; // work: { m, ... } the map that is being drawn into `next`
  const spare = [WAS, SLOTS]; // layers nobody reads
  const stats = { drawn: 0, meshes: 0, ms: 0, worstMs: 0, last: [] };

  /** Point the lens along the light at a box of its plane, in absolute units: middle, half sizes, from the far plane to the near one. */
  function aim(m, anchor, x, y, hx, hy, far, near) {
    const { lens } = m;
    lens.left = -hx; lens.right = hx; lens.bottom = -hy; lens.top = hy; lens.near = 0; lens.far = near - far;
    lens._reversedDepth = reversed; lens.updateProjectionMatrix();
    lens.matrixWorld.makeBasis(X, Y, Z).setPosition(X.x * x + Y.x * y + Z.x * near - anchor.x, X.y * x + Y.y * y + Z.y * near, X.z * x + Y.z * y + Z.z * near - anchor.z);
    m.at.set(X.x, X.y, X.z, -x, Y.x, Y.y, Y.z, -y, Z.x, Z.y, Z.z, -far, 0, 0, 0, 1);
    Object.assign(m, { x, y, hx, hy, range: near - far, live: true });
  }

  /** What map m must hold for this eye: a radius across the light, and from where to where up its plane. Null: nothing is that near. */
  const cellOf = (m, j) => (j.low && LOW_CELLS[m.i]) || SUN_CELLS[m.i];
  function needs(m, j, now) {
    const R = cellOf(m, j) * (width / 2) * REACH * j.k;
    if (now - m.measured > 0.7 || j.cut) { [m.lo, m.hi] = j.heights(eye.x, eye.z, R); m.measured = now; }
    const lo = Math.max(m.lo, j.eyeY - R), hi = Math.min(m.hi, j.eyeY + R), y = eye.x * Y.x + eye.z * Y.z, flat = Math.hypot(Y.x, Y.z) * R;
    return hi > lo ? { R, y0: y - flat + lo * Y.y, y1: y + flat + hi * Y.y } : null;
  }

  /** How urgently a map wants to be drawn; from 1 on it is. */
  function wants(m, j, now) {
    const n = (m.need = needs(m, j, now));
    if (!n) return 0;
    // The coarse ones first: the lookup goes from fine to coarse and expects them. Where a coarser one stands, a finer one may take its frames: at JFK it was 431 meshes in one.
    if (!m.live) return maps.some((o) => o.i > m.i && o.live && o.dir.dot(held) >= TURNED) ? 30 - m.i : 1000 + m.i;
    if (m.dir.dot(held) < TURNED) return 900 + m.i;
    if (m.cell !== cellOf(m, j)) return 20 - m.i;
    const across = Math.abs(eye.x * X.x + eye.z * X.z - m.x) / (m.hx - n.R), along = Math.max(m.y - m.hy - n.y0, n.y1 - m.y - m.hy) / m.hy;
    return Math.max(across > 0.97 ? 2 + 8 * across : 0, along > 0 ? 2 + 40 * along : 0, ((now - m.when) / (j.grows ? Math.min(GROWS_S, AGE_S[m.i]) : AGE_S[m.i])) * (m.dir.equals(held) ? 1 : 1.6));
  }

  /** Lay out the next state of map m, and who stands in it. */
  function begin(m, j, now) {
    const n = m.need, cell = cellOf(m, j), tx = cell * j.k, hx = tx * (width / 2), slack = hx - n.R, steps = j.low && m.i < 2 ? 4 : 2;
    // Texels up the plane are as high as the world needs, in steps of half an octave (a quarter where one stands and looks); one step too large they stay only close under that step, or they would go back and forth.
    const half = ((n.y1 - n.y0) / 2) * 1.05, size = 2 ** (Math.ceil(steps * Math.log2(half)) / steps), hy = m.live && m.cell === cell && m.half > size && m.half < size * (steps > 2 ? 1.25 : 1.9) && half > 0.88 * size ? m.half : size, ty = (2 * hy) / height;
    lead.set(j.vx, 0, j.vz);
    if (lead.lengthSq() > 1) lead.setLength(slack * 0.7);
    const room = hy - half, x = Math.round((eye.x * X.x + eye.z * X.z + lead.dot(X)) / tx) * tx, y = Math.round(((n.y0 + n.y1) / 2 + Math.max(-room, Math.min(room, lead.dot(Y)))) / ty) * ty;
    // Along the light: all the map must judge, and on the light's side all that may throw a shadow onto it.
    const flat = Math.hypot(Z.x, Z.z), mid = eye.x * Z.x + eye.z * Z.z;
    next.layer = spare.pop();
    aim(next, j.anchor, x, y, hx, hy, mid - hx * flat + m.lo * Z.y, mid + hx * flat + m.hi * Z.y + Math.min(FARTHEST_M * j.k, Math.max(HIGHEST_M, m.hi - m.lo) / Z.y));
    next.half = hy; next.cell = cell; next.when = now; next.dir.copy(held);
    const meshes = j.casters.take(next.lens, cell, j.anchor, false, j.cut || j.grows);
    work = { m, target: layers[next.layer], lens: next.lens, axis: Z.clone(), meshes: [...meshes], at: 0, lost: meshes.short, x: j.anchor.x, z: j.anchor.z };
    stats.meshes = meshes.length;
  }
  /** The state that has been drawn is the map from now on. Far maps pass over to it, near ones show the same to the texel. */
  function finish(j) {
    const { m, lost } = work;
    work = null;
    if (m.live && (m.i >= PASSES || m.cell !== next.cell) && !passing && !j.cut && m.dir.dot(held) > TURNED) {
      Object.assign(was, { live: true, layer: m.layer, hx: m.hx, hy: m.hy, range: m.range });
      was.at.copy(m.at); was.dir.copy(m.dir); passing = m; passed = 0;
    } else spare.push(m.layer);
    const { lens } = m;
    Object.assign(m, { layer: next.layer, lens: next.lens, x: next.x, y: next.y, hx: next.hx, hy: next.hy, range: next.range, half: next.half, cell: next.cell, live: true, short: lost, when: lost ? next.when - AGE_S[m.i] + 0.1 : next.when });
    m.at.copy(next.at); m.dir.copy(next.dir); next.lens = lens;
    stats.drawn++; stats.last.push(m.i);
  }
  const drop = () => { spare.push(next.layer); work = null; }, passedOver = () => { passing = null; was.live = false; spare.push(was.layer); };

  function paint(j, scene, camera) {
    const t0 = performance.now(), now = t0 / 1000, { sunInfo, sunTop } = frameData;
    stats.last.length = 0;
    if (!j.strength) { for (const m of all) m.live = false; if (work) drop(); if (passing) passedOver(); sunInfo[1] = 0; return; } // dusk, or a night without a moon
    if (!(held.dot(j.direction) > STEP)) held.copy(j.direction);
    Z.copy(held); X.crossVectors(up, Z).normalize(); Y.crossVectors(Z, X);
    eye.set(camera.position.x + j.anchor.x, 0, camera.position.z + j.anchor.z); j.eyeY = camera.position.y;
    // The old state of a map goes when the new one has passed over it, and at once when it shows another place or another light.
    if (passing && ((passed += j.dt / PASS_S) >= 1 || j.cut || was.dir.dot(held) < TURNED)) passedOver();
    if (work && (j.cut || work.x !== j.anchor.x || work.z !== j.anchor.z || next.dir.dot(held) < TURNED)) drop(); // another place, another origin, another light

    for (const [m, body] of [[hero, j.hero?.()], [wing, j.wing?.()]]) {
      m.live = false;
      if (!body) continue;
      const { center: c, radius: r, flat } = body, z = c.dot(Z), low = Math.abs(Z.y); // flat: all of it stands on the ground and is no higher than that: under a low sun the map is as low as what it shows, and three times as fine
      if (flat) aim(m, j.anchor, c.dot(X), c.dot(Y), r, Math.min(r, r * low + flat * Math.sqrt(1 - low * low)), z - r * 1.5, z + r * 1.5); else aim(m, j.anchor, c.dot(X), c.dot(Y), r * (width / height), r, z - r * 1.5, z + r * 1.5);
      j.casters.show(body.meshes); cast(layers[m.layer], m.lens, Z, body.meshes, camera); j.casters.release();
    }
    const due = maps.map((m) => [wants(m, j, now), m]).filter(([w]) => w >= 1).sort((a, b) => b[0] - a[0]);
    for (const m of maps) if (!m.need) m.live = false;
    // To go through the scene is a frame's work of its own, except where nobody can wait for a map.
    const idle = !work && due.length > 0 && j.casters.refresh(scene, j.anchor, j.cut || j.grows);
    // After a cut all at once: nobody has seen anything yet. A map that is not there is drawn in one go too, two a frame.
    let urgent = 0;
    for (const [w, m] of due) {
      if (!j.cut && (w < NOW || urgent === 2)) break;
      if (work) drop();
      begin(m, j, now); go(work, j, camera, Infinity); finish(j); urgent++;
    }
    if (!urgent && !idle) {
      // While one passes over only near ones are drawn: they need not pass.
      const m = work ? null : due.find(([, d]) => !(passing && d.i >= PASSES))?.[1];
      if (m) begin(m, j, now);
      if (work && go(work, j, camera, t0 + WORK_MS)) finish(j);
    }

    sunInfo[0] = SUN_HALF; sunInfo[1] = j.strength; sunInfo[2] = passing ? passed : 1; sunInfo[3] = passing ? passing.i : -2;
    sunTop[0] = Math.max(maps[4].hi, maps[5].hi); sunTop[1] = 1 / Z.y; sunTop[2] = FARTHEST_M * j.k;
    place(camera, j.anchor);
    const ms = performance.now() - t0;
    stats.ms += (ms - stats.ms) * 0.02; stats.worstMs = Math.max(stats.worstMs * 0.999, ms);
  }

  /** For the shaders: from this camera's view space into each map. */
  function place(camera, anchor) {
    const { sunAt, sunTile } = frameData;
    for (const m of all) {
      const at = m4.makeTranslation(anchor.x, 0, anchor.z).premultiply(m.at).multiply(camera.matrixWorld).elements;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) sunAt[m.i * 12 + r * 4 + c] = at[c * 4 + r];
      sunTile[m.i * 4] = 0.5 / m.hx; sunTile[m.i * 4 + 1] = 0.5 / m.hy; sunTile[m.i * 4 + 2] = m.range; sunTile[m.i * 4 + 3] = m.live ? m.layer : -1;
    }
  }

  let job = null, world = null, placed = null, on = 0, origin = null;
  // three calls this at the start of every render, also of those that want no shadows.
  shadowMap.render = function render(lights, scene, camera) {
    const j = job;
    if (j && j.camera === camera) {
      job = null;
      if (!depth) { create(); casters.call(shadowMap, [idle], root, camera); } // the first call only tells three which kind of shadows this is
      paint(j, j.scene, camera);
      api.also?.(j, camera, go, !!work || stats.last.length > 0);
      world = j.scene; placed = camera; origin = j.anchor; on = frameData.sunInfo[1];
      bind(); flushFrameBlock();
    } else if (world && camera.isPerspectiveCamera) {
      // A mirror looks at the same world with another eye. A cabin or a stage is another world, with lamps of its own.
      const ours = !scene.isScene || scene === world, want = ours ? on : 0;
      if (ours && on && placed !== camera) { place(camera, origin); placed = camera; }
      frameData.sunInfo[1] = want; flushFrameBlock();
    }
    casters.call(shadowMap, lights, scene, camera);
  };
  const restored = () => { depth = null; if (work) drop(); if (passing) passedOver(); };
  renderer.domElement.addEventListener('webglcontextrestored', restored);

  const api = {
    maps, hero, wing, stats, held,
    /** also(job, camera, go, busy): somebody else's depth maps, drawn at the same moment. busy: this frame drew into a sun map. */
    also: null,
    /**
     * For the next render of `scene` through `camera`. anchor: the floating origin. direction: toward the light, scene axes, above the horizon. strength: 0..1, how much of its shadows is seen; at 0 only `also` draws. k: scene
     * units a true metre. vx, vz: how the eye moves. dt. cut: nothing of the last picture stays. grows: the world is still coming in and nobody sees it. low: the eye is near the ground and hardly moves. heights(x, z, radius): [lowest, highest].
     * hero(), wing(): { center (absolute), radius, meshes } or null. casters: { refresh(scene, anchor, all) -> did it, take(lens, metres a texel, anchor) -> meshes, show(meshes), release() }.
     */
    order(next) { job = next; },
    layerOf: (target) => layers.indexOf(target),
    /** After a picture of another world, a stage or a cabin: the lookup is for ours again. */
    ours() { if (world && frameData.sunInfo[1] !== on) { frameData.sunInfo[1] = on; flushFrameBlock(); } },
    /** Do the maps hold all they should? */
    get whole() { return !on || maps.every((m) => !m.need || (m.live && !m.short)); },
    /** No light with shadows this frame. */
    off() { job = null; on = frameData.sunInfo[1] = 0; },
    dispose() {
      renderer.domElement.removeEventListener('webglcontextrestored', restored);
      shadowMap.render = casters; frameData.sunInfo[1] = 0;
      if (depth) { depth.dispose(); for (const s of samplers) gl.deleteSampler(s); }
    },
  };
  return api;
}
