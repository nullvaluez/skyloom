/** The sky must not blank for a frame. (1) A program batch that has linked is
 * ready at once when the pass returns to it. (2) A short gap in the sky model
 * keeps the last sky. (3) Retrying late scenery leaves a finished sky alone. Run: node scripts/verify-sky-hold.mjs */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('./_node-resolve.mjs', import.meta.url);
const { createPassPrewarm } = await import('../lib/fly/pass-prewarm.mjs');

const listeners = {};
const gl = { extensions: { has: () => true }, domElement: { addEventListener: (n, f) => { (listeners[n] ??= []).push(f); }, removeEventListener() {} },
  getRenderTarget: () => null, setRenderTarget() {}, compile: () => new Set(), getContext: () => ({ isContextLost: () => false }), properties: { get: () => ({}) } };
const pass = { scene: { traverse() {} }, camera: {}, fullscreenMaterial: null };
const A = [{ uuid: 'a1' }, { uuid: 'a2' }], B = [{ uuid: 'b1' }, { uuid: 'a2' }];
const settle = () => new Promise(r => setTimeout(r, 20));
const w = createPassPrewarm();
w.prepare(gl, pass, A, null); assert.equal(w.state.status, 'compiling'); await settle(); assert.equal(w.state.status, 'ready');
w.prepare(gl, pass, B, null); assert.equal(w.state.status, 'compiling', 'a new batch still waits'); await settle(); assert.equal(w.state.status, 'ready');
w.prepare(gl, pass, A, null); assert.equal(w.state.status, 'ready', 'a linked batch is ready at once');
w.prepare(gl, pass, B, null); assert.equal(w.state.status, 'ready');
console.log('PASS a linked batch never waits twice');
w.retry(); w.prepare(gl, pass, B, null); assert.equal(w.state.status, 'ready', 'nothing to retry');
const stuck = createPassPrewarm(); stuck.prepare(gl, pass, A, null); stuck.retry(); assert.equal(stuck.state.status, 'invalidated'); stuck.prepare(gl, pass, A, null); await settle(); assert.equal(stuck.state.status, 'ready');
console.log('PASS retrying late scenery leaves a finished sky alone, and restarts a stuck one');
listeners.webglcontextlost.forEach(f => f()); w.prepare(gl, pass, A, null); assert.equal(w.state.status, 'compiling');
console.log('PASS a lost context forgets every batch');
const src = readFileSync(new URL('../lib/fly/immersive-cloud-pass.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const body = src.slice(src.indexOf('  heldSky(now){') + '  heldSky(now){'.length, src.indexOf('  /** LIVING WORLD per-frame uniforms'));
const held = new Function('cinemaOn', 'now', body.slice(0, body.lastIndexOf('}')));
let cinema = true; const self = {}; const step = now => held.call(self, () => cinema, now), good = { marchOn: true };
assert.equal(step(good), good); assert.equal(step({ marchOn: false }), good); assert.equal(step(null), good, 'one missed frame keeps the sky');
for (let i = 0; i < 40; i++) step(null);
assert.equal(step(null), null, 'a lasting change is not held');
step(good); cinema = false; assert.equal(step(null), null, 'Classic switches at once');
assert.ok(src.includes('this.heldSky(this.r25Frame(rt))'));
console.log('PASS a missed sky update holds the last sky, a real switch does not');
