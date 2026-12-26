/**
 * A WebGL2 context without a card, for three's real renderer in node. It keeps
 * the state a draw call depends on and writes down, for every draw, everything
 * that decides its pixels: program text, the value of every uniform, what each
 * sampler reads, the buffers behind the vertex array, blend, depth and cull
 * state, target and arguments. Two ways of drawing that leave the same list
 * draw the same picture (scripts/finish/verify-pace.mjs).
 */
const TYPES = { float: 0x1406, vec2: 0x8b50, vec3: 0x8b51, vec4: 0x8b52, int: 0x1404, ivec2: 0x8b53, ivec3: 0x8b54, ivec4: 0x8b55, uint: 0x1405, bool: 0x8b56, bvec2: 0x8b57, bvec3: 0x8b58, bvec4: 0x8b59,
  mat2: 0x8b5a, mat3: 0x8b5b, mat4: 0x8b5c, sampler2D: 0x8b5e, sampler3D: 0x8b5f, samplerCube: 0x8b60, sampler2DShadow: 0x8b62, sampler2DArray: 0x8dc1, sampler2DArrayShadow: 0x8dc4, samplerCubeShadow: 0x8dc5, uvec2: 0x8dc6, uvec3: 0x8dc7, uvec4: 0x8dc8, isampler2D: 0x8dca, usampler2D: 0x8dd2 };
const TARGET = { 0x8b5e: 0x0de1, 0x8b62: 0x0de1, 0x8dca: 0x0de1, 0x8dd2: 0x0de1, 0x8b5f: 0x806f, 0x8b60: 0x8513, 0x8dc5: 0x8513, 0x8dc1: 0x8c1a, 0x8dc4: 0x8c1a };
const NAMED = { TEXTURE0: 0x84c0, TEXTURE_2D: 0x0de1, TEXTURE_3D: 0x806f, TEXTURE_CUBE_MAP: 0x8513, TEXTURE_2D_ARRAY: 0x8c1a, LINES: 1, TRIANGLES: 4, FLOAT: 0x1406, UNSIGNED_SHORT: 0x1403, UNSIGNED_INT: 0x1405, INT: 0x1404, UNSIGNED_BYTE: 0x1401,
  ARRAY_BUFFER: 0x8892, ELEMENT_ARRAY_BUFFER: 0x8893, UNIFORM_BUFFER: 0x8a11, SAMPLER_2D: 0x8b5e, SAMPLER_2D_ARRAY: 0x8dc1, SAMPLER_CUBE: 0x8b60, SAMPLER_2D_SHADOW: 0x8b62, SAMPLER_CUBE_SHADOW: 0x8dc5, SAMPLER_2D_ARRAY_SHADOW: 0x8dc4, NO_ERROR: 0, NONE: 0, TEXTURE_CUBE_MAP_POSITIVE_X: 0x8515,
  BLEND: 0x0be2, CULL_FACE: 0x0b44, DEPTH_TEST: 0x0b71, STENCIL_TEST: 0x0b90, SCISSOR_TEST: 0x0c11, POLYGON_OFFSET_FILL: 0x8037, SAMPLE_ALPHA_TO_COVERAGE: 0x809e, CURRENT_PROGRAM: 0x8b8d, VERTEX_ARRAY_BINDING: 0x85b5, DRAW_FRAMEBUFFER_BINDING: 0x8ca6 };

