import { Matrix4, Scene, Vector3 } from 'three';
import { FINISH_NEWYEAR_CFG } from '../../finish-line.js';
import { CITY_FIELD_GLSL, CITY_FIELD_UNIFORMS } from '../../wild/city.js';
import { TAG_GLSL } from '../image/chunk.js';
import { picture } from '../image/skylight.js';
import { massAt } from '../image/town.js';
import { flyView } from '../image/view.js';
import { factsOf, placeOf } from '../atlas/index.js';
import { CUSTOMS } from './customs.js';
import { FROM_M, farMesh } from './far.js';
import { Glow } from './glow.js';
import { Midnight } from './midnight.js';
import { loudOf } from './night-of-the-year.js';
import { Town, busy, smoky } from './night.js';
import { LANES, SHAPE } from './shells.js';
import { useFlyStore } from '@/stores/fly-store';
import { linked } from '../pace/when-linked.js';
import { Shows } from './shows.js';
import { soonMidnight } from './night-of-the-year.js';
import { NightSound } from './sound.js';
import { NIGHT, Ring, starMesh } from './stars.js';
import { atMidnight, sinceMidnight, zoneAt } from './when.js';

/** The night of the year over the land round the player: who fires where, by the clock of the place, and all that is drawn of it. */
const EARTH_R = 6378137, TILES = 2 ** 14, SPAN = (2 * Math.PI * EARTH_R) / TILES, DEG = 180 / Math.PI;
const LOUD = FINISH_NEWYEAR_CFG.sound || loudOf(globalThis.location?.search ?? '');
const NEAR_M = 1500, REACH_M = FROM_M[1], FEW = 24, GREAT = 150; // so far with tails; so far at all as single shells; stars of a small one, of the greatest
const PER_KM2 = 120, HOMES = 7; // where people live: places a square kilometre that fire; one home in so many
const GAIN = 12, SMOKE = 0.0024; // how bright a star burns; how thick the smoke gets, 1/m
const BEFORE_S = 1800, AFTER_S = 3600; // of midnight
const thrown = (lat, lon) => factsOf(CUSTOMS, placeOf(lat, lon)).thrown;

