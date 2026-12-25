/**
 * PACE: a small change to a big buffer (lib/fly/finish/pace/ranges.js) leaves on the card what three would have left, and moves little.
 *
 * three's real renderer over a context without a card whose buffers behave as ANGLE's do on Windows (Buffer11.cpp): every buffer
 * has a copy the page writes into and one the card draws from, the newer one is copied WHOLE when the other is asked for, what the
 * card itself has written is the newest, copyBufferSubData changes a range of the newest. It also holds WebGL's rules for all that.
 */
import { register } from 'node:module';
import assert from 'node:assert/strict';
register('../_node-resolve.mjs', import.meta.url);
const T = await import('three');
const { recordingCanvas } = await import('./fixtures/recording-gl.mjs');
const { installRanges } = await import('../../lib/fly/finish/pace/ranges.js');

let failed = 0, passed = 0;
const check = (name, ok, more = '') => { if (ok) { passed++; console.log(`  ok   ${name}`); } else { failed++; console.log(`  FAIL ${name} ${more}`); } };
const random = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ARRAY = 0x8892, INDEX = 0x8893, READ = 0x8f36, WRITE = 0x8f37, OUT = 0x8c8e, STATIC = 0x88e4;

/** Buffers as ANGLE keeps them. frame: what the card has not finished yet makes a write wait. */
function angle(gl) {
  const at = new Map(), A = { errors: [], moved: 0, waits: 0, frame: 0, reads: [], out: null, drawing: false, discard: false };
  const error = (what) => A.errors.push(what), of = (t) => (t === INDEX ? gl.getParameter(gl.VERTEX_ARRAY_BINDING)?.index : at.get(t));
  const store = (b, kind) => (b[kind] ??= { bytes: new Uint8Array(b.size), turn: -1, busy: -9 });
  /** The copy of this kind, brought up to date. */
  const fresh = (b, kind) => { const s = store(b, kind), n = b.newest; if (n && n !== s && n.turn > s.turn) { s.bytes.set(n.bytes); s.turn = n.turn; A.moved += b.size; n.busy = A.frame; } return s; };
  const wrote = (b, s) => { s.turn = (b.turn = (b.turn ?? 0) + 1); b.newest = s; };
  const put = (b, to, src) => { const s = fresh(b, 'page'); if (s.busy > A.frame - 2) A.waits++; s.bytes.set(src, to); wrote(b, s); };
  const own = { bindBuffer: gl.bindBuffer, getParameter: gl.getParameter };
  gl.bindBuffer = (t, b) => { if (b) { const kind = t === INDEX ? 'index' : t === READ || t === WRITE ? null : 'other'; if (kind && b.type && b.type !== kind) error('an index buffer bound for something else'); if (kind) b.type ??= kind; } if (t !== INDEX) at.set(t, b); own.bindBuffer(t, b); };
  gl.getParameter = (p) => (p === 0x8894 ? at.get(ARRAY) ?? null : p === READ || p === WRITE ? at.get(p) ?? null : own.getParameter(p));
  gl.bufferData = (t, d, usage) => { const b = of(t); if (!b) return error('bufferData without a buffer'); b.size = typeof d === 'number' ? d : d.byteLength; b.still = usage === STATIC; b.page = b.card = b.newest = undefined; put(b, 0, typeof d === 'number' ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength)); };
  gl.bufferSubData = (t, to, d, from = 0, n = 0) => { const b = of(t); if (!b) return error('bufferSubData without a buffer'); const u = d.BYTES_PER_ELEMENT ?? 1, bytes = n ? n * u : d.byteLength - from * u; if (to + bytes > b.size || from * u + bytes > d.byteLength) return error('bufferSubData beyond the end'); put(b, to, new Uint8Array(d.buffer, d.byteOffset + from * u, bytes)); };
  gl.copyBufferSubData = (r, w, from, to, bytes) => {
    const a = at.get(r), b = at.get(w); if (!a || !b) return error('copy without buffers'); if ((a.type === 'index') !== (b.type === 'index')) return error('copy between an index and other numbers'); if (from + bytes > a.size || to + bytes > b.size) return error('copy beyond the end');
    const s = b.newest ?? store(b, 'page'); s.bytes.set(a.newest.bytes.subarray(from, from + bytes), to); a.newest.busy = A.frame; if (s === b.page) s.busy = A.frame; A.moved += bytes; wrote(b, s);
  };
  gl.beginTransformFeedback = () => { A.drawing = true; }; gl.endTransformFeedback = () => { A.drawing = false; };
  gl.bindBufferBase = (t, _i, b) => { if (t === OUT) A.out = b; };
  const enable = gl.enable, disable = gl.disable; gl.enable = (c) => { if (c === 0x8c89) A.discard = true; else enable(c); }; gl.disable = (c) => { if (c === 0x8c89) A.discard = false; else disable(c); };
  for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
    const draw = gl[k];
    gl[k] = (...a) => {
      const vao = own.getParameter(gl.VERTEX_ARRAY_BINDING);
      if (A.drawing) {
        if (!A.out) return error('feedback into nothing'); if (!A.discard) error('feedback that also draws'); if (!own.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)) error('feedback with the screen bound');
        for (const [t, b] of at) if (b === A.out) error(`what is written is bound to ${t.toString(16)} too`); if ([...vao.attribs.values()].some((x) => x.on && x.buffer === A.out)) error('what is written is read');
        const s = fresh(A.out, 'card'); s.bytes.fill(0, 0, 8); wrote(A.out, s); return undefined;
      }
      if (A.discard) error('a picture without points');
      const seen = [...vao.attribs].filter(([, x]) => x.on && x.buffer).map(([i, { buffer: b }]) => [i, hash(fresh(b, 'card').bytes)]); if (k.includes('Elements') && vao.index) seen.push(['index', hash(fresh(vao.index, 'card').bytes)]);
      A.reads.push(JSON.stringify(seen)); return draw(...a);
    };
  }
  return A;
}
const hash = (b) => { let h = b.length; const w = new Uint32Array(b.buffer, b.byteOffset, b.byteLength >> 2); for (let i = 0; i < w.length; i++) h = Math.imul(h ^ w[i], 0x01000193) + i | 0; return h; };

