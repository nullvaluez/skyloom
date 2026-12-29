import { Group, Matrix4, Vector3 } from 'three';
import { useFlyStore } from '@/stores/fly-store';
import { CINEMA_UNIFORMS } from '../../cinema-frame.js';
import { getBend } from '../../toy-world/world-bend.js';
import { makeNoise } from '../effects/noise.js';
import { cloudVeil } from '../image/api.js';
import { frameData } from '../image/frame-block.js';
import { picture } from '../image/skylight.js';
import { flyView } from '../image/view.js';
import { AIR_GLSL } from '../landmarks/air.js';
import { linked } from '../pace/when-linked.js';
import { EVENTS, ascent, power } from './ascent.js';
import { Chase } from './chase.js';
import { LOUD, TOUCH, wayHome } from './return.js';
import { RocketSound } from './sound.js';
import { Eyes } from './eyes.js';
import { CountLabel } from './label.js';
import { FINISH_ROCKET_CFG, TWILIGHT_ON } from '../../finish-line.js';
import { makeBillows } from './billow.js';
import { Glow } from './glow.js';
import { buildBodies, light as lamps, pose } from './body.js';
import { COUNT_S, ROUND_S, kmTo } from './sites.js';
import { ColumnView } from './view.js';

/** One pad, its clock, and all that is drawn of a launch. Everything is a function of the seconds since lift-off, so a flight that is wound back or filmed shows the launch of that moment. */
const EARTH_R = 6378137, UP = new Vector3(0, 1, 0), AIR = `#define AIR 1
#include <common>
#include <fly_image>
uniform sampler2D uFlyCloud,uFlyCloudAt;uniform float uFlyVeil;
${AIR_GLSL}`;