const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 0..1 from the metres of building on a metre of ground: a suburb has one, a farm none; between office towers few live. */
export const lived = (mass) => step(0.1, 0.8, mass) * (1 - 0.6 * step(9, 26, mass));
const PEOPLE = /* glsl */ `
uniform vec3 cameraPosition;
${CITY_FIELD_GLSL}
float nyPeople(vec2 p){float m=wcMass(p);return smoothstep(.1,.8,m)*(1.-.6*smoothstep(9.,26.,m));}
`;
const dice = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export class NewYear {
  /** eve: seconds to midnight when it begins, for a rehearsal; null: the real clock. */
  constructor(runtime, eve = null) {
    this.runtime = runtime; this.eve = eve; this.t0 = null; this.zone = null; this.asked = -Infinity; this.since = -Infinity; this.held = null;
    this.big = new Ring(4096); this.small = new Ring(4096); this.dots = new Ring(32768); this.blocks = new Map(); this.origin = null; this.on = false;
    this.shows = FINISH_NEWYEAR_CFG.shows ? new Shows((this.great = new Ring(2048)), this.dots) : null;
    this.rings = [this.big, this.small, this.dots, ...(this.shows ? [this.great] : [])];
    this.stars = [starMesh(this.big, 90, 7, 'newyear-big'), starMesh(this.small, FEW, 6, 'newyear-small'), starMesh(this.dots, 22, 0, 'newyear-dots'), ...(this.shows ? [starMesh(this.great, GREAT, 14, 'newyear-great')] : [])];
    this.far = farMesh(PEOPLE, CITY_FIELD_UNIFORMS);
    this.meshes = [...this.stars, this.far]; for (const m of this.meshes) m.visible = false;
    this.first = Object.assign(new Scene(), { children: this.meshes }); this.open = false; // half an hour before midnight their programs are asked for; until they have linked nothing is drawn, or the first shell would hold the picture for seconds
    this.glow = this.scene = this.sound = null; this.back = new Matrix4(); this.drift = new Vector3(); this.look = { x: 0, z: -1 }; this.pos = { x: 0, y: 0, z: 0, ground: 0 }; this.k = 1; this.thrown = this.around = 1;
    this.stats = { ms: 0, worst: 0, places: 0, big: 0, small: 0, dots: 0, blocks: 0, since: 0 };
    this.send = this.send.bind(this); this.seen = this.seen.bind(this); this.heard = this.heard.bind(this);
  }

  /** Seconds since the year began here, by the clock of the picture: a film of midnight shows midnight. `held`: a review page stops the clock. */
  clock(real) {
    const { geo, replay, traffic } = this.runtime, now = real + (replay?.taken ? 1000 * (traffic?.shiftSec || 0) : 0);
    if (geo && real - this.asked > 2000) { this.asked = real; const ahead = Date.now() - real; if (!(Math.abs(ahead - this.ahead) < 60)) this.ahead = ahead; // a PC that slept has a clock behind the world's
      this.zone = zoneAt(geo.y, geo.x); const { x, y } = geo, n = 0.085, e = n / Math.cos(y / DEG); this.thrown = thrown(y, x); this.around = (thrown(y + n, x) + thrown(y - n, x) + thrown(y, x + e) + thrown(y, x - e)) / 4; } // here, and nine kilometres off
    if (this.zone === null) return -Infinity;
    if (this.held !== null) return this.held;
    return this.eve === null ? sinceMidnight(this.ahead + now, this.zone) : (now - (this.t0 ??= now)) / 1000 - this.eve;
  }

  /** Not too far, not behind one's back; of those farther out not everybody, for there they stand close on the screen. */
  seen(site) {
    const { pos, k, look } = this, dx = (site.x - pos.x) / k, dz = (site.z - pos.z) / k, d = Math.hypot(dx, dz);
    site.d = d;
    return d < REACH_M && site.dice < 1.5 - d / 5000 && (d < 1000 || dx * look.x + dz * look.z > -0.3 * d);
  }
  /** Somebody lets one go. */
  send(numbers, site, at, until) {
    const { pos, k, origin } = this, { d } = site, low = numbers[10] === SHAPE.fountain || numbers[10] === SHAPE.bang;
    if (low && d > 3200) return;
    if (!(this.since - site.known < 25)) { site.y = this.heightAt(site.x, site.z) ?? site.y ?? pos.ground; site.known = this.since; }
    if (d < NEAR_M) this.hear(numbers, site.x, site.y + numbers[22], site.z, at - this.since);
    (d > (low ? 900 : NEAR_M) ? this.dots : numbers[15] > FEW ? this.big : this.small).add(numbers, site.x - origin.x + numbers[20] * k, site.y + numbers[22], site.z - origin.z + numbers[21] * k, at, until);
  }
  /** A shell for the ear: where on the map it breaks, and in how many seconds. */
  hear(numbers, x, y, z, inS) {
    if (!this.sound) return;
    const { pos, k, look } = this, dx = (x - pos.x) / k, dz = (z - pos.z) / k, d = Math.hypot(dx, dz);
    this.sound.shell(numbers, inS, Math.hypot(d, pos.y - y), (dz * look.x - dx * look.z) / Math.max(d, 60));
  }
  heard(n, site, since) { this.hear(n, site.x + n[0] * site.k, n[1], site.z + n[2] * site.k, n[3] - since); }
  heightAt(x, z) { return this.runtime.engine?.getElevationAt((x / EARTH_R) * DEG, Math.atan(Math.sinh(-z / EARTH_R)) * DEG) ?? null; }

  /** The homes of a tile of the map, if they stand. */
  homesOf(key) { const h = this.runtime.homes?.tiles?.get(key); return h?.state === 'live' && h.n > 20 ? h : null; }
  /** Those who fire in it: at the kerb before their homes where these are known, else where the survey says that people live. */
  block(tx, ty) {
    const r = dice(tx * 7919 + ty * 104729), from = this.homesOf(`${tx}/${ty}`), x0 = (tx - TILES / 2) * SPAN, z0 = (ty - TILES / 2) * SPAN, sites = [], { anchor } = this.runtime.origin, { k } = this;
    const add = (x, z) => { const q = r(); sites.push({ x, y: null, z, rank: q < 0.006 ? 2 : q < 0.05 ? 1 : 0, dice: r(), d: 0, known: -Infinity }); };
    if (from) for (let i = 0; i < from.n; i++) { if (r() * HOMES > 1) continue; const o = i * 8, q = from.kept, out = (q[o + 3] + 9 + 5 * r()) * k; add(x0 + q[o] * SPAN + q[o + 5] * out, z0 + q[o + 1] * SPAN + q[o + 6] * out); }
    else for (let i = Math.round(PER_KM2 * (SPAN / k / 1000) ** 2); i > 0; i--) { const x = x0 + r() * SPAN, z = z0 + r() * SPAN; if (r() < lived(massAt(x - anchor.x, z - anchor.z))) add(x, z); }
    const town = new Town(sites.length, this.send, this.seen); for (const s of sites) town.add(s, this.since);
    return { tx, ty, from, town, asked: this.since, much: thrown(Math.atan(Math.sinh(-(z0 + SPAN / 2) / EARTH_R)) * DEG, ((x0 + SPAN / 2) / EARTH_R) * DEG) };
  }
  /** The tiles round the player: in flight one a frame is built, or built anew when its homes have come. */
  people(all) {
    const { pos, k, blocks } = this, reach = REACH_M * k, at = (v) => Math.floor(v / SPAN + TILES / 2), x0 = at(pos.x - reach), x1 = at(pos.x + reach), y0 = at(pos.z - reach), y1 = at(pos.z + reach);
    for (const [key, b] of blocks) if (b.tx < x0 - 1 || b.tx > x1 + 1 || b.ty < y0 - 1 || b.ty > y1 + 1) blocks.delete(key);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const key = `${tx}/${ty}`, b = blocks.get(key), homes = this.homesOf(key);
      if (b && (!homes || b.from === homes) && (b.town.n || Math.abs(this.since - b.asked) < 6)) continue; // nobody there: the survey may not have come yet
      blocks.set(key, this.block(tx, ty));
      if (!all) return;
    }
  }
  forget() { this.lit = false; for (const ring of this.rings) ring.clear(); this.blocks.clear(); this.shows?.forget(); }

  /** Once a frame, before anything is drawn. height: of the picture, px. */
  update(camera, height) {
    const { runtime, stats } = this, f = runtime.flight, t0 = performance.now(), was = this.since;
    // Photo mode holds the world and adds up many moments of it: shells that went on would be smeared to a tenth of their light.
    if (useFlyStore.getState().cameraMode !== 'photo' || !Number.isFinite(this.since)) this.since = this.clock(t0);
    if (this.eve !== null && this.zone !== null) window.__flySunOverride = atMidnight(Date.now(), this.zone) + this.since * 1000; // in a rehearsal sky, city and titles go by its clock
    const on = !!runtime.geo && !!runtime.origin && this.since > -BEFORE_S && this.since < AFTER_S;
    if (on !== this.on) { this.on = on; this.forget(); this.origin = null; for (const m of this.meshes) m.visible = false; if (!on) this.sound?.update(0, 0, 0); }
    if (!on) return;
    if (was < -120 && was > -125 && this.since >= -120 && !runtime.replay?.taken) runtime.prompts?.push({ id: 'newyear', text: 'Two minutes to midnight here', priority: 5, ttlMs: 6000 });
    const k = (this.k = Math.cosh(f.pos.z / EARTH_R)), { anchor } = runtime.origin, m = camera.matrixWorld.elements, flat = Math.hypot(m[8], m[10]) || 1, p = camera.projectionMatrix.elements, wx = runtime.weather?.wx;
    this.look.x = -m[8] / flat; this.look.z = -m[10] / flat;
    // Another place, another clock, or so far flown that small numbers are no longer small: all begins anew.
    const jumped = Math.hypot(f.pos.x - this.pos.x, f.pos.z - this.pos.z) > 3000 * k, fresh = !this.origin || jumped || Math.hypot(f.pos.x - this.origin.x, f.pos.z - this.origin.z) > 4e5 * k || this.since < was - 1;
    Object.assign(this.pos, { x: f.pos.x, y: f.pos.y, z: f.pos.z, ground: f.groundElev ?? 0 });
    if (fresh) { this.forget(); this.drift.set(0, 0, 0); this.origin = { x: Math.round(f.pos.x), z: Math.round(f.pos.z) }; }
    this.people(fresh);
    if (LOUD && !this.sound && runtime.audio?.ctx) this.sound = new NightSound(runtime.audio);
    let places = 0; for (const { town, much } of this.blocks.values()) { town.update(this.since, much); places += town.n; }
    this.shows?.update(this.pos, this.origin, this.since, this.heard);
    const windX = wx?.windX ?? 2, windZ = wx?.windZ ?? 0, u = NIGHT, { uEye, uMap, uBusy, uFloor } = this.far.material.uniforms;
    u.uTime.value = this.since; u.uK.value = k; u.uWind.value.set(windX, 0, windZ); { const dt = Math.min(0.1, Math.max(0, this.since - was)) || 0; this.drift.x += windX * dt; this.drift.z += windZ * dt; } // a wind that turns takes the smoke along from where it hangs
    u.uGain.value = GAIN * picture.exposure ** -0.65; u.uHalf.value.set((height * p[5]) / p[0] / 2, height / 2); u.uLook.value.x = 0.5 * height * p[5];
    for (const s of this.stars) { s.update(this.since); s.visible &&= this.open; s.position.set(this.origin.x, 0, this.origin.z); }
    this.far.visible = this.open;
    uEye.value.set(camera.position.x, camera.position.y - this.pos.ground, camera.position.z, k); uMap.value.x = anchor.x; uMap.value.y = anchor.z; uBusy.value = Math.min(1.4, busy(this.since) * this.around); uFloor.value = this.pos.ground;
    if (this.sound) { const p = runtime.audio.places; if (p?.table) (this.twelve ??= new Midnight()).update(this.since, p.here, p.stats.near, (name, how) => p.say(name, how)); }
    this.sound?.update(Math.min(1, busy(this.since) * this.thrown), Math.min(1, places / 2500), f.pos.y - this.pos.ground);
    stats.ms = performance.now() - t0; stats.worst = Math.max(stats.worst * 0.999, stats.ms);
    Object.assign(stats, { places, big: this.big.length, small: this.small.length, dots: this.dots.length, blocks: this.blocks.size, since: this.since });
  }

  /** Whoever jumps to a midnight with ten seconds left finds its programs linked: they are asked for as soon as there is one anywhere on Earth. */
  soon() { return (this.near ??= this.eve !== null || soonMidnight(Date.now()) || null) === true; }
  /** The two stages in the picture: the scene as it was lit, and then the light of the shells on it. */
  keep({ gl, camera, target }) { this.scene = target; if (!this.open && (this.on || this.soon())) this.open = linked(gl, this.first, camera, target); }
  light(ctx) {
    const { gl, camera } = ctx, { shade } = this;
    if (!this.on && !this.soon()) return;
    if (!this.glow) { this.build(gl, ctx.target); return; }
    const wet = !!this.shows && linked(gl, this.waters, camera, ctx.target); // asked from the first picture on, drawn at midnight
    if (!(this.linked ??= this.glow.linked(gl) || null) || !this.on || !this.scene) return;
    const { anchor } = this.runtime.origin, { x, z } = camera.position;
    const over = this.shows?.over, { uSmoke, uShow } = this.glow.smoke.uniforms;
    uSmoke.value.set(SMOKE, over ? 400 : 170, 10, smoky(this.since) * Math.min(1, this.around));
    if (over) uShow.value.set(over.x - anchor.x + this.drift.x * 0.4 * this.k, over.z - anchor.z + this.drift.z * 0.4 * this.k, 1 / (over.wide * this.k), 0.2 * this.shows.smoke(this.since)); else uShow.value.w = 0;
    const { sky } = this.runtime, cloudy = sky?.field?.placed && sky.cover > 0.02 && this.great?.length; // the shells of gardens stay under them
    this.glow.draw(gl, { x, z, dx: this.look.x, dz: this.look.z, k: this.k, ox: this.origin.x - anchor.x, oz: this.origin.z - anchor.z, ceiling: cloudy ? sky.cloudBaseM + 60 : 0 });
    this.craft(this.glow.land.uniforms);
    shade.uScene.value = this.scene.texture; shade.uFloor.value = this.pos.ground;
    this.back.multiplyMatrices(camera.projectionMatrix, flyView.view).invert();
    this.glow.lay(gl, ctx.target, { color: ctx.color, depth: ctx.depth, back: this.back, drift: this.drift });
    if (wet && this.great.length && this.shows.sea !== null) {
      const { mirror, water } = this, { autoClear } = gl; mirror.update(this.since); mirror.position.set(this.origin.x - anchor.x, 0, this.origin.z - anchor.z); mirror.updateMatrixWorld();
      water.uDepth.value = ctx.depth; water.uBack.value = this.back; water.uEyeAt.value = camera.position; water.uWater.value.set(this.shows.sea, Math.max(1, camera.position.y - this.shows.sea), 0.05 + 0.006 * Math.hypot(NIGHT.uWind.value.x, NIGHT.uWind.value.z));
      gl.autoClear = false; gl.setRenderTarget(ctx.target); gl.render(this.waters, camera); gl.autoClear = autoClear;
    }
    ctx.swap(); this.lit = true;
  }
  /** The clouds are in the picture now: their undersides (glow.js). */
  sky({ gl, target }) { if (this.on && this.lit && this.glow) this.glow.clouds(gl, target); }
  /** What reaches the aircraft of all that burns: from where, how much. The same light as on the land (SPLAT_VERTEX), for one point. */
  craft({ uCraftTo, uCraftLight }) {
    const { pos, origin, k, since } = this, to = uCraftTo.value.set(0, 0, 0), light = uCraftLight.value.set(0, 0, 0), gain = NIGHT.uGain.value * 8;
    for (const { ring } of this.glow.splats) {
      if (ring === this.dots) continue;
      for (let i = ring.first; i < ring.head; i++) {
        const o = (i & (ring.most - 1)) * LANES, n = ring.data, t = since - n[o + 3], burn = n[o + 6]; if (t < 0 || t > 1.4 * burn + 0.4 || n[o + 10] === SHAPE.comet || n[o + 10] === SHAPE.fall) continue;
        const x = (n[o] + origin.x - pos.x) / k, y = n[o + 1] - pos.y, z = (n[o + 2] + origin.z - pos.z) / k, d2 = Math.max(x * x + y * y + z * z, 2500); if (d2 > 25e6) continue;
        const power = (n[o + 15] * (step(0, 0.05, t) * (1 - step(0.62 * burn, 1.1 * burn + 0.3 * n[o + 8], t)) + 1.6 * Math.exp(-t * 16)) * (1 + 13 * step(70, 260, n[o + 4])) * gain) / d2, late = n[o + 19] < 0 ? -n[o + 19] : step(n[o + 19] - 0.1, n[o + 19] + 0.1, t / burn), d = Math.sqrt(d2);
        const c = (j) => (n[o + 12 + j] + (n[o + 16 + j] - n[o + 12 + j]) * late) * power, r = c(0), g = c(1), b = c(2), much = (r + g + b) / d;
        light.x += r; light.y += g; light.z += b; to.x += x * much; to.y += y * much; to.z += z * much;
      }
    }
    if (to.lengthSq() > 0) to.normalize(); else to.y = 1;
  }
  /** The programs link beside the frames; nothing is drawn with one that has not. */
  build(gl, target) {
    this.shade = { uScene: { value: null }, uFloor: { value: 0 }, ...CITY_FIELD_UNIFORMS };
    this.glow = new Glow(this.rings, {
      shade: `${TAG_GLSL}uniform sampler2D uScene;vec3 nyShade(ivec2 p){vec4 c=texelFetch(uScene,p,0);return c.rgb*flyShareOf(c.a);}`,
      air: `${PEOPLE}uniform float uFloor;float nyGround(vec2 p){return uFloor;}float nySmoke(vec2 p){return nyPeople(p);}`,
      uniforms: this.shade,
    });
    this.glow.compile(gl, target);
    if (!this.shows) return;
    this.water = { uDepth: { value: null }, uBack: { value: null }, uEyeAt: { value: null }, uWater: { value: new Vector3() } };
    this.mirror = starMesh(this.great, 22, 0, 'newyear-mirror', this.water); this.waters = new Scene(); this.waters.add(this.mirror);
  }
  dispose() { for (const m of this.meshes) { m.geometry.dispose(); m.material.dispose(); } for (const ring of this.rings) ring.texture.dispose(); this.glow?.dispose(); this.mirror?.geometry.dispose(); this.mirror?.material.dispose(); this.sound?.dispose(); }
}
