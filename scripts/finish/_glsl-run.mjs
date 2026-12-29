/**
 * Runs the text of a shader in node, so that a check can ask the very lines the card gets and not a copy of them. Reads the part of GLSL our own code is written
 * in: functions, vectors and matrices, swizzles, loops, out parameters, defines. What it cannot read is an error with its line, as it is for the card.
 *
 *   const g = glsl(TEXT, { defines: { FLY_IMAGE: '' } });      g.set({ vP: [0, 1, 2], uShade: (x, y) => [r, g, b, a] });      g.call('dOwnSun', n, l);  g.get('dSun')
 *   g.run('normal = normalize(viewMatrix[1].xyz);')            statements among its functions and globals
 *
 * Numbers are doubles, vectors arrays, matrices { cols }. A texture is a function of its coordinates: (x, y) for texelFetch, (x, y, layer) for the others.
 * Derivatives are what set({ __px: width }) says a pixel is wide: for whoever only wants to know that patterns are averaged at all.
 */
const TYPES = new Set(['void', 'bool', 'int', 'uint', 'float', 'vec2', 'vec3', 'vec4', 'ivec2', 'ivec3', 'ivec4', 'uvec2', 'uvec4', 'bvec2', 'bvec3', 'bvec4', 'mat2', 'mat3', 'mat4', 'sampler2D', 'sampler3D', 'sampler2DArray', 'usampler2D', 'samplerCube', 'sampler2DShadow']);
const SKIP = new Set(['flat', 'smooth', 'highp', 'mediump', 'lowp', 'const', 'in', 'uniform', 'varying', 'attribute', 'out', 'inout']), SIZE = { vec2: 2, vec3: 3, vec4: 4, ivec2: 2, ivec3: 3, ivec4: 4, uvec2: 2, uvec4: 4, bvec2: 2, bvec3: 3, bvec4: 4 }, AT = { x: 0, y: 1, z: 2, w: 3, r: 0, g: 1, b: 2, a: 3, s: 0, t: 1, p: 2, q: 3 };

function words(text, defines) {
  const def = new Map(Object.entries(defines)), out = [], on = [];
  text = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).replace(/\\\n/g, ' ');
  text.split('\n').forEach((raw, i) => {
    const l = raw.replace(/\/\/.*$/, ''), m = /^\s*#\s*(\w+)\s*(\w*)\s*(.*)$/.exec(l);
    if (m) { const [, what, name, rest] = m; if (what === 'define') { if (on.every(Boolean)) def.set(name, rest.trim()); } else if (what === 'ifdef') on.push(def.has(name)); else if (what === 'ifndef') on.push(!def.has(name)); else if (what === 'else') on.push(!on.pop()); else if (what === 'endif') on.pop(); else if (what === 'if') throw new Error(`glsl: line ${i + 1}: #if is not read here`); return; }
    if (!on.every(Boolean)) return;
    const take = (s, depth) => { for (const t of s.match(/\d*\.\d+(?:[eE][-+]?\d+)?|\d+\.(?:[eE][-+]?\d+)?|\d+[eE][-+]?\d+|0x[\da-fA-F]+u?|\d+u?|[A-Za-z_]\w*|<<=|>>=|\+\+|--|<<|>>|<=|>=|==|!=|&&|\|\||\^\^|[-+*/%&|^]=|\S/g) ?? []) { if (def.has(t) && depth < 12) take(def.get(t), depth + 1); else out.push({ t, l: i + 1 }); } }; take(l, 0);
  });
  return out;
}

