import fs from 'node:fs';
import { workerText } from '../../lib/fly/finish/arrival/worker-text.js';

/**
 * The worker of the fall on a hollow card, in Node: every call is taken and none draws. It shows what a page would only show as a black picture:
 * a script that breaks, a uniform the shader does not have or never gets, a value that is no number. Used by verify-arrival.mjs.
 */
const file = (path) => fs.readFileSync(new URL(`../../public${path}`, import.meta.url));

export async function hollow({ place, ms, craft = 'vector', seconds = 12, ready = 7, script = () => {}, fps = 60, tiles = true, late = false, jump = false, size = [5120, 1440] }) {
  const said = [], faults = [], veiled = [], seen = [], sources = new Map(), given = new Map(), asked = [], values = {}; let whole = false, next = null, clock = 0, drawing = null, shot = {};
  const checks = (name, args) => { for (const v of args.flatMap((a) => (a?.length != null && typeof a !== 'string' ? [...a] : [a]))) if (typeof v === 'number' && !Number.isFinite(v)) { faults.push(`${name} is given ${v}`); return; } };
  const uniforms = (p) => [...p.shaders.map((s) => s.text).join('\n').matchAll(/uniform\s+\w+\s+([^;]+);/g)].flatMap((m) => m[1].split(',').map((n) => n.trim().replace(/\[.*$/, ''))).filter((n, i, all) => all.indexOf(n) === i);
  const does = {
    getExtension: (n) => (n === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: 'done' } : n.startsWith('EXT_disjoint') ? { TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2 } : { loseContext() {} }),
    createProgram: () => ({ shaders: [] }), createShader: () => ({ text: '' }), shaderSource: (s, text) => { s.text = text; }, attachShader: (p, s) => p.shaders.push(s),
    getProgramParameter: (p, what) => (what === 'ACTIVE_UNIFORMS' ? uniforms(p).length : true), getActiveUniform: (p, i) => ({ name: uniforms(p)[i] }), getUniformLocation: (p, name) => ({ p, name }), useProgram: (p) => { drawing = p; if (!given.has(p)) given.set(p, new Set()); },
    getQueryParameter: (q, what) => (what === 'QUERY_RESULT' ? 2e6 : true), getParameter: () => false, getAttachedShaders: (p) => p.shaders,
    drawArrays: () => { if (values.uFar && values.uInk && drawing && uniforms(drawing).includes('uInk') && whole) { veiled.push({ at: clock, alpha: values.uInk[0][3] }); whole = false; } if (uniforms(drawing).includes('uBalls')) whole = true; for (const n of uniforms(drawing)) if (!given.get(drawing).has(n)) faults.push(`${n} never gets a value`); }, drawArraysInstanced: () => does.drawArrays(), drawElements: () => does.drawArrays(),
  };
  const gl = new Proxy({}, { get: (_, name) => {
    if (typeof name !== 'string') return undefined; if (/^[A-Z][A-Z0-9_]+$/.test(name)) return name; if (does[name]) return does[name];
    if (name.startsWith('uniform')) return (at, ...args) => { if (!at) { faults.push(`${name}: a uniform the shader does not have (${JSON.stringify(args).slice(0, 80)})`); return; } if (at.p !== drawing) faults.push(`${at.name} is given to another program`); given.get(at.p)?.add(at.name); values[at.name] = args.map((a) => (a?.length != null && typeof a !== 'string' ? [...a] : a)); checks(at.name, args); };
    if (name.startsWith('create')) return () => ({}); return (...args) => checks(name, args.filter((a) => typeof a === 'number'));
  } });
  const flat = () => new Proxy({ canvas: null }, { get: (t, k) => (k === 'measureText' ? () => ({ width: 30 }) : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(120) }) : t[k] ?? (() => {})), set: () => true });
  class Offscreen { constructor(w, h) { this.width = w; this.height = h; } getContext() { return flat(); } }
  const self = {
    postMessage: (m) => { said.push({ at: clock, ...m }); shot = { ...shot, ...m }; }, requestAnimationFrame: (f) => { next = f; }, createImageBitmap: async () => ({ width: 512, height: 512, close() {} }), fonts: { add() {} }, close() { self.closed = true; }, isSecureContext: true,
  };
  const answer = (bytes, json) => ({ ok: true, status: 200, headers: new Map(), blob: async () => ({ size: 9000, type: 'image/png', slice: () => ({}), arrayBuffer: async () => bytes }), json: async () => json });
  const fetch_ = async (url) => { asked.push(url); if (url === 'https://tiles.openfreemap.org/planet') return answer(null, { tiles: ['https://tiles.openfreemap.org/planet/now/{z}/{x}/{y}.pbf'] }); if (!url.startsWith('http://game')) { if (!tiles) throw new Error('no line'); return answer(new ArrayBuffer(0)); } const b = file(new URL(url).pathname); return answer(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
  const run = new Function('self', 'fetch', 'OffscreenCanvas', 'FontFace', `return ${workerText(jump)}`); run(self, fetch_, Offscreen, class { load() { return Promise.resolve(); } });
  const say = (data) => self.onmessage({ data });
  say({ canvas: { width: 0, height: 0, getContext: () => { said.push({ at: clock, opened: asked.length }); return gl; }, addEventListener() {} }, card: !late, size, base: 'http://game/', place, ms, craft, ...(jump && { kind: 'jump' }) });
  const settle = () => new Promise((r) => { setTimeout(r, 0); });
  for (let i = 0; i < seconds * fps; i++) {
    clock = i / fps; script(clock, say, shot); if (ready != null && !jump) { say({ p: Math.min(1, clock / ready) }); if (clock >= ready) say({ ready: true }); }
    if (i % 6 === 0) await settle(); const f = next; next = null; f?.(clock * 1000 + 100); seen.push({ t: clock, s: shot.s, high: shot.high, box: values.uKind, values: { ...values } });
  }
  return { said, veiled, faults: [...new Set(faults)], seen, asked, self };
}
