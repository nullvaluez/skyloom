/** PACE: what the game keeps on the graphics card, piece by piece and by who asked for it. Used by pace.cjs memory and tour.cjs --card. */
const { asked } = require('./pace-names.cjs');

/** In the page before the game: books every picture and buffer that is allocated, and strikes it out when it is deleted. */
function ledger() {
  const P = WebGL2RenderingContext.prototype, books = new Map(), bound = new Map(), L = window.__ledger = { books, peak: 0, now: 0 };
  const BYTES = { 0x8058: 4, 0x8c43: 4, 0x8051: 3, 0x8c41: 3, 0x8229: 1, 0x822b: 2, 0x8232: 1, 0x8238: 2, 0x822d: 2, 0x822f: 4, 0x881a: 8, 0x881b: 6, 0x8814: 16, 0x8815: 12, 0x822e: 4, 0x8230: 8, 0x8c3a: 4, 0x8c3d: 4, 0x8d62: 2, 0x8d7c: 4, 0x8d70: 16, 0x8d76: 8, 0x8236: 4, 0x8234: 2, 0x823c: 8, 0x81a5: 2, 0x81a6: 4, 0x88f0: 4, 0x8cac: 4, 0x8cad: 8, 0x8059: 4, 0x906f: 4, 0x8f97: 4, 0x8f94: 1 };
  const NAMES = { 0x8058: 'rgba8', 0x8c43: 'srgba8', 0x881a: 'rgba16f', 0x8814: 'rgba32f', 0x822d: 'r16f', 0x822e: 'r32f', 0x822f: 'rg16f', 0x8229: 'r8', 0x822b: 'rg8', 0x81a5: 'd16', 0x81a6: 'd24', 0x88f0: 'd24s8', 0x8cac: 'd32f', 0x8c3a: 'r11g11b10f', 0x8d70: 'rgba32ui', 0x8d76: 'rgba16ui' };
  // Unsized ones by format and type; block compression by its half or whole byte a texel.
  const unsized = (format, type) => ({ 0x1908: 4, 0x1907: 3, 0x1903: 1, 0x8227: 2, 0x1906: 1, 0x1909: 1, 0x1902: 4, 0x84f9: 4 }[format] ?? 4) * (type === 0x1406 ? 4 : type === 0x140b || type === 0x8d61 || type === 0x1403 ? 2 : 1);
  const packed = (f) => (f >= 0x83f0 && f <= 0x83f1) || (f >= 0x8c4c && f <= 0x8c4d) || f === 0x9274 || f === 0x9275 || (f >= 0x8dbb && f <= 0x8dbc) ? .5 : 1;
  const mips = (w, h, d, levels) => { let n = 0; for (let i = 0; i < levels; i++) n += Math.max(1, w >> i) * Math.max(1, h >> i) * d; return n; };
  const put = (id, kind, bytes, what) => { const old = books.get(id); if (old) L.now -= old.bytes; const e = { kind, bytes, what, stack: bytes > 5e5 ? new Error().stack : (old?.stack ?? '') }; books.set(id, e); L.now += bytes; if (L.now > L.peak) L.peak = L.now; };
  const strike = (id) => { const e = books.get(id); if (e) { L.now -= e.bytes; books.delete(id); } };
  const wrap = (k, f) => { const g = P[k]; if (g) P[k] = function (...a) { const r = g.apply(this, a); f(a, r); return r; }; };
  let unit = 0; const at = (t) => `${unit}/${t >= 0x8515 && t <= 0x851a ? 0x8513 : t}`, tex = (t) => bound.get(at(t));
  Error.stackTraceLimit = 40;
  wrap('activeTexture', ([u]) => { unit = u; });
  wrap('bindTexture', ([t, x]) => { bound.set(at(t), x); });
  wrap('bindBuffer', ([t, x]) => { bound.set(`b${t}`, x); });
  wrap('bindRenderbuffer', ([, x]) => { bound.set('r', x); });
  wrap('texStorage2D', ([t, n, f, w, h]) => put(tex(t), t === 0x8513 ? 'cube' : 'picture', mips(w, h, t === 0x8513 ? 6 : 1, n) * (BYTES[f] ?? packed(f)), `${w}x${h}${t === 0x8513 ? 'x6' : ''} ${NAMES[f] ?? f.toString(16)} ${n} levels`));
  wrap('texStorage3D', ([t, n, f, w, h, d]) => { let b = 0; for (let i = 0; i < n; i++) b += Math.max(1, w >> i) * Math.max(1, h >> i) * (t === 0x806f ? Math.max(1, d >> i) : d); put(tex(t), t === 0x806f ? 'volume' : 'stack', b * (BYTES[f] ?? packed(f)), `${w}x${h}x${d} ${NAMES[f] ?? f.toString(16)} ${n} levels`); });
  wrap('texImage2D', (a) => { const [t, level, f] = a; if (level !== 0) { const e = books.get(tex(t)); if (e && a.length === 9) { const b = a[3] * a[4] * (BYTES[f] ?? unsized(a[6], a[7])); e.bytes += b; L.now += b; } return; } const long = a.length >= 9, w = long ? a[3] : a[5]?.width ?? a[5]?.videoWidth ?? 0, h = long ? a[4] : a[5]?.height ?? a[5]?.videoHeight ?? 0; put(tex(t), 'picture', w * h * (BYTES[f] ?? unsized(long ? a[6] : a[3], long ? a[7] : a[4])), `${w}x${h} ${NAMES[f] ?? f.toString(16)}`); });
  wrap('texImage3D', (a) => { const [t, level, f, w, h, d] = a; if (level === 0) put(tex(t), t === 0x806f ? 'volume' : 'stack', w * h * d * (BYTES[f] ?? unsized(a[7], a[8])), `${w}x${h}x${d} ${NAMES[f] ?? f.toString(16)}`); });
  wrap('compressedTexImage2D', ([t, level, f, w, h]) => { const b = Math.ceil(w / 4) * Math.ceil(h / 4) * 16 * packed(f); if (level === 0) put(tex(t), 'picture', b, `${w}x${h} compressed`); else { const e = books.get(tex(t)); if (e) { e.bytes += b; L.now += b; } } });
  wrap('generateMipmap', ([t]) => { const e = books.get(tex(t)); if (e && !/levels|mips/.test(e.what)) { L.now += e.bytes / 3; e.bytes *= 4 / 3; e.what += ' mips'; } });
  wrap('renderbufferStorage', ([, f, w, h]) => put(bound.get('r'), 'renderbuffer', w * h * (BYTES[f] ?? 4), `${w}x${h} ${NAMES[f] ?? f.toString(16)}`));
  wrap('renderbufferStorageMultisample', ([, n, f, w, h]) => put(bound.get('r'), 'renderbuffer', w * h * n * (BYTES[f] ?? 4), `${w}x${h} x${n} ${NAMES[f] ?? f.toString(16)}`));
  wrap('bufferData', ([t, d]) => put(bound.get(`b${t}`), t === 0x8893 ? 'indices' : t === 0x8a11 ? 'uniforms' : 'vertices', typeof d === 'number' ? d : d?.byteLength ?? 0, ''));
  for (const k of ['deleteTexture', 'deleteBuffer', 'deleteRenderbuffer']) wrap(k, ([x]) => strike(x));
  // Drawing pads on the page's side keep four bytes a pixel until somebody makes them small.
  L.pads = [];
  for (const C of [globalThis.HTMLCanvasElement, globalThis.OffscreenCanvas]) if (C) { const g = C.prototype.getContext, seen = new WeakSet(); C.prototype.getContext = function (kind, ...a) { if (kind === '2d' && !seen.has(this)) { seen.add(this); L.pads.push([new WeakRef(this), new Error().stack]); } return g.call(this, kind, ...a); }; }
}