// ---- what operators and built-in functions do, whatever they are given
const map = (f, ...a) => { const n = a.reduce((m, v) => (Array.isArray(v) ? Math.max(m, v.length) : m), 0); if (!n) return f(...a); const out = new Array(n); for (let i = 0; i < n; i++) out[i] = f(...a.map((v) => (Array.isArray(v) ? v[i] : v))); return out; };
const timesV = (m, v) => m.cols[0].map((_, r) => m.cols.reduce((s, c, k) => s + c[r] * v[k], 0)), vTimes = (v, m) => m.cols.map((c) => c.reduce((s, x, k) => s + x * v[k], 0));
const dot = (a, b) => (Array.isArray(a) ? a.reduce((s, v, i) => s + v * b[i], 0) : a * b), length = (a) => Math.sqrt(dot(a, a)), fract = (v) => v - Math.floor(v), clamp1 = (v, a, b) => Math.min(b, Math.max(a, v));
const RT = {
  cp: (v) => (Array.isArray(v) ? v.slice() : v), add: (a, b) => map((x, y) => x + y, a, b), sub: (a, b) => map((x, y) => x - y, a, b), div: (a, b) => map((x, y) => x / y, a, b), neg: (a) => map((x) => -x, a),
  mul: (a, b) => (a?.cols ? (b?.cols ? { cols: b.cols.map((c) => timesV(a, c)) } : Array.isArray(b) ? timesV(a, b) : { cols: a.cols.map((c) => c.map((x) => x * b)) }) : b?.cols ? vTimes(a, b) : map((x, y) => x * y, a, b)),
  eq: (a, b) => (Array.isArray(a) ? a.every((v, i) => v === b[i]) : a === b), swz: (v, k) => (k.length === 1 ? v[k[0]] : k.map((i) => v[i])), idx: (v, i) => (v.cols ? v.cols[i] : v[i]),
  put: (v, k, x) => { if (k.length === 1) v[k[0]] = x; else k.forEach((i, j) => { v[i] = x[j]; }); return x; },
  make: (type, a) => {
    if (type === 'float') return +(Array.isArray(a[0]) ? a[0][0] : a[0]); if (type === 'int' || type === 'uint') return Math.trunc(Array.isArray(a[0]) ? a[0][0] : +a[0]); if (type === 'bool') return !!a[0];
    if (type.startsWith('mat')) { const n = +type[3]; if (a.length === 1 && a[0].cols) return { cols: a[0].cols.slice(0, n).map((c) => c.slice(0, n)) }; const f = a.flat(); return { cols: Array.from({ length: n }, (_, c) => (a.length === 1 ? Array.from({ length: n }, (_, r) => (r === c ? a[0] : 0)) : f.slice(c * n, c * n + n))) }; }
    const n = SIZE[type], f = a.flat(), whole = type[0] === 'i' || type[0] === 'u'; if (f.length === 1) return Array(n).fill(whole ? Math.trunc(f[0]) : +f[0]); if (f.length < n) throw new Error(`glsl: ${type} of ${f.length} numbers`); return f.slice(0, n).map((v) => (whole ? Math.trunc(v) : +v));
  },
};
const B = {
  dot, length, distance: (a, b) => length(map((x, y) => x - y, a, b)), normalize: (a) => { const l = length(a); return a.map((v) => v / l); }, cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  reflect: (i, n) => { const d = 2 * dot(n, i); return i.map((v, k) => v - d * n[k]); }, transpose: (m) => ({ cols: m.cols[0].map((_, r) => m.cols.map((c) => c[r])) }),
  mix: (a, b, t) => map((x, y, k) => (typeof k === 'boolean' ? (k ? y : x) : x * (1 - k) + y * k), a, b, t), clamp: (v, a, b) => map(clamp1, v, a, b), smoothstep: (a, b, v) => map((p, q, x) => { const t = clamp1((x - p) / (q - p), 0, 1); return t * t * (3 - 2 * t); }, a, b, v), step: (a, v) => map((p, x) => (x < p ? 0 : 1), a, v),
  min: (a, b) => map(Math.min, a, b), max: (a, b) => map(Math.max, a, b), pow: (a, b) => map((x, y) => x ** y, a, b), mod: (a, b) => map((x, y) => x - y * Math.floor(x / y), a, b), atan: (a, b) => (b === undefined ? map(Math.atan, a) : map(Math.atan2, a, b)), fract: (a) => map(fract, a), sign: (a) => map(Math.sign, a),
  lessThan: (a, b) => map((x, y) => x < y, a, b), greaterThan: (a, b) => map((x, y) => x > y, a, b), any: (a) => a.some(Boolean), all: (a) => a.every(Boolean), not: (a) => map((x) => !x, a),
  ...Object.fromEntries(['abs', 'floor', 'ceil', 'sqrt', 'sin', 'cos', 'tan', 'asin', 'acos', 'exp', 'log', 'exp2', 'log2', 'round'].map((f) => [f, (a) => map(Math[f] ?? ((x) => 2 ** x), a)])), inversesqrt: (a) => map((x) => 1 / Math.sqrt(x), a),
  texelFetch: (s, at) => s(...at), texture: (s, at) => s(...at), textureGrad: (s, at) => s(...at), textureLod: (s, at) => s(...at),
};