export class Launch {
  constructor(runtime, site, gl, begin = null) {
    Object.assign(this, { runtime, site, gl, begin }); this.zero = null; this.t = -Infinity; this.path = ascent; this.open = false; this.held = null;
    const e = runtime.engine, p = e.geoToWorld(site.pad[1], site.pad[0]), h = e.geoToWorld(site.home[1], site.home[0]);
    this.at = { x: p.x, z: p.z }; this.k = Math.cosh(p.z / EARTH_R); this.home = { x: (h.x - p.x) / this.k, z: (h.z - p.z) / this.k }; this.floor = null; this.asked = -Infinity;
    this.view = new ColumnView({ noise: makeNoise(gl), billows: makeBillows(gl), air: AIR, uniforms: { ...CINEMA_UNIFORMS, ...cloudVeil.uniforms } }); this.glow = new Glow(this.view, gl.state.buffers.depth.getReversed());
    this.body = new Group(); const b = (this.all = buildBodies()); this.body.add(b.vehicle, b.pad, b.home); this.way = wayHome(this.home); this.view.homeAt = this.home; this.back2 = {}; this.chase = new Chase((text) => runtime.prompts?.push({ id: 'rocket', text, priority: 6, ttlMs: 6500 })); this.sound = null; this.was = -Infinity; this.eyes = new Eyes(this); this.count = new CountLabel(); this.top = new Vector3();
    this.side = (x, z) => { const dx = x - this.eye.x, dz = z - this.eye.z; return (dz * this.look.x - dx * this.look.z) / Math.max(1, Math.hypot(dx, dz)); }; this.look = { x: 0, z: -1 }; this.eye = new Vector3(); this.q = {}; this.dir = new Vector3(); this.back = new Matrix4(); this.stats = { ms: 0, worst: 0 };
    this.dusk = null; this.gone = false; if (TWILIGHT_ON) import('../encounters/twilight.js').then(({ Dusk }) => { if (!this.gone) this.dusk = new Dusk({ view: this.view, way: this.way, noise: makeNoise(gl), air: AIR, uniforms: { ...CINEMA_UNIFORMS, ...cloudVeil.uniforms } }); }).catch(() => {}); // does it not come, the launch goes on without it
  }
  /** Seconds since lift-off by the clock of the picture: a film of a launch shows the launch. */
  clock(real) {
    const { geo, replay, traffic } = this.runtime, now = real + (replay?.taken ? 1000 * (traffic?.shiftSec || 0) : 0);
    if (this.held !== null) return this.held;
    if (this.zero === null) { if (!geo || kmTo(this.site.pad, geo.y, geo.x) > this.site.near) return -Infinity; this.zero = now - 1000 * (this.begin ?? -COUNT_S); this.greet = true; }
    const t = (now - this.zero) / 1000; if (t > ROUND_S - COUNT_S) { this.zero += 1000 * ROUND_S; return t - ROUND_S; }
    return t;
  }
  /** What the Earth's curve takes from a height at (x, z), metres from the pad. */
  drop(x, z) { const { k, base } = this, b = this.bend, dx = x * k + base.x - b.cx, dz = z * k + base.z - b.cz; return (dx * dx + dz * dz) * b.k; }
  update(camera) {
    const t0 = performance.now(), { runtime, site, view, k } = this, { anchor } = runtime.origin, wx = runtime.weather?.wx;
    if (useFlyStore.getState().cameraMode !== 'photo' || !Number.isFinite(this.t)) this.t = this.clock(t0); // photo mode holds the world still
    if (t0 - this.asked > 1500) { this.asked = t0; const y = runtime.engine.getElevationAt(site.pad[1], site.pad[0]); if (y !== null && y !== undefined && !(Math.abs(y - (this.floor ?? -99)) < 0.4)) this.floor = y; const { home } = this, [lat, lon] = site.home, h = runtime.engine.getElevationAt(lon, lat); if (h !== null && h !== undefined && (this.t < 140 || !Number.isFinite(home.y)) && this.floor !== null) home.y = h - this.floor; }
    const floor = this.floor ?? site.deck, base = (this.base ??= new Vector3()); this.bend = getBend(); base.set(this.at.x - anchor.x, floor, this.at.z - anchor.z); base.y -= this.drop(0, 0);
    this.eyes.apply(camera, base, k); this.eye.set((camera.position.x - base.x) / k, camera.position.y - base.y, (camera.position.z - base.z) / k); view.place(base, k, this);
    const { light, air } = runtime.sky, day = light.sun[0] + light.sun[1] + light.sun[2] >= light.moon[0] + light.moon[1] + light.moon[2], { amb } = frameData, sunny = air?.sunEye ?? 1;
    this.up ??= [0, 0, 0]; this.down ??= [0, 0, 0]; this.sun ??= [0, 0, 0]; for (let i = 0; i < 3; i++) { this.up[i] = (1.15 * amb[i]) / Math.PI; this.down[i] = amb[4 + i] / Math.PI; this.sun[i] = light.sun[i] * sunny; }
    view.light({ sun: light.sunDir, deg: (Math.asin(Math.max(-1, Math.min(1, light.sunDir[1]))) * 180) / Math.PI, up: this.up, down: this.down, ground: this.sun, day, fire: picture.exposure ** -0.65 });
    const px = 2 / camera.projectionMatrix.elements[5] / this.gl.domElement.height, t = Math.max(-1e4, this.t), home = t > EVENTS.apart && t < TOUCH + 190 ? this.way.at(t, this.back2) : null; if (t < 0 || !this.wind) this.wind = { x: Math.round(((wx?.windX ?? 3) || 0.1) * 10) / 10, z: Math.round((wx?.windZ ?? -1) * 10) / 10 }; view.update({ t, wx: this.wind.x, wz: this.wind.z, eye: this.eye, px, end: EVENTS.apart, back: home }); this.dusk?.step({ t, wind: this.wind, px });
    // The vehicle and what it sheds: metres from the pad, on the bent Earth, in absolute scene coordinates.
    const a = ascent(Math.max(0, t), this.q), { parts, pad, home: place } = this.all, { dir } = this;
    if (parts.first && parts.upper && parts.solidR) {
      dir.set(a.vx, a.vy, a.vz); if (dir.length() < 40) dir.lerp(UP, 1 - dir.length() / 40); this.set(parts.upper, a.x, a.y, a.z, dir); parts.upper.visible = t < 330;
      if (home) this.set(parts.first, home.x, home.y, home.z, dir.set(home.nx, home.ny, home.nz)); else this.set(parts.first, a.x, a.y, a.z, dir); parts.first.visible = t < 425;
      pose(this.all, home ? Math.min(1, Math.max(0, (t - 150) / 5)) : 0, home?.legs ?? 0, t > 165);
      for (const s of [-1, 1]) { const m = s < 0 ? parts.solidL : parts.solidR, d = t - EVENTS.solids; m.visible = d < 26; if (d <= 0) { this.set(m, a.x, a.y, a.z, dir.set(a.vx, a.vy, a.vz).lengthSq() > 1600 ? dir : UP); continue; } // empty, they fall behind and tumble
        const q = ascent(EVENTS.solids, (this.q2 ??= {})), side = view.side; dir.set(q.vx, q.vy, q.vz).normalize(); dir.applyAxisAngle(this.axis ??= new Vector3(), 0); this.set(m, q.x + q.vx * d * 0.97 + side.x * s * 9 * d, q.y + q.vy * d - 4.9 * d * d, q.z + q.vz * d * 0.97 + side.z * s * 9 * d, dir.addScaledVector(side, s * 0.55 * d).normalize()); }
    }
    if (runtime.flight) { const f = runtime.flight.pos, fx = (f.x - this.at.x) / k, fy = f.y - floor, fz = (f.z - this.at.z) / k; if (!runtime.replay?.taken) this.chase.update(t, Math.hypot(a.x - fx, a.y - fy, a.z - fz), fy, Math.hypot(this.home.x - fx, fy, this.home.z - fz)); }
    const m = camera.matrixWorld.elements, flat = Math.hypot(m[8], m[10]) || 1; this.look.x = -m[8] / flat; this.look.z = -m[10] / flat;
    if (FINISH_ROCKET_CFG.sound && runtime.audio?.ctx) { this.sound ??= new RocketSound(runtime.audio); const h = t > 200 ? (x, out) => this.way.at(x, out) : ascent, p = t > 200 ? (x) => 0.16 * (this.way.at(x, this.back3 ??= {}).burn || 0) : power; this.sound.update(t, this.eye, this.side, h, p);
      if (t > LOUD && t < TOUCH + 30) { const w = this.way.at(LOUD, (this.back3 ??= {})), d = Math.hypot(w.x - this.eye.x, w.y - this.eye.y, w.z - this.eye.z), when = LOUD + d / 340; if (this.was < when && t >= when && t - when < 1) this.sound.boom(d, this.side(w.x, w.z)); } }
    if (this.greet && t < -8) { this.greet = false; const x = -this.eye.x, z = -this.eye.z, d = Math.hypot(x, z), ahead = (x * this.look.x + z * this.look.z) / d, right = (z * this.look.x - x * this.look.z) / d; runtime.prompts?.push({ id: 'rocket', text: `A rocket leaves in ${Math.round(-t)} seconds, ${ahead > 0.94 ? 'straight ahead' : ahead < -0.6 ? 'behind you' : right > 0 ? 'to your right' : 'to your left'}`, priority: 6, ttlMs: 7000 }); }
    this.was = t;
    this.stand(pad, 0, 0, 0); this.stand(place, this.home.x, this.home.y || 0, this.home.z); const dark = Math.min(1, Math.max(0, (13 - view.deg) / 15)); this.night = dark; lamps(this.all, dark, view.fireGain, t0 / 1000);
    this.stats.ms += (performance.now() - t0 - this.stats.ms) * 0.05;
  }
  /** Metres from the pad to where it is drawn: on the bent Earth, on the stretched map. */
  stand(o, x, y, z) { const { k } = this; o.position.set(this.at.x + x * k, (this.floor ?? this.site.deck) + y - this.drop(x, z), this.at.z + z * k); o.scale.set(k, 1, k); }
  set(o, x, y, z, nose) { this.stand(o, x, y, z); o.quaternion.setFromUnitVectors(UP, this.nose ? this.nose.copy(nose).normalize() : (this.nose = nose.clone().normalize())); }
  /** The fire's light and the column's shadow on what stands in the picture. */
  light(ctx) {
    if (!this.base || (this.t < -4 && !(this.night > 0 && this.eye.lengthSq() < 4e8))) return; if (!this.glow.open && !(this.glow.open = this.glow.linked(this.gl, ctx.target))) return;
    this.back.multiplyMatrices(ctx.camera.projectionMatrix, flyView.view).invert(); this.glow.lay(ctx, this.back, this.night, this.bend);
  }
  draw(ctx) {
    if (!this.open) { this.open = this.view.linked((s, target) => linked(this.gl, s, ctx.camera, target), ctx.target); return; }
    if (this.t < -80 || this.t > 400) return;
    if (this.t < 0 && this.t > -COUNT_S - 1 && this.base && this.eye.length() < 16000) { const { count, gl } = this, { width, height } = ctx.target; count.write(`T\u2212${Math.ceil(-this.t)}`); count.place(this.top.set(this.base.x, this.base.y + 152, this.base.z), ctx.camera, width, height, 0.95 / picture.exposure); if (count.shown && linked(gl, count.scene, count.flat, ctx.target)) { const { autoClear } = gl; gl.autoClear = false; gl.setRenderTarget(ctx.target); gl.render(count.scene, count.flat); gl.autoClear = autoClear; } }
    this.dusk?.draw(this.gl, ctx.camera, ctx.target); // first, the smoke is laid over it: the column stands nearer
    this.view.render(this.gl, ctx.camera, ctx.target, { width: ctx.target.width, height: ctx.target.height, depth: ctx.depth });
  }
  dispose() { this.gone = true; this.dusk?.dispose(); this.view.dispose(); this.glow.dispose(); this.all.dispose(); this.sound?.dispose(); this.eyes.dispose(); this.count.dispose(); }
}