function side(on) {
  const canvas = recordingCanvas(), gl = canvas.getContext(), A = angle(gl), renderer = new T.WebGLRenderer({ canvas, context: gl }); renderer.debug.checkShaderErrors = false;
  return { renderer, A, gl, draws: gl.draws, lane: on ? installRanges(renderer) : null };
}
/** Chunks of a city, a pool that is filled piece by piece, instances, small ones, one in three bytes: changed as the game changes them. */
function world(rnd) {
  const scene = new T.Scene(), all = [], material = new T.MeshBasicMaterial(), give = (o) => { o.frustumCulled = false; scene.add(o); all.push(o); return o; }, fill = (a) => { for (let i = 0; i < a.length; i++) a[i] = Math.floor(rnd() * 200) - (a instanceof Uint8Array ? 0 : 90); return a; };
  const make = (n, usage) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(fill(new Float32Array(n * 3)), 3).setUsage(usage)); g.setAttribute('uv', new T.BufferAttribute(fill(new Int16Array(n * 2)), 2, true)); g.setAttribute('normal', new T.BufferAttribute(fill(new Int8Array(n * 3)), 3, true)); return g; };
  for (let i = 0; i < 4; i++) give(new T.Mesh(make(60000, i % 2 ? T.DynamicDrawUsage : T.StaticDrawUsage), new T.MeshLambertMaterial({ map: new T.DataTexture(new Uint8Array(4), 1, 1) })));
  give(new T.Mesh(make(300, T.StaticDrawUsage), material));
  const pool = make(90000, T.DynamicDrawUsage); pool.setIndex(new T.BufferAttribute(new Uint32Array(120000), 1).setUsage(T.DynamicDrawUsage)); give(new T.Mesh(pool, material));
  const many = give(new T.InstancedMesh(new T.BoxGeometry(), material, 9000)); fill(many.instanceMatrix.array);
  const lanes = new T.InterleavedBuffer(fill(new Float32Array(80000)), 8).setUsage(T.DynamicDrawUsage), g = new T.BufferGeometry(); g.setAttribute('position', new T.InterleavedBufferAttribute(lanes, 3, 0)); g.setAttribute('color', new T.InterleavedBufferAttribute(lanes, 4, 4)); give(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true })));
  const attributes = [...new Set(all.flatMap((o) => [...Object.values(o.geometry.attributes).map((a) => a.data ?? a), o.geometry.index, o.instanceMatrix].filter(Boolean)))];
  return { scene, attributes, fill, change() {
    for (let k = 1 + Math.floor(rnd() * 5); k > 0; k--) {
      const a = attributes[Math.floor(rnd() * attributes.length)], { array } = a, whole = rnd() < 0.05, n = whole ? array.length : Math.min(array.length, 1 + Math.floor(rnd() ** 3 * array.length * 0.4)), from = whole ? 0 : Math.floor(rnd() * (array.length - n));
      for (let i = from; i < from + n; i++) array[i] = Math.floor(rnd() * 120);
      if (!whole) a.addUpdateRange(from, n); a.needsUpdate = true;
    }
  } };
}