/** Prints it: totals by kind, then the largest askers with what they keep. */
async function tellLedger(page, dir, most = 45) {
  const { now, peak, pads, list } = await page.evaluate(() => {
    const names = new Map(), R = window.__gl; // the picture's own name, where three has given it one
    if (R) { const seen = new Set(), tex = (x) => { if (!x?.isTexture || seen.has(x)) return; seen.add(x); const w = R.properties.get(x).__webglTexture; if (w && x.name) names.set(w, x.name); }; let s = window.__fly?.engine?.object; while (s?.parent) s = s.parent; s?.traverse((o) => { for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (!m) continue; for (const v of Object.values(m)) tex(v); for (const u of Object.values(R.properties.get(m).uniforms ?? m.uniforms ?? {})) (Array.isArray(u?.value) ? u.value : [u?.value]).forEach(tex); } }); }
    const L = window.__ledger; return { now: L.now, peak: L.peak, pads: L.pads.map(([r, stack]) => { const c = r.deref(); return c && c.width * c.height > 60000 ? { w: c.width, h: c.height, stack } : null; }).filter(Boolean), list: [...L.books].map(([id, e]) => ({ ...e, name: names.get(id) ?? '' })) };
  });
  const MB = (b) => (b / 1048576).toFixed(0), kinds = new Map(), who = new Map();
  for (const e of list) { const k = kinds.get(e.kind) ?? kinds.set(e.kind, [0, 0]).get(e.kind); k[0]++; k[1] += e.bytes; if (e.bytes < 5e5) { const w = who.get('small ones') ?? who.set('small ones', { bytes: 0, n: 0, what: new Map() }).get('small ones'); w.bytes += e.bytes; w.n++; continue; }
    const by = asked(e.stack, dir).filter((x) => !/finish\/pace\/submit|frame-loop-lean|resource-lifetime|gpu-context/.test(x)).slice(0, 2).join(' < ') || 'unknown', w = who.get(by) ?? who.set(by, { bytes: 0, n: 0, what: new Map() }).get(by); w.bytes += e.bytes; w.n++; const s = `${e.name ? `${e.name} ` : ''}${e.kind} ${e.what}`.trim(), x = w.what.get(s) ?? w.what.set(s, [0, 0]).get(s); x[0]++; x[1] += e.bytes; }
  console.log(`\nON THE GRAPHICS CARD: ${MB(now)} MB booked, ${MB(peak)} at most. ${[...kinds].sort((a, b) => b[1][1] - a[1][1]).map(([k, [n, b]]) => `${n} ${k} ${MB(b)}`).join(', ')}`);
  for (const [by, w] of [...who].sort((a, b) => b[1].bytes - a[1].bytes).slice(0, most)) console.log(`${MB(w.bytes).padStart(6)} MB  ${String(w.n).padStart(4)} x ${by}\n             ${[...w.what].sort((a, b) => b[1][1] - a[1][1]).slice(0, 4).map(([s, [n, b]]) => `${n} x ${s} = ${MB(b)}`).join('; ')}`);
  const by = new Map(); for (const p of pads) { const k = asked(p.stack, dir).slice(0, 2).join(' < ') || 'unknown', e = by.get(k) ?? by.set(k, [0, 0, new Set()]).get(k); e[0]++; e[1] += p.w * p.h * 4; e[2].add(`${p.w}x${p.h}`); }
  console.log(`\nDRAWING PADS of the page: ${pads.length}, ${MB(pads.reduce((n, p) => n + p.w * p.h * 4, 0))} MB`); for (const [k, [n, b, sizes]] of [...by].sort((a, b) => b[1][1] - a[1][1]).slice(0, 20)) console.log(`${MB(b).padStart(6)} MB  ${String(n).padStart(4)} x ${k}  ${[...sizes].slice(0, 4).join(' ')}`);
}
module.exports = { ledger, tellLedger };
