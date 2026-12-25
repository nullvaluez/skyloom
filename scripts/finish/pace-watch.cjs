/** PACE: what a visit does to the page, noted from its first line on, and names for its long tasks. Used by pace-visit.cjs and tour.cjs. */
const fs = require('node:fs'), path = require('node:path'), { analyse, between, startOf, asked } = require('./pace-names.cjs');

/** In the page before the game: notes shaders, programs, the curtain and long tasks. Asks the driver nothing the game does not ask. */
function watch({ salt, title, quality, fade, live = false }) {
  Object.defineProperty(navigator, 'webdriver', { configurable: true, get: () => false }); performance.setResourceTimingBufferSize(6000);
  if (!live) Object.assign(window, { __flyGovPin: 'hold', __flyWeatherOverride: 'baseline' }); if (!title) Object.assign(window, { __flyTitleBypass: true, __flyVisualsOverride: 'enhanced' });
  try { for (const [k, v] of [['fly-quality-tier', quality], ['fly-sound-on', '0']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch { /* private mode */ }
  if (fade) window.__flyGroundTwinHold = new Promise((r) => { window.__flyGroundFull = r; });
  const V = window.__visit = { programs: [], curtain: [], tasks: [], marks: {} }, now = () => performance.now(), P = WebGL2RenderingContext.prototype, by = new WeakMap(), texts = new WeakMap(), kinds = new WeakMap(), DONE = 0x91b1, orig = {};
  performance.mark('pace-zero'); V.zero = performance.getEntriesByName('pace-zero')[0].startTime;
  for (const k of ['createShader', 'shaderSource', 'linkProgram', 'attachShader', 'getProgramParameter', 'getProgramInfoLog', 'getActiveUniform', 'getUniformLocation', 'useProgram', 'drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) orig[k] = P[k];
  P.shaderSource = function (s, t) { const m = /\nvoid main\s*\(\s*(?:void)?\s*\)\s*\{/.exec(t), u = m && salt ? `${t.slice(0, m.index)}\nfloat salt${salt}(){return ${salt}.;}\nvoid main() {if(salt${salt}()<0.)return;${t.slice(m.index + m[0].length)}` : t; texts.set(s, t); orig.shaderSource.call(this, s, u); };
  P.createShader = function (kind) { const s = orig.createShader.call(this, kind); kinds.set(s, kind === this.VERTEX_SHADER ? 'vertex' : 'fragment'); return s; };
  P.attachShader = function (p, s) { let r = by.get(p); if (!r) by.set(p, (r = { name: '', kb: 0, from: 0, ready: 0, waited: 0, drawn: 0 })); const t = texts.get(s) || ''; (r.texts ??= []).push([kinds.get(s), t]); r.kb += t.length / 1000; r.name ||= (/#define SHADER_NAME (\S+)/.exec(t) || /#define SHADER_TYPE (\S+)/.exec(t) || [])[1] || ''; orig.attachShader.call(this, p, s); };
  P.linkProgram = function (p) { const r = by.get(p); if (r) { r.from = now(); const k = Error.stackTraceLimit; Error.stackTraceLimit = 50; r.stack = new Error().stack; Error.stackTraceLimit = k; V.programs.push(r); } orig.linkProgram.call(this, p); };
  const timed = (k) => { P[k] = function (p, ...a) { const r = by.get(p), t0 = now(), v = orig[k].call(this, p, ...a); if (r && !r.ready) { const t = now(); if (k === 'getProgramParameter' && a[0] === DONE) { if (v) r.ready = t; } else { r.ready = t; r.waited = t - t0; } } return v; }; };
  ['getProgramParameter', 'getProgramInfoLog', 'getActiveUniform', 'getUniformLocation'].forEach(timed);
  // What makes ANGLE compile a program again at its first draw: a target without exactly one colour picture, and small integers read as floats.
  const arrays = new WeakMap(), frames = new WeakMap(), canvas = { colours: new Set([0]), draws: [0] }, bare = {}; let vao = bare, frame = canvas;
  const wrap = (k, f) => { const g = P[k]; P[k] = function (...a) { f.apply(this, a); return g.apply(this, a); }; };
  wrap('bindVertexArray', (v) => { vao = v ?? bare; });
  wrap('vertexAttribPointer', (i, _n, type, norm) => { let m = arrays.get(vao); if (!m) arrays.set(vao, (m = new Map())); m.set(i, type >= 0x1400 && type <= 0x1405 && !norm); });
  wrap('vertexAttribIPointer', (i) => { arrays.get(vao)?.set(i, false); });
  wrap('bindFramebuffer', (t, f) => { if (t !== 0x8ca8) frame = f ? frames.get(f) ?? (frames.set(f, { colours: new Set(), draws: [0] }), frames.get(f)) : canvas; });
  for (const k of ['framebufferTexture2D', 'framebufferTextureLayer', 'framebufferRenderbuffer']) wrap(k, (t, at) => { if (t !== 0x8ca8 && at >= 0x8ce0 && at < 0x8d00) frame.colours.add(at - 0x8ce0); });
  wrap('drawBuffers', (l) => { frame.draws = l.flatMap((x, i) => (x === 0 ? [] : [i])); });
  const reasons = () => { const out = [], n = frame.draws.filter((i) => frame.colours.has(i)).length; if (n !== 1) out.push(n ? `${n} colour targets` : 'no colour target'); const m = arrays.get(vao); if (m) for (const [i, bad] of m) if (bad) { const name = current.names?.get(i); if (name) out.push(`integers in ${name}`); } return out; };
  const attrib = P.getAttribLocation; P.getAttribLocation = function (p, name) { const i = attrib.call(this, p, name), r = by.get(p); if (r && i >= 0) (r.names ??= new Map()).set(i, name); return i; };
  // Used before it has linked: the page goes on, the graphics process stands until it has.
  V.blind = []; let current = null; P.useProgram = function (p) { current = p ? by.get(p) : null; if (current && !current.used) { current.used = true; if (!current.ready && orig.getProgramParameter.call(this, p, DONE) === false) V.blind.push({ name: current.name, at: Math.round(now()), since: Math.round(now() - current.from), stack: new Error().stack }); } orig.useProgram.call(this, p); };
  for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) P[k] = function (...a) { if (current && !current.drawn) { current.drawn = now(); const why = reasons(); if (why.length) current.twice = why; } return orig[k].apply(this, a); };
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) V.tasks.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch { /* not here */ }
  let last = '';
  setInterval(() => {
    const b = window.__flyBoot, r = window.__fly, w = r?.worldReadiness, one = window.__flyStats?.oneReveal, line = b ? `${b.phase} ${w ? w.blocking.join('+') : ''}` : 'page';
    if (line !== last) { V.curtain.push([Math.round(now()), line]); last = line; }
    if (r?.framesRendered && !V.marks.frame) V.marks.frame = now();
    if (r?.engine && !V.marks.engine) V.marks.engine = now();
    if (b?.pct === 100 && !V.marks.curtain) { V.marks.curtain = now(); V.programsThen = V.programs.length; V.terms = window.__flyOneReveal ?? one ?? null; V.absent = r?.arrivals?.missing(null) ?? null; V.arrival = r?.arrivalStats && { reason: r.arrivalStats.reason, holdMs: r.arrivalStats.holdMs }; }
    if (r && !V.marks.curtain && now() - (V.states?.at(-1)?.t ?? -1e9) > 480) { const e = r.engine, g = r.terraStats, n = (o, k) => (o?.stats ? Number(o.stats[k] || 0) : 0);
      (V.states ??= []).push({ t: Math.round(now()), frames: r.framesRendered | 0, camZ: g?.camTileZ, targetZ: g?.targetZ, down: e?.downloading, sharp: g?.sharp, models: !!r.modelsReady, live: !!r.liveFleetReady, surf: r.earthSurface?.near && [r.earthSurface.near.done, r.earthSurface.near.total, r.earthSurface.near.ready], b: [n(r.satBuildings, 'queued'), n(r.satBuildings, 'building')], prog: V.programs.filter((p) => !p.ready).length }); }
    const t = r?.terrainPrewarm?.state; if (t && t.status !== V.ground?.at(-1)?.[1]) (V.ground ??= []).push([Math.round(now()), t.status]);
  }, 40);
}

/** Samples the main thread from now on. The function it returns ends that and says when it began on the page's own clock. */
async function sample(page, cdp) {
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await cdp.send('Profiler.start');
  return async () => { const at = await page.evaluate(function paceMark() { const t = performance.now(); while (performance.now() - t < 8); return t; }), { profile } = await cdp.send('Profiler.stop'); return { profile, from: startOf(profile, 'paceMark', at) }; };
}

/**
 * ANGLE compiles a program when it links, on a thread of its own, for one colour target and float attributes. If the first draw is another one, it
 * compiles once more, on the main thread of the graphics process, and every page waits. This traces that process; the function it returns lists those
 * second compiles with the program they belong to and why, on the page's clock.
 */
async function graphics(page, cdp) {
  const done = new Promise((res) => cdp.once('Tracing.tracingComplete', res));
  await cdp.send('Tracing.start', { transferMode: 'ReturnAsStream', traceConfig: { recordMode: 'recordAsMuchAsPossible', includedCategories: ['blink.user_timing', 'gpu.angle'], excludedCategories: ['*'] } });
  return async () => {
    const { zero, programs } = await page.evaluate(() => { const V = window.__visit; return { zero: V.zero, programs: V.programs.map((p) => ({ name: p.name, twice: p.twice, drawn: Math.round(p.drawn), words: Object.fromEntries(p.texts.map(([kind, t]) => [kind, [...new Set(t.match(/\b[A-Za-z]\w{3,}/g))]])) })) }; });
    await cdp.send('Tracing.end'); const { stream } = await done, parts = [];
    for (;;) { const c = await cdp.send('IO.read', { handle: stream, size: 4 << 20 }); parts.push(Buffer.from(c.data, c.base64Encoded ? 'base64' : 'utf8')); if (c.eof) break; }
    const ev = JSON.parse(Buffer.concat(parts).toString('utf8')).traceEvents, names = new Map(ev.filter((e) => e.name === 'thread_name').map((e) => [`${e.pid}/${e.tid}`, e.args.name])), mark = ev.find((e) => e.name === 'pace-zero');
    // Whose text is it? The program that has the most of its names (ANGLE puts _u before each), rare ones first.
    const sets = programs.map((p) => ({ vertex: new Set(p.words.vertex), fragment: new Set(p.words.fragment) })), common = new Map(); for (const s of sets) for (const k of ['vertex', 'fragment']) for (const w of s[k]) common.set(w, (common.get(w) ?? 0) + 1);
    const who = (hlsl, kind) => { const w = [...new Set((hlsl.match(/\b_u[A-Za-z]\w{3,}/g) ?? []).map((x) => x.slice(2)))]; let best = null, score = 0; sets.forEach((s, i) => { let n = programs[i].twice ? 1e-3 : 0; for (const x of w) if (s[kind].has(x)) n += 1 / common.get(x); if (n > score) { score = n; best = programs[i]; } }); return best ?? { name: '?' }; };
    const all = ev.filter((e) => e.ph === 'X' && e.name === 'D3DCompile'), main = all.filter((e) => names.get(`${e.pid}/${e.tid}`) === 'CrGpuMain').sort((a, b) => a.ts - b.ts), sum = (l) => Math.round(l.reduce((n, e) => n + e.dur / 1000, 0));
    const own = (l) => Math.round(l.reduce((n, e) => n + (e.tdur ?? e.dur) / 1000, 0));
    console.log(`\nSHADERS: ${all.length} compiled in ${sum(all)} ms (${own(all)} of processor time), ${main.length} of them on the main thread of the graphics process in ${sum(main)} ms (${own(main)}), while everything waited:`);
    // What else held its main thread: the outermost event of a stop and the longest ones inside it.
    const at = (e) => ((e.ts - (mark ?? all[0]).ts) / 1e6 + (mark ? zero / 1000 : 0)).toFixed(1).padStart(7), long = ev.filter((e) => e.ph === 'X' && e.dur > 25000 && names.get(`${e.pid}/${e.tid}`) === 'CrGpuMain').sort((a, b) => a.ts - b.ts || b.dur - a.dur); let end = 0;
    for (const e of long) { if (e.ts < end) continue; end = e.ts + e.dur; const inner = long.filter((x) => x !== e && x.ts >= e.ts && x.ts < end).sort((a, b) => b.dur - a.dur); if (!inner.some((x) => x.name === 'D3DCompile') && e.name !== 'D3DCompile') console.log(`${at(e)} s ${String(Math.round(e.dur / 1000)).padStart(6)} ms ${String(Math.round((e.tdur ?? e.dur) / 1000)).padStart(6)} own  ${e.name} ${JSON.stringify(e.args).slice(0, 90)} ${inner.slice(0, 3).map((x) => `> ${x.name} ${Math.round(x.dur / 1000)}`).join(' ')}`); }
    for (const e of main.filter((x) => x.dur > 15000)) { const text = e.args.source ?? '', kind = /PS_OUTPUT/.test(text) ? 'fragment' : 'vertex', p = who(text, kind); console.log(`${at(e)} s ${String(Math.round(e.dur / 1000)).padStart(6)} ms ${String(Math.round((e.tdur ?? e.dur) / 1000)).padStart(6)} own  ${kind.padEnd(8)}  ${p.name}  ${p.twice?.join(', ') ?? 'no reason known'}`); }
    return main.length;
  };
}

/** Reads a profile through the source maps in dir (a build with FLY_SOURCE_MAPS=1). tell(tasks, n): what the n longest of them did. */
function named(profile, from, dir) {
  const A = analyse(profile, 1, dir);
  return { A, tell: (tasks, most = 12) => { for (const [t, d, when] of [...tasks].sort((a, b) => b[1] - a[1]).slice(0, most)) { console.log(`\ntask at ${(t / 1000).toFixed(1)} s, ${d} ms${when ? `, ${when}` : ''}`); between(A, profile, from, t, t + d, 0.2, 22).forEach(([ms, k]) => console.log(`  ${String(ms).padStart(5)}  ${k}`)); } } };
}

/** Programs that were used before they had linked, by whom, and how long after they were begun. */
function blind(list, dir) { for (const b of list ?? []) console.log(`  USED UNLINKED at ${(b.at / 1000).toFixed(1)} s, ${b.since} ms after it was begun: ${b.name}  ${asked(b.stack, dir).slice(0, 4).join(' < ')}`); }

/** Who asked for the programs that nobody drew before the curtain was up, by the first lines of our own on the way there. */
function askers(v, dir) {
  const C = v.marks.curtain, by = new Map();
  for (const p of v.programs) { if (p.from > C || (p.drawn && p.drawn < C)) continue; const k = asked(p.stack, dir).slice(0, 4).join(' < ') || 'unknown', e = by.get(k) ?? by.set(k, [0, []]).get(k); e[0] += (p.ready || C) - p.from; e[1].push(`${p.name}${p.drawn ? '*' : ''}`); }
  blind(v.blind, dir);
  console.log('\nLINKED BEFORE THE CURTAIN, NOT DRAWN BEFORE IT (seconds of linking, who asked, names; * drawn later)');
  for (const [k, [ms, names]] of [...by].sort((a, b) => b[1][0] - a[1][0]).slice(0, 30)) console.log(`${(ms / 1000).toFixed(1).padStart(6)}  ${names.length} x  ${k}\n          ${[...new Set(names)].map((n) => `${names.filter((x) => x === n).length} ${n}`).join(', ').slice(0, 300)}`);
}

/** In the page, once the curtain is up: the aircraft stands, the full ground program may come, and the change is watched frame by frame. */
async function filmFade() {
  const r = window.__fly, f = r.flight, step = f.step.bind(f), at = f.pos.clone(), heading = f.heading, V = window.__visit, state = r.criticalTerrain, now = () => performance.now(), wait = (ms) => new Promise((q) => setTimeout(q, ms));
  let scene = r.engine.object; while (scene.parent) scene = scene.parent;
  const gl = scene.__r3f.root.getState().gl, src = gl.domElement, shots = [], frames = [], out = { before: state.status, twin: state.twin, previews: state.previews };
  f.step = (dt, c, floor) => { step(dt, { ...c, turn: 0, pitch: 0, boost: false }, floor); f.pos.copy(at); f.heading = heading; f.bank = f.pitch = 0; f.agl = at.y - f.groundElev; f.view?.pos?.copy(at); };
  let on = true, last = now(), taken = 0, change = 0;
  const loop = () => { if (!on) return; const t = now(); frames.push([Math.round(t), +(t - last).toFixed(1)]); last = t; if (state.status === 'publishing' && !change) change = t;
    if (shots.length === 0 || (change && t - taken > 90 && t - change < 3500)) { taken = t; shots.push([Math.round(t), createImageBitmap(src)]); } requestAnimationFrame(loop); };
  requestAnimationFrame(loop); await wait(3000);
  const t0 = now(), programs = gl.info.programs.length; window.__flyGroundFull();
  while (state.status !== 'ready' && now() - t0 < 120000) await wait(20);
  out.ready = now(); await wait(3500); on = false; f.step = step;
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), film = [];
  for (const [t, b] of shots) { const i = await b; c.width = 64; c.height = 36; g.drawImage(i, 0, 0, 64, 36); const d = g.getImageData(0, 0, 64, 36).data, light = []; for (let k = 0; k < d.length; k += 4) light.push(+(.2126 * d[k] + .7152 * d[k + 1] + .0722 * d[k + 2]).toFixed(1)); c.width = 1200; c.height = 675; g.drawImage(i, 0, 0, 1200, 675); film.push({ t: Math.round(t - (change || t0)), light, jpg: c.toDataURL('image/jpeg', .88) }); i.close(); }
  return { ...out, wait: Math.round(change - t0), took: Math.round(out.ready - change), after: state.status, programs: [programs, gl.info.programs.length], frames: frames.map(([t, d]) => [Math.round(t - (change || t0)), d]), linked: V.programs.filter((p) => p.from > t0).map((p) => [p.name, Math.round(p.kb), Math.round(p.from - t0), Math.round((p.ready || NaN) - p.from), Math.round(p.waited)]), film };
}

/** What the film says (pictures and numbers go to `out`): slow frames, second ground programs, and the largest step between two neighbouring pictures beside the whole change. */
function fadeReport(F, out) {
  F.film.forEach((x, i) => fs.writeFileSync(path.join(out, `fade-${String(i).padStart(2, '0')}.jpg`), Buffer.from(x.jpg.split(',')[1], 'base64')));
  const far = (a, b) => { const d = a.light.map((v, i) => b.light[i] - v); return [Math.max(...d.map(Math.abs)), d.reduce((n, v) => n + Math.abs(v), 0) / d.length]; }, r1 = (x) => x.toFixed(1), slow = (a, b) => F.frames.filter(([t, d]) => t > a && t < b && d > 50).map(([t, d]) => `${d.toFixed(0)}@${(t / 1000).toFixed(1)}s`);
  console.log(`\nTHE CHANGE OF THE GROUND: ${F.previews} tiles on the twin (${F.before}), full program ${(F.wait / 1000).toFixed(1)} s after it was asked for, publishing to ready ${F.took} ms, ${F.programs.join(' -> ')} programs`);
  console.log(`frames over 50 ms while it linked: ${slow(-1e9, 0).join(' ') || 'none'}; from the change to 3.5 s after it: ${slow(-1, 1e9).join(' ') || 'none'}`);
  const all = far(F.film[1] ?? F.film[0], F.film.at(-1)); console.log(`picture, twin to full: ${r1(all[0])} code values at most in a block of 25 px, ${r1(all[1])} on average; steps: ${F.film.slice(2).map((x, i) => `${x.t}:${r1(far(F.film[i + 1], x)[0])}`).join(' ')}`);
  console.log(`linked meanwhile (KB, begun, took, waited ms): ${F.linked.map((p) => p.join(' ')).join(' | ')}`);
  for (const x of F.film) delete x.jpg; fs.writeFileSync(path.join(out, 'fade.json'), JSON.stringify(F));
}

module.exports = { watch, sample, graphics, named, askers, blind, filmFade, fadeReport };