let wrong = null, errors = [], draws = 0, state = null; const moved = [0, 0], waits = [0, 0], parts = { adopted: 0, parts: 0, spares: 0, spareMB: 0 };
const WORLDS = 2; let clock = 0; performance.now = () => clock;
for (let seed = 1; seed <= WORLDS && !wrong; seed++) {
  // Two worlds from the same numbers: three clears the ranges of an attribute when it has sent them.
  const sides = [false, true].map((on) => ({ ...side(on), w: world(random(seed * 7919)) })), camera = new T.PerspectiveCamera(60, 1, 0.1, 100);
  for (let frame = 0; frame < 150 && !wrong; frame++) {
    clock += 16.7;
    for (const s of sides) { s.A.frame++; s.A.reads.length = 0; s.draws.length = 0; if (frame === 1) s.A.moved = s.A.waits = 0; if (frame) s.w.change(); s.renderer.render(s.w.scene, camera); }
    const [a, b] = sides; draws += a.A.reads.length;
    if (a.A.reads.length !== b.A.reads.length) wrong = `seed ${seed} frame ${frame}: ${a.A.reads.length} draws and ${b.A.reads.length}`;
    else { const i = a.A.reads.findIndex((r, j) => r !== b.A.reads[j]); if (i >= 0) wrong = `seed ${seed} frame ${frame}, draw ${i}: ${a.A.reads[i]} | ${b.A.reads[i]}`; }
    for (let i = 0; i < a.draws.length && !state; i++) for (const k of ['call', 'program', 'state', 'target']) if (a.draws[i][k] !== b.draws[i]?.[k]) state = `seed ${seed} frame ${frame}, draw ${i}: ${k} ${k === 'program' ? '' : `${a.draws[i][k]} | ${b.draws[i]?.[k]}`}`;
  }
  sides.forEach((s, i) => { moved[i] += s.A.moved; waits[i] += s.A.waits; errors.push(...s.A.errors); });
  for (const k in parts) parts[k] += sides[1].lane.stats[k];
}
const mb = (b) => (b / 1048576).toFixed(0);
check(`every draw reads the same numbers, ${draws} draws of ${WORLDS} worlds`, !wrong, wrong ?? '');
check('with the same program, state and target', !state, state ?? '');
check('no rule of WebGL is broken', !errors.length, [...new Set(errors)].slice(0, 4).join('; '));
// An index, three bytes to a corner and what is small go whole as before, and adopting a buffer copies it once.
check(`the card copies a third of it: ${mb(moved[0])} MB as three does it, ${mb(moved[1])} so`, moved[1] < moved[0] / 2.5);
check(`writes that wait for the card: ${waits[0]} before, ${waits[1]} now`, waits[1] < waits[0] * 0.75);
check(`few spares: ${parts.spares} of ${parts.spareMB.toFixed(0)} MB for ${parts.parts} parts, ${parts.adopted} buffers adopted`, parts.spareMB / WORLDS < 24 && parts.adopted > 4 * WORLDS);
assert.equal(failed, 0, `${failed} of ${failed + passed} checks failed`);
console.log(`verify-pace-ranges: ${passed} checks passed`);
