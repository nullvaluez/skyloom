/** What the ground will draw is linked while the pilot still sits (lib/fly/finish/foot/world/world.js ahead): one program after the other, nothing drawn, and nothing left to link at the first J. A renderer that only counts stands for the card. */
import fs from 'node:fs';
import { Group, PerspectiveCamera, Scene, Vector3 } from 'three';
import { check, imp } from './_physics-world.mjs';

let late = 0; globalThis.fetch = async (url) => { if (late) await new Promise((ok) => { setTimeout(ok, late); }); const b = fs.readFileSync(new URL(`../../public${url}`, import.meta.url)); return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), json: async () => JSON.parse(b) }; };
const { createWorld } = await imp('finish/foot/world/world.js'), SEC = 7; // pictures a program takes to link here
function card() {
  const known = new Map(), at = { now: 0, draws: 0, most: 0, order: [], began: [] }, links = () => [...known.values()].filter((p) => !p.currentProgram.isReady()).length;
  const gl = { domElement: { addEventListener() {}, removeEventListener() {}, height: 1440 }, state: { buffers: { depth: { getReversed: () => true } } }, capabilities: {}, extensions: { has: () => false }, getRenderTarget: () => null, setRenderTarget() {}, render() { at.draws++; }, properties: { get: (m) => known.get(m) ?? {} },
    compile(list) { list.traverse((o) => { const m = o.material, t0 = at.now; if (known.has(m)) return; known.set(m, { currentProgram: { isReady: () => at.now - t0 >= SEC } }); at.order.push(m.name || o.name); at.began.push(at.now); }); at.most = Math.max(at.most, links()); } };
  return { gl, at, links };
}
const place = () => { const foot = { on: false, mode: 'seat', down: 0, pos: new Vector3(), vel: new Vector3(), eye: new Vector3(), look: { yaw: 0, pitch: 0 }, yaw: 0, k: 1.3, events: [] }; return { foot, runtime: { foot, cinemaEnvironment: { night: 0 }, landTraffic: { uniforms: {}, group: new Group() }, origin: { anchor: { x: 0, z: 0 } } }, scene: new Scene(), camera: new PerspectiveCamera() }; };
const soon = () => new Promise((ok) => { setTimeout(ok, 3); });

{ // ---- somebody flies for a while, then presses J
  const { gl, at, links } = card(), p = place(), world = createWorld({ gl, ...p }); let all = false, n = 0, told = 0;
  for (; n < 400 && !all; n++) { at.now = n; all = process.env.STORM ? (world.light.ready(), world.light.ahead.forEach((f) => f()), world.folk.ahead.forEach((f) => f(p.camera)), world.birds.ahead.forEach((f) => f(p.camera)), world.ahead(p.camera)) : world.ahead(p.camera); world.update(p.camera, 1 / 60, n / 60); if (n < 40) await soon(); if (all) told = links(); } // STORM=1: all at once, as at J before (red)
  const names = ['FlyNearFacing', 'FlyNearSearch', 'FlyNearApply', 'FlyFootGrain', 'FlyEyeBelow', 'foot-cars', 'foot-people', 'foot-birds', 'foot-litter'];
  check('everything the ground draws has linked before he leaves his seat', all && told === 0 && names.every((q) => at.order.includes(q)) && at.order.length === 10, `${at.order.length} programs in ${n} pictures: ${at.order.join(' ')}`);
  check('one after the other, never two at a time', at.most === 1 && at.began.every((t, i) => !i || t - at.began[i - 1] >= SEC), `${at.most} at once at most`);
  check('and nothing is drawn, nobody is seen', at.draws === 0 && p.scene.children.every((o) => !o.visible) && p.runtime.landTraffic.group.children.every((o) => !o.visible), `${at.draws} draws`);
  const before = at.order.length; Object.assign(p.foot, { on: true, mode: 'sill', agl: 900 }); for (let i = 0; i < 60; i++) { at.now++; world.update(p.camera, 1 / 60, (n + i) / 60); }
  check('at the first J nothing is left to link; the grain of the walls is baked, once', at.order.length === before && at.draws === 1, `${at.order.length - before} programs, ${at.draws} draw`); world.dispose();
}
{ // ---- he jumps at once: what has not linked links then, as before
  const { gl, at } = card(), p = place(), world = createWorld({ gl, ...p }); world.ahead(p.camera); Object.assign(p.foot, { on: true, mode: 'fall', agl: 900 }); for (let i = 1; i < 60; i++) { at.now = i; world.update(p.camera, 1 / 60, i / 60); await soon(); }
  check('who jumps at once still gets them', ['FlyNearSearch', 'FlyEyeBelow', 'foot-cars'].every((q) => at.order.includes(q)), at.order.join(' ')); world.dispose();
}
{ // ---- a slow line: the cars are still on their way, the others need not wait for them
  late = 120; const { gl, at } = card(), p = place(), world = createWorld({ gl, ...p }); let said = null; for (let i = 0; i < 30; i++) { at.now = i * SEC; said = world.ahead(p.camera); }
  const first = at.order.length; check('a file that is still on its way holds up nobody, and it is not all there yet', said === false && first === 7 && !at.order.includes('foot-cars'), `${first} programs`); await new Promise((ok) => { setTimeout(ok, 260); }); for (let i = 30; i < 60 && !said; i++) { at.now = i * SEC; said = world.ahead(p.camera); await soon(); }
  check('and when it has come it links too', said === true && at.order.includes('foot-cars') && at.order.includes('foot-people'), `${at.order.length} programs`); world.dispose();
}
