/**
 * PACE: is what FINISH_PACE draws what three draws? Asked in the running game (pace.cjs audit) and over the
 * recording context (verify-pace.mjs). Both functions run in the page, so they use nothing from outside.
 */

/**
 * Picks draws at random. The lane makes the draw; then three sets up the same draw in full with its call held back,
 * and everything the card would use is read back from the context after each: program, vertex array, every uniform,
 * the texture behind every sampler, uniform buffers, blend, depth, cull and stencil state, target and arguments.
 * A draw the lane leaves out must be one of nothing. Every program gets its first draws checked, later one in `every`.
 */
function auditDraws({ renderer = window.__gl, lane = renderer.__flyPace, every = 40, first = 4 } = {}) {
  const R = renderer, gl = R.getContext(), pace = R.renderBufferDirect, props = R.properties, met = new Map(), layouts = new WeakMap();
  const stats = { compared: 0, leftOut: 0, programs: 0, faults: 0 }, faults = new Map();
  const CALLS = ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'], real = {}, own = {};
  let calls = null, held = false, busy = false;
  for (const k of CALLS) { own[k] = Object.hasOwn(gl, k); real[k] = gl[k]; gl[k] = (...a) => { calls?.push([k, ...a]); if (!held) real[k].apply(gl, a); }; }
  // Many pieces in one call: which ones, in their order.
  const multi = gl.getExtension('WEBGL_multi_draw'), pieces = { multiDrawArraysWEBGL: (m, s, _s, c, _c, n) => [m, 0, n, s.subarray(0, n).join(), c.subarray(0, n).join()], multiDrawElementsWEBGL: (m, c, _c, t, s, _s, n) => [m, n, t, s.subarray(0, n).join(), c.subarray(0, n).join()] };
  if (multi) for (const [k, told] of Object.entries(pieces)) { const call = multi[k]; multi[k] = (...a) => { calls?.push([k, ...told(...a)]); if (!held) call.apply(multi, a); }; }

  const BINDING = { [gl.TEXTURE_2D]: gl.TEXTURE_BINDING_2D, [gl.TEXTURE_CUBE_MAP]: gl.TEXTURE_BINDING_CUBE_MAP, [gl.TEXTURE_3D]: gl.TEXTURE_BINDING_3D, [gl.TEXTURE_2D_ARRAY]: gl.TEXTURE_BINDING_2D_ARRAY };
  const SAMPLER = new Map(Object.entries({ SAMPLER_2D: 'TEXTURE_2D', SAMPLER_2D_SHADOW: 'TEXTURE_2D', INT_SAMPLER_2D: 'TEXTURE_2D', UNSIGNED_INT_SAMPLER_2D: 'TEXTURE_2D', SAMPLER_3D: 'TEXTURE_3D', INT_SAMPLER_3D: 'TEXTURE_3D', UNSIGNED_INT_SAMPLER_3D: 'TEXTURE_3D',
    SAMPLER_CUBE: 'TEXTURE_CUBE_MAP', SAMPLER_CUBE_SHADOW: 'TEXTURE_CUBE_MAP', SAMPLER_2D_ARRAY: 'TEXTURE_2D_ARRAY', SAMPLER_2D_ARRAY_SHADOW: 'TEXTURE_2D_ARRAY', INT_SAMPLER_2D_ARRAY: 'TEXTURE_2D_ARRAY', UNSIGNED_INT_SAMPLER_2D_ARRAY: 'TEXTURE_2D_ARRAY' }).map(([k, v]) => [gl[k], BINDING[gl[v]]]));
  const SWITCHED = { BLEND: ['BLEND_SRC_RGB', 'BLEND_DST_RGB', 'BLEND_SRC_ALPHA', 'BLEND_DST_ALPHA', 'BLEND_EQUATION_RGB', 'BLEND_EQUATION_ALPHA', 'BLEND_COLOR'], DEPTH_TEST: ['DEPTH_FUNC', 'DEPTH_WRITEMASK'], CULL_FACE: ['CULL_FACE_MODE', 'FRONT_FACE'],
    STENCIL_TEST: ['STENCIL_FUNC', 'STENCIL_REF', 'STENCIL_VALUE_MASK', 'STENCIL_WRITEMASK', 'STENCIL_FAIL', 'STENCIL_PASS_DEPTH_FAIL', 'STENCIL_PASS_DEPTH_PASS'], POLYGON_OFFSET_FILL: ['POLYGON_OFFSET_FACTOR', 'POLYGON_OFFSET_UNITS'], SCISSOR_TEST: ['SCISSOR_BOX'], SAMPLE_ALPHA_TO_COVERAGE: [] };
  const plain = (v) => (v !== null && typeof v === 'object' && ArrayBuffer.isView(v) ? Array.from(v) : v);

  /** Where the uniforms of a program live. An array of n is n locations. */
  function layoutOf(p) {
    let l = layouts.get(p); if (l) return l;
    layouts.set(p, (l = { uniforms: [], blocks: gl.getProgramParameter(p, gl.ACTIVE_UNIFORM_BLOCKS) || 0 })); stats.programs++;
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const u = gl.getActiveUniform(p, i), base = u.name.replace(/\[0\]$/, '');
      for (let k = 0; k < Math.max(1, u.size); k++) { const name = u.size > 1 ? `${base}[${k}]` : u.name, at = gl.getUniformLocation(p, name); if (at) l.uniforms.push([name, at, SAMPLER.get(u.type)]); }
    }
    return l;
  }
  function read() {
    const p = gl.getParameter(gl.CURRENT_PROGRAM), out = new Map([['program', p], ['vertex array', gl.getParameter(gl.VERTEX_ARRAY_BINDING)], ['target', gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)], ['viewport', plain(gl.getParameter(gl.VIEWPORT))], ['COLOR_WRITEMASK', plain(gl.getParameter(gl.COLOR_WRITEMASK))]]);
    const { uniforms, blocks } = layoutOf(p), unit = gl.getParameter(gl.ACTIVE_TEXTURE);
    for (const [name, at, binding] of uniforms) {
      const v = gl.getUniform(p, at);
      if (binding === undefined) { out.set(name, plain(v)); continue; }
      gl.activeTexture(gl.TEXTURE0 + v); out.set(`texture ${name}`, gl.getParameter(binding));
    }
    gl.activeTexture(unit);
    for (let i = 0; i < blocks; i++) { const at = gl.getActiveUniformBlockParameter(p, i, gl.UNIFORM_BLOCK_BINDING); out.set(`block ${i}`, gl.getIndexedParameter(gl.UNIFORM_BUFFER_BINDING, at)); }
    for (const [k, more] of Object.entries(SWITCHED)) { const on = gl.isEnabled(gl[k]); out.set(k, on); if (on) for (const m of more) out.set(m, plain(gl.getParameter(gl[m]))); }
    return out;
  }
  const equal = (a, b) => Object.is(a, b) || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => Object.is(x, b[i])));
  const short = (v) => (v === null ? 'none' : typeof v === 'object' && !Array.isArray(v) ? 'another one' : JSON.stringify(v).slice(0, 90));
  const fault = (who, what, a, b) => { stats.faults++; const k = `${who}: ${what}`, e = faults.get(k); if (e) e.n++; else if (faults.size < 60) faults.set(k, { n: 1, lane: short(a), three: short(b) }); };
  const nothing = (c) => (c[0] === 'drawArrays' || c[0] === 'multiDrawArraysWEBGL' ? c[3] <= 0 : c[0] === 'drawElements' || c[0] === 'multiDrawElementsWEBGL' ? c[2] <= 0 : c[0] === 'drawArraysInstanced' ? c[3] <= 0 || c[4] <= 0 : c[2] <= 0 || c[5] <= 0);

  R.renderBufferDirect = function audited(camera, scene, geometry, material, object, group) {
    if (busy) return pace.call(R, camera, scene, geometry, material, object, group);
    const { short: s0, empty: e0 } = lane.stats;
    calls = []; pace.call(R, camera, scene, geometry, material, object, group);
    const mine = calls, took = lane.stats.short > s0, left = lane.stats.empty > e0; calls = null;
    if (!took && !left) return undefined;
    const key = `${props.get(material).currentProgram?.id} ${took}`, n = met.get(key) ?? 0;
    if (n >= first && Math.random() * every >= 1) return undefined;
    met.set(key, n + 1);
    const a = took ? read() : null, who = `${material.name || material.type} on ${object.name || object.type}`;
    busy = held = true; lane.on = false; calls = [];
    try { pace.call(R, camera, scene, geometry, material, object, group); } finally { busy = held = false; lane.on = true; }
    const theirs = calls.filter((c) => !nothing(c)); calls = null;
    if (left) { stats.leftOut++; if (theirs.length) fault(who, 'left out', 'nothing', theirs[0].join(' ')); return undefined; }
    stats.compared++;
    const b = read(), drawn = mine.filter((c) => !nothing(c));
    if (drawn.join('|') !== theirs.join('|')) fault(who, 'call', drawn.join('|'), theirs.join('|'));
    for (const [k, v] of b) if (!equal(a.get(k), v)) fault(who, k, a.get(k) ?? null, v);
    return undefined;
  };
  return (R.__paceAudit = { stats, faults, stop() { R.renderBufferDirect = pace; for (const k of CALLS) if (own[k]) gl[k] = real[k]; else delete gl[k]; if (multi) for (const k of Object.keys(pieces)) delete multi[k]; } });
}