/** The lines of a shader that its own #if decisions leave standing, with macros that are plain names replaced in uniform declarations. */
function preprocess(text) {
  const defs = new Map(), stack = [], out = [];
  const value = (expr) => {
    const e = expr.replace(/\/\/.*$/, '').replace(/defined\s*\(?\s*(\w+)\s*\)?/g, (_, n) => (defs.has(n) ? '1' : '0')).replace(/\b[A-Za-z_]\w*\b/g, (n) => { let v = defs.get(n), i = 0; while (v !== undefined && defs.has(v.trim()) && i++ < 9) v = defs.get(v.trim()); return v?.trim() || '0'; });
    try { return !!Function(`return (${e})`)(); } catch { return false; }
  };
  const live = () => stack.every((s) => s.on);
  for (const line of text.split('\n')) {
    const m = /^\s*#\s*(\w+)\s*(.*)$/.exec(line);
    if (!m) { if (live()) out.push(line); continue; }
    const [, word, rest] = m;
    if (word === 'ifdef' || word === 'ifndef' || word === 'if') { const on = live() && (word === 'if' ? value(rest) : defs.has(rest.trim().split(/\s/)[0]) === (word === 'ifdef')); stack.push({ on, done: on }); } else if (word === 'elif') { const s = stack.pop(), outer = live(), on = outer && !s.done && value(rest); stack.push({ on, done: s.done || on }); } else if (word === 'else') { const s = stack.pop(); stack.push({ on: live() && !s.done, done: true }); } else if (word === 'endif') stack.pop();
    else if (live() && word === 'define') { const d = /^(\w+)(\([^)]*\))?\s*(.*)$/.exec(rest); if (d) defs.set(d[1], d[3].replace(/\/\/.*$/, '')); } else if (live() && word === 'undef') defs.delete(rest.trim());
  }
  return { text: out.join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''), defs };
}
function reflect(sources) {
  const uniforms = [], attributes = [], seen = new Set();
  for (const [kind, raw] of sources) {
    const { text, defs } = preprocess(raw), size = (s) => { if (s === undefined) return 0; const e = s.replace(/\b[A-Za-z_]\w*\b/g, (n) => defs.get(n) ?? '0'); return Number(Function(`return (${e})`)()) || 1; };
    const structs = new Map();
    for (const m of text.matchAll(/struct\s+(\w+)\s*\{([^}]*)\}/g)) structs.set(m[1], [...m[2].matchAll(/(?:highp |mediump |lowp )?(\w+)\s+(\w+)\s*(?:\[\s*([^\]]+?)\s*\])?\s*;/g)].map((f) => [f[1], f[2], f[3]]));
    const add = (name, type, n) => { if (seen.has(name)) return; seen.add(name); uniforms.push({ name: n ? `${name}[0]` : name, type: TYPES[type], size: Math.max(1, n) }); };
    const each = (name, type, n) => { if (structs.has(type)) { const at = (p) => { for (const [t, f, c] of structs.get(type)) each(`${p}.${f}`, t, size(c)); }; if (n) for (let i = 0; i < n; i++) at(`${name}[${i}]`); else at(name); } else if (TYPES[type]) add(name, type, n); };
    for (const m of text.matchAll(/\buniform\s+(?:highp |mediump |lowp )?(\w+)\s+([^;{]+);/g)) for (const part of m[2].split(',')) { const q = /^\s*(\w+)\s*(?:\[\s*([^\]]+?)\s*\])?\s*$/.exec(part); if (q) each(q[1], m[1], size(q[2])); }
    if (kind === 'vertex') for (const m of text.matchAll(/^\s*(?:attribute|in)\s+(?:highp |mediump |lowp )?(\w+)\s+(\w+)\s*;/gm)) if (!attributes.some((a) => a.name === m[2])) attributes.push({ name: m[2], type: TYPES[m[1]] ?? TYPES.vec4, size: 1 });
  }
  return { uniforms, attributes };
}

// An array of the scene has one name in all contexts, and a constant one number, as on every card.
const known = new WeakMap(), constant = {};
let arrays = 0, constants = 0x100000;
const tag = (o) => { if (o === null || typeof o !== 'object') return o; if (o.byteLength === 4) return 'blank'; /* each renderer's own 1x1 stand-in */ if (!known.has(o)) known.set(o, `${o.constructor.name}#${++arrays}`); return known.get(o); };