export function glsl(text, { defines = {} } = {}) {
  const G = { __px: 0 }, F = {}, OUTS = {}, types = new Map(); let T = words(text, defines), at = 0;
  const fail = (what) => { const t = T[Math.min(at, T.length - 1)]; throw new Error(`glsl: line ${t?.l}: ${what} at "${T.slice(at, at + 6).map((q) => q.t).join(' ')}"`); }, peek = (k = 0) => T[at + k]?.t, next = () => { if (at >= T.length) fail('it ends'); return T[at++].t; }, eat = (t) => { if (peek() !== t) fail(`${t} is missing`); at++; }, has = (t) => (peek() === t ? (at++, true) : false), name = (t) => /^[A-Za-z_]\w*$/.test(t ?? '');
  let scopes = []; const known = (n) => scopes.some((s) => s.has(n)), ref = (n) => (known(n) ? `$${n}` : types.has(n) ? `G.${n}` : fail(`nobody knows ${n}`));

  // ---- expressions: JavaScript that gives the value; an lvalue also says how it is set
  const LEVELS = [['||'], ['^^'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']], WORK = { '+': 'RT.add', '-': 'RT.sub', '*': 'RT.mul', '/': 'RT.div' };
  const setTo = (e, js) => (e.set ? e.set(js) : fail('this cannot be set'));
  function primary() {
    const t = next();
    if (t === '(') { const e = expression(); eat(')'); return { js: `(${e.js})` }; }
    if (/^[\d.]/.test(t)) return { js: String(Number(t.replace(/u$/, ''))) };
    if (t === 'true' || t === 'false') return { js: t }; if (!name(t)) { at--; fail('no expression'); }
    if (TYPES.has(t) && peek() === '[') { at++; if (peek() !== ']') expression(); eat(']'); eat('('); const a = []; do a.push(assignment()); while (has(',')); eat(')'); return { js: `[${a.map((q) => q.js).join(',')}]` }; } // a list written out
    if (peek() === '(' && (TYPES.has(t) || F[t] !== undefined || B[t] || ['dFdx', 'dFdy', 'fwidth'].includes(t))) {
      at++; const a = []; if (peek() !== ')') do a.push(assignment()); while (has(',')); eat(')');
      if (TYPES.has(t)) return { js: `RT.make('${t}',[${a.map((q) => q.js).join(',')}])` }; if (F[t] !== undefined) { const o = OUTS[t]; if (!o.length) return { js: `F.${t}(${a.map((q) => q.js).join(',')})` }; return { js: `((r)=>{${o.map((i, k) => setTo(a[i], `r[${k + 1}]`)).join(';')};return r[0];})(F.${t}(${a.map((q) => q.js).join(',')}))` }; }
      if (!B[t]) return { js: `RT.mul(G.__px,B.sign(B.abs(RT.add(${a[0].js},1e9))))` }; return { js: `B.${t}(${a.map((q) => q.js).join(',')})` };
    }
    if (peek() === '(') fail(`nobody knows ${t}()`); const r = ref(t); return { js: r, set: (v) => `${r}=RT.cp(${v})`, own: r };
  }
  function postfix() {
    let e = primary();
    for (;;) {
      if (has('.')) { const s = next(); if (![...s].every((c) => c in AT)) fail(`.${s} is nothing`); const k = `[${[...s].map((c) => AT[c])}]`, b = e; e = { js: `RT.swz(${b.js},${k})`, ...(b.own && { own: b.own, set: (v) => `RT.put(${b.own},${k},${v})` }) }; if (b.path) e.set = (v) => `RT.put(${b.path},${k},${v})`; } else if (has('[')) { const i = expression(); eat(']'); const b = e, p = `RT.idx(${b.js},${i.js})`; e = { js: p, path: p, own: p, set: (v) => `${b.js}[${i.js}]=RT.cp(${v})` }; } else if (peek() === '++' || peek() === '--') { const o = next(); e = { js: `(${setTo(e, `${e.js}${o === '++' ? '+1' : '-1'}`)})` }; } else return e;
    }
  }
  function unary() { if (has('-')) return { js: `RT.neg(${unary().js})` }; if (has('+')) return unary(); if (has('!')) return { js: `!(${unary().js})` }; if (peek() === '++' || peek() === '--') { const o = next(), e = unary(); return { js: `(${setTo(e, `${e.js}${o === '++' ? '+1' : '-1'}`)})` }; } return postfix(); }
  function binary(l) {
    if (l === LEVELS.length) return unary(); let a = binary(l + 1);
    while (LEVELS[l].includes(peek())) { const o = next(), b = binary(l + 1); a = { js: WORK[o] ? `${WORK[o]}(${a.js},${b.js})` : o === '==' ? `RT.eq(${a.js},${b.js})` : o === '!=' ? `!RT.eq(${a.js},${b.js})` : o === '^^' ? `(!!(${a.js})!==!!(${b.js}))` : `(${a.js}${o}${b.js})` }; } return a;
  }
  function ternary() { const c = binary(0); if (!has('?')) return c; const a = assignment(); eat(':'); const b = assignment(); return { js: `((${c.js})?${a.js}:${b.js})` }; }
  function assignment() { const a = ternary(), o = peek(); if (o === '=') { at++; const b = assignment(); return { js: `(${setTo(a, b.js)})` }; } if (/^[-+*/]=$/.test(o ?? '')) { at++; const b = assignment(); return { js: `(${setTo(a, `${WORK[o[0]]}(${a.js},${b.js})`)})` }; } return a; }
  function expression() { let a = assignment(); while (has(',')) a = { js: `(${a.js},${assignment().js})` }; return a; }

  // ---- statements
  const type = () => { while (SKIP.has(peek())) at++; const t = next(); if (!TYPES.has(t)) { at--; fail('no type'); } return t; }, isType = () => SKIP.has(peek()) || (TYPES.has(peek()) && peek(1) !== '(');
  const blank = (t, n) => (n ? `Array.from({length:${n}},()=>${blank(t)})` : SIZE[t] ? `Array(${SIZE[t]}).fill(0)` : t.startsWith('mat') ? `RT.make('${t}',[0])` : '0');
  function variables(global) {
    const t = type(), out = [];
    do { const n = next(); if (!name(n)) { at--; fail('no name'); } let many = 0; if (has('[')) { many = Number(expression().js); eat(']'); } const init = has('=') ? `RT.cp(${assignment().js})` : blank(t, many); if (global) { types.set(n, t); if (/^sampler|^usampler/.test(t)) out.push(`G.${n}??=null`); else out.push(`G.${n}=${init}`); } else { scopes.at(-1).add(n); out.push(`let $${n}=${init}`); } } while (has(','));
    eat(';'); return `${out.join(';')};`;
  }
  function block() { eat('{'); scopes.push(new Set()); let s = ''; while (peek() !== '}') s += statement(); eat('}'); scopes.pop(); return `{${s}}`; }
  const body = () => { if (peek() === '{') return block(); scopes.push(new Set()); const s = statement(); scopes.pop(); return `{${s}}`; }; let gives = null;
  function statement() {
    const t = peek();
    if (t === '{') return block(); if (has(';')) return ''; if (isType()) return variables(false);
    if (has('if')) { eat('('); const c = expression(); eat(')'); const a = body(); return `if(${c.js})${a}${has('else') ? `else ${body()}` : ''}`; }
    if (has('for')) { eat('('); scopes.push(new Set()); const a = has(';') ? ';' : isType() ? variables(false) : `${expression().js};${(eat(';'), '')}`, c = expression().js; eat(';'); const s = peek() === ')' ? '' : expression().js; eat(')'); const b = body(); scopes.pop(); return `{${a}for(;${c};${s})${b}}`; }
    if (has('return')) { const v = peek() === ';' ? 'undefined' : expression().js; eat(';'); return `return ${gives(`RT.cp(${v})`)};`; } if (has('break')) { eat(';'); return 'break;'; } if (has('continue')) { eat(';'); return 'continue;'; } if (has('discard')) { eat(';'); return 'throw DISCARD;'; }
    const e = expression(); eat(';'); return `${e.js};`;
  }
  const js = [];
  while (at < T.length) {
    let i = at; while (SKIP.has(T[i]?.t)) i++; if (T[i + 2]?.t !== '(' || !name(T[i + 1]?.t)) { js.push(variables(true)); continue; }
    type(); const n = next(), ps = [], outs = []; eat('('); if (peek() !== ')') do { let o = false; while (SKIP.has(peek())) { const w = next(); if (w === 'out' || w === 'inout') o = true; } const t = next(); if (!TYPES.has(t)) fail('no type'); if (t === 'void') break; const p = next(); if (o) outs.push(ps.length); ps.push([p, t]); } while (has(',')); eat(')');
    const key = F[n] === undefined ? n : `${n}__${ps.map(([, t]) => t).join('_')}`; if (has(';')) { F[n] ??= null; OUTS[n] ??= outs; continue; } F[n] ??= null; OUTS[n] ??= outs; scopes = [new Set(ps.map(([p]) => p))]; const all = outs.map((k) => `$${ps[k][0]}`); gives = (v) => (outs.length ? `[${v},${all.join(',')}]` : v); const b = block(); scopes = [];
    const f = `function(${ps.map(([p, t]) => `$${p}${outs.some((k) => ps[k][0] === p) ? `=${blank(t)}` : ''}`).join(',')}){${b}${outs.length ? `return ${gives('undefined')};` : ''}}`;
    js.push(key === n ? `F.${n}=${f};` : `{const one=F.${n},two=${f};F.${n}=(...a)=>(Array.isArray(a[0])===${!!SIZE[ps[0][1]]}?two(...a):one(...a));}`); // the same name for a number and for a vector
  }
  const DISCARD = new Error('discard'); new Function('G', 'F', 'B', 'RT', 'DISCARD', js.join('\n'))(G, F, B, RT, DISCARD);
  const g = {
    set(o) { for (const [k, v] of Object.entries(o)) { if (k !== '__px' && !types.has(k)) throw new Error(`glsl: there is no ${k}`); G[k] = Array.isArray(v) && !Array.isArray(v[0]) ? v.slice() : v; } return g; }, get: (n) => { if (!types.has(n)) throw new Error(`glsl: there is no ${n}`); return G[n]; },
    call: (n, ...a) => { if (!F[n]) throw new Error(`glsl: there is no ${n}()`); return F[n](...a); }, functions: () => Object.keys(F), discards: (f) => { try { f(); return false; } catch (e) { if (e === DISCARD) return true; throw e; } },
    /** Statements at the end of the text; what they declare stays. */
    run(more) { const T0 = T, at0 = at; T = words(more, defines); at = 0; const out = []; try { while (at < T.length) out.push(isType() ? variables(true) : statement()); } finally { T = T0; at = at0; } new Function('G', 'F', 'B', 'RT', 'DISCARD', out.join('\n'))(G, F, B, RT, DISCARD); return g; },
  };
  return g;
}