/** One render of the scene in `every`, by whichever camera: the matrices must be what three would have made, the objects drawn those three's own walk finds. */
function auditScene({ renderer = window.__gl, scene = window.__scene, every = 5 } = {}) {
  const R = renderer, render = R.render, draw = R.renderBufferDirect, update = scene.updateMatrixWorld, plainUpdate = scene.constructor.prototype.updateMatrixWorld, stats = { renders: 0, objects: 0, matrices: 0, faults: 0 }, faults = new Map();
  let drawn = null;
  const fault = (k) => { stats.faults++; faults.set(k, (faults.get(k) ?? 0) + 1); }, nameOf = (o) => { let p = o; while (p.parent && !p.name) p = p.parent; return `${o.name || o.material?.name || o.type}${p === o ? '' : ` in ${p.name || p.type}`}`; };
  // three composes the matrix of every object that updates itself in every frame. Asked right after it, before a hook moves anything.
  function matrices(o) {
    if (o !== scene && o.parent && o.matrixWorldAutoUpdate && o.matrixAutoUpdate && o.updateMatrixWorld === plainUpdate && o.pivot == null) {
      stats.matrices++;
      const local = o.matrix.clone().compose(o.position, o.quaternion, o.scale), m = o.matrixWorld.clone().multiplyMatrices(o.parent.matrixWorld, local).elements, w = o.matrixWorld.elements, i = m.findIndex((x, k) => x !== w[k] && !(x !== x && w[k] !== w[k]));
      if (i >= 0) fault(`matrix of ${nameOf(o)}: element ${i} is off by ${Math.abs(m[i] - w[i]).toExponential(1)}, ${local.elements.every((x, k) => x === o.matrix.elements[k]) ? 'its own numbers are right' : 'its own numbers are old'}`);
    }
    for (const c of o.children) matrices(c);
  }
  scene.updateMatrixWorld = function checked(force) { update.call(scene, force); if (drawn) matrices(scene); };
  R.renderBufferDirect = function noted(c, s, g, m, o, group) { if (drawn && s === scene) drawn.add(o); return draw.call(R, c, s, g, m, o, group); };
  R.render = function watched(what, camera) {
    if (what !== scene || drawn !== null || camera.isArrayCamera || Math.random() * every >= 1) return render.call(R, what, camera);
    drawn = new Set(); let set;
    try { render.call(R, what, camera); } finally { set = drawn; drawn = null; }
    stats.renders++;
    // The frustum of three, from the camera as it was used.
    const e = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).elements, plane = (s, k) => { const p = [e[3] + s * e[k], e[7] + s * e[4 + k], e[11] + s * e[8 + k], e[15] + s * e[12 + k]], l = Math.hypot(p[0], p[1], p[2]); return p.map((x) => x / l); };
    const planes = [plane(-1, 0), plane(1, 0), plane(1, 1), plane(-1, 1), ...(camera.reversedDepth ? [[e[2], e[6], e[10], e[14]], plane(-1, 2)] : [plane(-1, 2), plane(1, 2)])].map((p) => { const l = Math.hypot(p[0], p[1], p[2]); return p.map((x) => x / l); });
    /** How far the ball reaches inside, in metres: less than nothing is outside. */
    const inside = (o) => { let b = o.boundingSphere; if (b === undefined) { if (o.geometry.boundingSphere === null) o.geometry.computeBoundingSphere(); b = o.geometry.boundingSphere; } else if (b === null) { o.computeBoundingSphere(); b = o.boundingSphere; }
      const m = o.matrixWorld.elements, { x, y, z } = b.center, c = [0, 1, 2].map((i) => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i]), r = b.radius * o.matrixWorld.getMaxScaleOnAxis(); return Math.min(...planes.map((p) => p[0] * c[0] + p[1] * c[1] + p[2] * c[2] + p[3] + r)); };
    const walk = (o) => {
      if (o.visible === false) return;
      if (o.layers.test(camera.layers) && (o.isMesh || o.isLine || o.isPoints)) {
        stats.objects++;
        const at = o.frustumCulled ? inside(o) : Infinity, list = Array.isArray(o.material) ? o.material : [o.material], seen = list.some((m) => m && m.visible !== false);
        // A ball that just touches a plane may fall to either side of it by rounding here.
        if (seen && at > 0.01 && !set.has(o)) fault(`not drawn: ${nameOf(o)}`);
        if ((at < -0.01 || !seen) && set.has(o)) fault(`drawn for nothing: ${nameOf(o)}`);
        set.delete(o);
      }
      for (const c of o.children) walk(c);
    };
    walk(scene);
    for (const o of set) if (o.isMesh || o.isLine || o.isPoints) fault(`drawn while hidden: ${nameOf(o)}`);
    return undefined;
  };
  return (R.__paceSceneAudit = { stats, faults, stop() { R.render = render; R.renderBufferDirect = draw; scene.updateMatrixWorld = update; } });
}

/** Both from the first draw of the page on: text to run before the game. */
const fromTheStart = `(() => { const auditDraws = ${auditDraws}, auditScene = ${auditScene}; const t = setInterval(() => {
  let s = window.__fly?.engine?.object; if (!s) return; while (s.parent) s = s.parent; const gl = s.__r3f?.root.getState().gl; if (!gl?.__flyPace) return;
  if (!gl.__paceAudit) { window.__scene = s; window.__gl = gl; auditDraws(); } if (window.__flyPace?.scene) { clearInterval(t); auditScene(); } }, 10); })()`;

module.exports = { auditDraws, auditScene, fromTheStart };