/** What a buffer holds, in a word: whose array it came from, and a number made of all that stands in it now. A change that never reached the card shows. */
function holds(b) {
  if (!b) return undefined;
  if (b.sum === undefined && b.bytes) { let h = 0; for (let i = 0; i < b.bytes.length; i++) h = (Math.imul(h, 31) + b.bytes[i]) | 0; b.sum = h; }
  return b.bytes ? `${b.source}=${b.sum}` : b.source;
}
const bytesOf = (d, from = 0, n = d.length - from) => new Uint8Array(d.buffer, d.byteOffset + from * d.BYTES_PER_ELEMENT, n * d.BYTES_PER_ELEMENT);

export function recordingContext(canvas) {
  const S = { program: null, vao: null, unit: 0, units: [], array: null, framebuffer: null, fixed: new Map() }, draws = [], faults = [];
  let made = 0;
  const thing = (kind) => ({ kind, id: ++made }), defaultVAO = { kind: 'vao', id: 0, attribs: new Map(), index: null };
  S.vao = defaultVAO;
  const copy = (v) => (typeof v === 'number' || typeof v === 'boolean' ? Number(v) : Array.from(v)), fixed = (k) => (...a) => { S.fixed.set(k, a.join()); };
  const texture = (t) => (t ? t.source ?? `t${t.order ?? '?'}` : null);
  let blank = 0;
  // State that a switched-off stage ignores does not count.
  const state = () => { const on = (k) => S.fixed.get(`on${all[k]}`) === 1, skip = [on('BLEND') ? null : /^blend/, on('POLYGON_OFFSET_FILL') ? null : /^polygon/, on('STENCIL_TEST') ? null : /^stencil/, on('CULL_FACE') ? null : /^(cull|front)/].filter(Boolean); return [...S.fixed].filter(([k]) => !skip.some((r) => r.test(k))).sort().join(' '); };
  const record = (call, args) => {
    const p = S.program, u = {};
    for (const x of p.uniforms) {
      const v = p.values.get(x.name);
      if (TARGET[x.type]) { const list = Array.isArray(v) ? v : [v ?? 0]; u[x.name] = list.map((n) => texture(S.units[n]?.[TARGET[x.type]])).join(); } else u[x.name] = v === undefined ? 0 : v;
    }
    draws.push({ call, args: [...args], program: p.text, uniforms: u, buffers: [...S.vao.attribs].sort((a, b) => a[0] - b[0]).map(([loc, a]) => [p.attributes[loc]?.name, a.on, holds(a.buffer), a.spec, a.divisor]), index: args.length > 3 && call.includes('Elements') ? holds(S.vao.index) : null,
      state: state(), target: S.framebuffer?.order ?? 'canvas' });
  };
  // Many pieces in one call: which ones, in their order.
  const pieces = { multiDrawArraysWEBGL: (mode, starts, _s, counts, _c, n) => record('multiDrawArrays', [mode, 0, n, Array.from(starts.subarray(0, n)).join(), Array.from(counts.subarray(0, n)).join()]),
    multiDrawElementsWEBGL: (mode, counts, _c, type, starts, _s, n) => record('multiDrawElements', [mode, n, type, Array.from(starts.subarray(0, n)).join(), Array.from(counts.subarray(0, n)).join()]) };
  const gl = {
    canvas, drawingBufferWidth: canvas.width, drawingBufferHeight: canvas.height, draws, faults,
    getContextAttributes: () => ({ alpha: false, depth: true, stencil: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false }),
    isContextLost: () => false, getError: () => 0, checkFramebufferStatus: () => gl.FRAMEBUFFER_COMPLETE,
    getExtension: (n) => ({ KHR_parallel_shader_compile: { COMPLETION_STATUS_KHR: 0x91b1 }, EXT_clip_control: { clipControlEXT() {}, LOWER_LEFT_EXT: 1, ZERO_TO_ONE_EXT: 2 }, EXT_color_buffer_float: {}, EXT_color_buffer_half_float: {}, OES_texture_float_linear: {}, WEBGL_multi_draw: pieces }[n] ?? null),
    getSupportedExtensions: () => [], getShaderPrecisionFormat: () => ({ rangeMin: 127, rangeMax: 127, precision: 23 }),
    // Reading the state back, for pace-audit.cjs.
    getUniform: (p, l) => p.values.get(l.n) ?? 0, isEnabled: (c) => S.fixed.get(`on${c}`) === 1, getActiveUniformBlockParameter: () => 0, getIndexedParameter: () => null,
    getParameter: (p) => (p === all.CURRENT_PROGRAM ? S.program : p === all.VERTEX_ARRAY_BINDING ? S.vao : p === all.DRAW_FRAMEBUFFER_BINDING ? S.framebuffer : p === all.ACTIVE_TEXTURE ? 0x84c0 + S.unit
      : p === all.TEXTURE_BINDING_2D ? S.units[S.unit]?.[0x0de1] ?? null : p === all.TEXTURE_BINDING_2D_ARRAY ? S.units[S.unit]?.[0x8c1a] ?? null : p === all.TEXTURE_BINDING_CUBE_MAP ? S.units[S.unit]?.[0x8513] ?? null : p === gl.VERSION ? 'WebGL 2.0' : p === gl.SHADING_LANGUAGE_VERSION ? 'WebGL GLSL ES 3.00' : p === gl.SCISSOR_BOX || p === gl.VIEWPORT ? new Int32Array([0, 0, canvas.width, canvas.height]) : p === gl.MAX_TEXTURE_IMAGE_UNITS || p === gl.MAX_VERTEX_ATTRIBS ? 16 : p === gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS ? 32 : 4096),
    createShader: (type) => ({ ...thing('shader'), type }), shaderSource: (s, text) => { s.text = text; }, getShaderParameter: () => true, getShaderInfoLog: () => '', getShaderSource: (s) => s.text,
    createProgram: () => ({ ...thing('program'), shaders: [], values: new Map(), locations: new Map() }), attachShader: (p, s) => { p.shaders.push(s); },
    linkProgram: (p) => { p.text = p.shaders.map((s) => s.text).join('\n====\n'); Object.assign(p, reflect(p.shaders.map((s) => [s.type === gl.VERTEX_SHADER ? 'vertex' : 'fragment', s.text]))); },
    getProgramParameter: (p, q) => (q === all.ACTIVE_UNIFORM_BLOCKS ? 0 : q === gl.ACTIVE_UNIFORMS ? p.uniforms.length : q === gl.ACTIVE_ATTRIBUTES ? p.attributes.length : true), getProgramInfoLog: () => '',
    getActiveUniform: (p, i) => p.uniforms[i], getActiveAttrib: (p, i) => p.attributes[i], getAttribLocation: (p, n) => p.attributes.findIndex((a) => a.name === n),
    getUniformLocation: (p, n) => { if (!p.locations.has(n)) p.locations.set(n, { p, n }); return p.locations.get(n); },
    useProgram: (p) => { S.program = p; },
    activeTexture: (u) => { S.unit = u - 0x84c0; }, createTexture: () => thing('texture'), bindTexture: (t, x) => { (S.units[S.unit] ??= {})[t] = x; },
    createBuffer: () => thing('buffer'), createFramebuffer: () => ({ ...thing('framebuffer'), order: `f${++blank}` }), createRenderbuffer: () => thing('renderbuffer'), createSampler: () => thing('sampler'), createQuery: () => thing('query'),
    createVertexArray: () => ({ ...thing('vao'), attribs: new Map(), index: null }), bindVertexArray: (v) => { if (v?.dead) faults.push('bindVertexArray: attempt to use a deleted object'); else S.vao = v ?? defaultVAO; }, deleteVertexArray: (v) => { v.dead = true; if (S.vao === v) S.vao = defaultVAO; },
    bindBuffer: (t, b) => { if (t === 0x8893) S.vao.index = b; else if (t === 0x8892) S.array = b; },
    bufferData: (t, d) => { const b = t === 0x8893 ? S.vao.index : S.array; if (b && typeof d === 'object') { b.source = tag(d); b.bytes = Uint8Array.from(bytesOf(d)); b.sum = undefined; } },
    bufferSubData: (t, at, d, from, n) => { const b = t === 0x8893 ? S.vao.index : S.array; if (b) { b.source = tag(d); b.bytes?.set(bytesOf(d, from, n || undefined), at); b.sum = undefined; } },
    enableVertexAttribArray: (i) => { gl._at(i).on = true; }, disableVertexAttribArray: (i) => { gl._at(i).on = false; }, vertexAttribDivisor: (i, d) => { gl._at(i).divisor = d; },
    vertexAttribPointer: (i, ...spec) => { Object.assign(gl._at(i), { buffer: S.array, spec: spec.join() }); }, vertexAttribIPointer: (i, ...spec) => { Object.assign(gl._at(i), { buffer: S.array, spec: spec.join() }); },
    _at: (i) => { if (!S.vao.attribs.has(i)) S.vao.attribs.set(i, { on: false, buffer: null, spec: '', divisor: 0 }); return S.vao.attribs.get(i); },
    bindFramebuffer: (_t, f) => { S.framebuffer = f; },
    enable: (c) => S.fixed.set(`on${c}`, 1), disable: (c) => S.fixed.set(`on${c}`, 0), readPixels() {}, clientWaitSync: () => 0,
  };
  for (const k of ['blendFunc', 'blendFuncSeparate', 'blendEquation', 'blendEquationSeparate', 'blendColor', 'depthFunc', 'depthMask', 'colorMask', 'cullFace', 'frontFace', 'polygonOffset', 'stencilFunc', 'stencilOp', 'stencilMask', 'viewport', 'lineWidth']) gl[k] = fixed(k);
  for (const k of ['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D', 'texStorage2D', 'texStorage3D', 'compressedTexSubImage2D']) gl[k] = (t, ...a) => { const x = S.units[S.unit]?.[t >= 0x8515 && t <= 0x851a ? 0x8513 : t]; if (!x) return; const d = a.findLast((v) => v && typeof v === 'object'); if (d) x.source = tag(d); else x.order ??= ++blank; };
  for (const k of ['1f', '2f', '3f', '4f', '1i', '2i', '3i', '4i', '1ui', '2ui', '3ui', '4ui']) gl[`uniform${k}`] = (l, ...a) => { if (l) l.p.values.set(l.n, a.length === 1 ? copy(a[0]) : a.map(Number)); };
  for (const k of ['1fv', '2fv', '3fv', '4fv', '1iv', '2iv', '3iv', '4iv', '1uiv', '2uiv', '3uiv', '4uiv']) gl[`uniform${k}`] = (l, a) => { if (l) l.p.values.set(l.n, copy(a)); };
  for (const k of ['Matrix2fv', 'Matrix3fv', 'Matrix4fv']) gl[`uniform${k}`] = (l, _t, a) => { if (l) l.p.values.set(l.n, copy(a)); };
  for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) gl[k] = (...a) => record(k, a);
  const all = new Proxy(gl, {
    get(o, k) {
      if (k in o) return o[k];
      if (typeof k !== 'string') return undefined;
      if (/^[A-Z][A-Z0-9_]*$/.test(k)) { const t = /^TEXTURE(\d+)$/.exec(k); return (o[k] = t ? 0x84c0 + Number(t[1]) : NAMED[k] ?? (constant[k] ??= ++constants)); }
      return (o[k] = () => undefined);
    },
  });
  return all;
}

/** A canvas for the renderer to stand on. */
export const recordingCanvas = (width = 640, height = 360) => { const c = { width, height, style: {}, addEventListener() {}, removeEventListener() {} }; c.getContext = () => (c.gl ??= recordingContext(c)); return c; };
