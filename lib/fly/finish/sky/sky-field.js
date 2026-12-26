import * as ATMOSPHERE from '../../atmosphere/model.js';
import { PHYS_SKY_ACTIVE, physSkyCpu } from '../../atmosphere/runtime.js';
import { moonState } from '../../sun-model.js';
import { eveningShare, moodAt } from '../../wild/mood.js';
import { LIFE, TILE_M } from './cloud-map.js';
import { ANVIL, arrange, coverOffset } from './field.js';
import { hourAt, twilightAt } from './hours.js';
import { Below } from './below.js';
import { LandMap } from './land-map.js';
import { mercatorWorldXZ } from '../../traffic-engine.js';
import { Storms } from './storm.js';
import { skyChoice, skyOf, stormsOf } from './weather.js';
import { playerSettings } from '../screens/player-settings.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;
const ROSE = [0.95, 1.3, 3.12], GOLD = [0.24, 0.24, 0.24]; // the horizon's light on cloud after and before sunset: never brown
const AFTERGLOW = 0.54; // the light of the horizon after sunset on a cloud that faces it: rose on western walls and tops, no more
const EVENING_SHADE = [0.60, 0.74, 0.82]; // and its other side is blue, a stop under it
const NIGHT_LAND = [0.0016, 0.0026, 0.0052];
const ICE_M = 9800, CELLS_M = 4400; // where the high layers stand, above the sea
const SWAP = -8.5; // degrees of sun at which the moon takes over: both are dark then

/** The clouds of this moment: where the air stands over the map, what the weather asks for, and the light on them. */
export class SkyField {
  constructor() {
    this.map = null; // from cloud-map.worker.js
    this.texels = null;
    this.pass = null; // the SkyPass that draws them
    this.close = 0; // the eye is near cloud (air.js)
    this.murk = 0; // how far the eye is inside a cloud (sky-pass.js)
    this.inner = [0.3, 0.3, 0.3]; // radiance of the cloud round an eye inside it (air.js)
    this.run = new Float32Array(8).fill(1); // the last quarter second of sunlight at the aircraft, newest first: light and shade run over its hull (air.js)
    this.dark = 0; // 1 once a thick cloud is black inside
    this.front = 0; // 1 under a low sun
    this.sheet = 0; // how far the middle layer has closed over the sun
    this.gloom = 0; // how closed the sky is: nothing of its blue comes through
    this.flash = 0; // the aircraft's strobes by night, 0 or 1 (sky-pass.js)
    this.falling = 0; // rain or snow at the eye, 0..1 (air.js)
    this.epoch = 0; // up by one when the arrangement changes at once
    this.search = null; // looking for the next arrangement, with the air where it began
    this.due = false; // an arrival whose sky is not sought yet
    this.made = null; // the arrival the arrangement was made for
    this.air = [0, 0]; // air position (m) of the scene point `at`
    this.at = [NaN, NaN];
    this.k = 1;
    this.base = 1250; // m above the sea
    this.open = -Infinity; // m above the sea: no base under this (state.js openTo)
    this.start = 0; // the aircraft over the base when the clouds were arranged
    this.arrived = { x: 0, y: -1e5, z: 0 }; // where the eye came in: the bases stay out of its way there (giveWay)
    this.cover = 0.22; // cumulus, 0..1
    this.deck = 0; // closed cells, 0..1
    this.mid = 0.1; // altocumulus
    this.high = 0.4; // cirrus
    this.storm = 0;
    this.land = new LandMap(); // the mountains the clouds meet
    this.below = new Below(); // land, sea or snow under them
    this.alps = 0; // how much they matter: 1 among mountains
    this.storms = new Storms();
    this.real = { report: undefined, list: [] }; // those that reports round about tell of, as air positions
    this.rain = 0;
    this.snow = 0;
    this.wants = {}; // where all of these are going (weather.js)
    this.hurry = 0;
    this.rise = 0;
    this.layer = { tall: 2300, cumulus: 0, cells: 0, cellsTall: 0, leanX: 0.1, leanZ: 0, top: 2600 };
    this.key = [0, 1, 0];
    this.sunBase = [1, 1, 1];
    this.sunTop = [1, 1, 1];
    this.sunMid = [1, 1, 1]; // on the high layers
    this.sunHigh = [1, 1, 1];
    this.drift = [0, 0]; // how far the wind up there has carried them past the air below (m)
    this.shown = 0; // 1 once their texture is there
    this.dome = [0.1, 0.2, 0.4]; // mean radiance of the sky above the clouds
    this.groundLight = [0.1, 0.1, 0.1]; // radiance of the land below
    this.glow = [0, 0, 0]; // the bright horizon under a low sun
    this.moonTint = [1, 1, 1]; // moonlight after its way through the air, 1 = overhead
    this.landM = 0; // the ground under the eye, above the sea
    this.moon = 0; // how bright the night is by it: 1 = full and high, 0 = new or down
    this.low = 0;
    this.day = 1;
    this.cast = 1;
    this.lag = 0; // seconds since weather and light were asked
    this.seen = { mu: NaN, base: NaN, el: NaN };
  }

  /** Absolute scene position to air position. Never position / k: k changes with latitude and the sky would slide. */
  airOf(x, z) {
    return [this.air[0] + (x - this.at[0]) / this.k, this.air[1] + (z - this.at[1]) / this.k];
  }

  update(c, dt) {
    const { pos, k, wx } = c, windX = (wx?.windX ?? 5) * 1.6, windZ = (wx?.windZ ?? 0) * 1.6;
    const jump = !(Math.hypot(pos.x - this.at[0], pos.z - this.at[1]) < 15000 * k) || c.warp !== this.warp;
    if (!jump) {
      this.air[0] += (pos.x - this.at[0]) / k - windX * dt;
      this.air[1] += (pos.z - this.at[1]) / k - windZ * dt;
    } else this.arrived = { x: pos.x, y: pos.y, z: pos.z };
    this.at = [pos.x, pos.z];
    this.k = k;
    this.warp = c.warp;
    this.layer.rise = this.rise = (this.rise + LIFE.rise * dt) % TILE_M;
    this.drift[0] += 21 * dt;
    this.drift[1] += 6 * dt;
    // Weather and hour change by less than one part in a thousand in a tenth of a second: no need to ask more often.
    // The report of a new place comes a second after the arrival: behind the curtain the sky obeys at once.
    const lands = jump || !this.placed;
    this.lag += dt;
    if (lands || c.covered || this.lag >= 0.1 || dt === 0) {
      this.weather(c, lands || c.covered ? Infinity : this.lag);
      this.light(c);
      this.lag = 0;
    }
    if (!this.map) return;
    // An arrival's sky is sought once, when the land there is known and the clouds have their height; again only if that was wrong by much
    // (the weather came late) and nobody has seen it.
    const known = !jump && (c.settled || !c.covered), due = this.due;
    this.due = jump || (due && !known);
    const wrong = this.made !== c.warp || Math.abs(pos.y - this.base - this.start) > (due ? 120 : 250);
    if (!this.placed || (known && wrong && !this.search && (due || c.covered))) {
      this.made = c.warp;
      this.start = pos.y - this.base;
      this.search = { places: arrange(this.map, { ...this.layer, storms: null }, this.start, c.heading, Math.round(c.lat * 50) * 7919 + Math.round(pos.x / 2500)), from: [...this.air] };
    }
    const found = !!this.search && this.look(this.placed && (jump || c.covered) ? 2 : Infinity);
    this.storms.update({ eye: this.air, heading: c.heading, amount: this.storm, jump: found, dt, real: this.thunder(c), asked: !!this.real.report, covered: c.covered }, c.strike); // they are placed round the new spot
  }

  /** The storms the reports round about tell of (weather.js, stormsOf), nearest first: asked once for each report. Another sky by the player's choice has none of them. */
  thunder({ wx, curated }) {
    const report = skyChoice(this.choice) || curated ? null : wx?.report ?? null;
    if (report !== this.real.report || this.real.epoch !== this.epoch) {
      const list = stormsOf(report).map(({ lat, lon, force }) => { const p = mercatorWorldXZ(lon, lat), [x, z] = this.airOf(p.x, p.z); return { x, z, force, far: Math.hypot(x - this.air[0], z - this.air[1]) }; });
      this.real = { report, epoch: this.epoch, list: list.filter((s) => s.far < 130000).sort((a, b) => a.far - b.far) };
    }
    return this.real.list;
  }

  /** The sky of this arrival stands. */
  get settled() { return this.placed && !this.search && !this.due; }

  /** Go on with the search for so many milliseconds, four places at least: at a slow curtain's ten frames a second it must end too. True when the new arrangement stands. */
  look(ms) {
    const { places, from } = this.search, end = performance.now() + ms;
    let next = places.next();
    for (let n = 1; !next.done && (n < 4 || performance.now() < end); n++) next = places.next();
    if (!next.done) return false;
    this.air = [next.value[0] + this.air[0] - from[0], next.value[1] + this.air[1] - from[1]]; // the aircraft flew on meanwhile
    this.search = null;
    this.placed = true;
    this.epoch++;
    return true;
  }

  /**
   * How far the bases step aside for an eye that has just arrived (m). On their level it sees every one of them edge on: one ruled line across the
   * whole sky, and all summits cut off at it. So they go well over it, the more so among mountains, whose tops then stand in them, and sink back
   * once it has left the place. A deck stays under it only where summits rise out of it: anywhere else it would hide the place.
   */
  giveWay(base, alpine, { pos, k, peak }) {
    const { x, y, z } = this.arrived, { deck, deckTall } = this.wants, top = base + (deck > 0.3 ? deckTall : 0);
    if (y < base - 420 || y > top + (deck <= 0.3 ? 600 : peak > top + 400 ? 250 : 1500)) return 0;
    return (y + mix(420, 600, alpine) - base) * (1 - smooth(20000, 60000, Math.hypot(pos.x - x, pos.z - z) / k));
  }

  weather(c, dt) {
    const { e, wx, city, ground, settled, high, curated } = c;
    const choice = playerSettings().sky, layer = this.layer, w = this.wants;
    // The player asked for another sky: it comes within seconds. Real weather takes its time.
    if (choice !== this.choice) this.hurry = this.choice === undefined ? 0 : 12;
    this.choice = choice;
    this.hurry = Math.max(0, this.hurry - dt);
    const pace = this.hurry > 0 ? 8 : 1, ease = (from, to, sec) => from + (to - from) * (1 - Math.exp((-dt * pace) / sec));
    Object.assign(w, skyOf(skyChoice(choice) ?? wx?.report ?? null, { city, day: this.day }));
    if (curated && choice === 'live') Object.assign(w, { cumulus: e.cloudCoverage * 0.6, deck: 0, base: e.cloudBase - ground, tall: e.cloudThickness * 1.4, storm: 0 });
    this.cover = ease(this.cover, w.cumulus, 25);
    this.deck = ease(this.deck, w.deck, 25);
    this.mid = ease(this.mid, w.mid, 30);
    this.high = ease(this.high, w.high, 30);
    this.storm = ease(this.storm, w.storm, 30);
    this.rain = ease(this.rain, w.rain, 12);
    this.snow = ease(this.snow, w.snow, 12);
    // Among mountains heaps stand over the ridges, not in the valley like cream in a cup. A real deck may lie on them.
    const alpine = high > ground ? smooth(250, 700, high - ground) : 0, over = alpine ? Math.max(0, high + 380 - ground - w.base) * alpine * (1 - smooth(0.2, 0.6, w.deck)) : 0;
    this.landM = ground; const base = Math.max(ground + w.base + over, this.open);
    this.alps = ease(this.alps, alpine, 45);
    this.base = ease(this.base, base + this.giveWay(base, alpine, c), this.open > this.base ? 6 : settled === false ? 1.5 : 45);
    layer.tall = ease(layer.tall, w.tall, 45);
    layer.cellsTall = this.deck > 0.02 ? w.deckTall : 0;
    // Wind grows and clouds lean with height; they trail behind their base.
    layer.leanX = clamp((wx?.windX ?? 5) * 0.022, -0.2, 0.2);
    layer.leanZ = clamp((wx?.windZ ?? 0) * 0.022, -0.2, 0.2);
    layer.top = Math.max(layer.tall * 1.12 + 140, ...this.storms.cells.map((q) => q.top * 1.05 + 260));
    layer.storms = this.storms.placed ? this.storms.cells : null;
    if (!this.map) return;
    layer.cumulus = coverOffset(this.map.offsets.cumulus, this.cover);
    layer.cells = coverOffset(this.map.offsets.cells, this.deck) + 260 * smooth(0.86, 1, this.deck); // closed, it is nowhere a mere skin
  }

  light({ e, sun }) {
    const atmosphere = physSkyCpu(), mu = clamp(e.sunDir[1], -1, 1), el = (Math.asin(mu) * 180) / Math.PI, seen = this.seen;
    // Only what is above these clouds dims the light on them: ice a little, a closed sheet most of it.
    this.sheet = smooth(0.62, 1, this.mid) * smooth(0.3, 0.9, this.mid);
    const weather = (1 - 0.3 * this.high ** 2) * (1 - 0.7 * this.sheet);
    this.gloom = Math.max(smooth(0.8, 1, this.deck), 0.7 * this.sheet);
    this.low = (1 - smooth(6, 20, el)) * smooth(SWAP, -4, el);
    this.day = smooth(4, 16, el);
    this.dark = 1 - smooth(-6, 5, el);
    this.front = 1 - smooth(10, 34, el);
    // The key light: the sun; once it has set, its glow a hand above the horizon; then, when that is gone, the moon.
    const moon = el < SWAP, rising = moon ? 1 - smooth(-11.5, SWAP, el) : 0;
    // Silver high up, gold a hand above the horizon, copper as it rises.
    const moonEl = Math.max(0, (Math.asin(clamp(e.moonDir[1], -1, 1)) * 180) / Math.PI), air = 1 / (Math.sin((moonEl * Math.PI) / 180) + 0.15 * (moonEl + 3.885) ** -1.253);
    this.moonTint = [0.05, 0.095, 0.2].map((t, i) => [1, 0.97, 0.92][i] * Math.exp(-t * (Math.min(air, 26) - 1)));
    this.moon = moonState().illum ** 1.2 * (0.6 + 0.4 * smooth(3, 40, moonEl)) * smooth(-0.015, 0.05, e.moonDir[1]);
    if (moon) for (let i = 0; i < 3; i++) this.key[i] = e.moonDir[i];
    else {
      const up = Math.sin(((el + (4.5 - el) * (1 - smooth(-4, -1.2, el))) * Math.PI) / 180), flat = Math.sqrt((1 - up * up) / Math.max(1e-6, 1 - mu * mu));
      this.key[0] = e.sunDir[0] * flat;
      this.key[1] = up;
      this.key[2] = e.sunDir[2] * flat;
    }
    this.cast = moon ? 0.45 * rising : smooth(-0.5, 3, el); // how much of the ground's light a cloud can take away
    const sunAt = (h) => {
      const km = Math.max(0.001, h / 1000), v = ATMOSPHERE.sunVisibility(atmosphere.p, km, mu);
      return ATMOSPHERE.lookupTransmittance(atmosphere.p, atmosphere.trans, km, mu).map((t) => t * v * PHYS_SKY_ACTIVE.keyIntensity);
    };
    if (!(Math.abs(el - seen.el) < 0.01) || seen.evening !== eveningShare(sun)) {
      seen.el = el;
      seen.evening = eveningShare(sun);
      seen.mood = moodAt(el, seen.evening).key;
      // The bright horizon, as the sky shows it.
      const { sun: ahead, side } = hourAt(el, seen.evening);
      seen.glow = ahead.map((v, i) => 0.5 * (v + side[i]));
      const dusk = twilightAt(el);
      seen.dusk = dusk.share;
      seen.dome = dusk.high.map((v, i) => 2 * EVENING_SHADE[i] * (0.36 * dusk.top[i] + 0.54 * v + 0.25 * side[i]));
    }
    if (!(Math.abs(mu - seen.mu) < 4e-4 && Math.abs(this.base - seen.base) < 100)) {
      seen.mu = mu;
      seen.base = this.base;
      const illum = PHYS_SKY_ACTIVE.sunIlluminance, km = (this.base + 800) / 1000, onGround = sunAt(1);
      const sky = (sinEl, side, steps = 16) => ATMOSPHERE.skyRadiance(atmosphere.p, atmosphere.trans, atmosphere.ms, km, sinEl, side, mu, steps);
      const mean = [0, 0, 0];
      for (let i = 0; i < 4; i++) for (const side of [1, 0.4, -0.4, -1]) {
        const r = sky((i + 0.5) / 4, side);
        for (let j = 0; j < 3; j++) mean[j] += (r[j] * illum) / 16;
      }
      // Under a low sun the shade is not navy: half of its light comes from other clouds and the land.
      const l = 0.2126 * mean[0] + 0.7152 * mean[1] + 0.0722 * mean[2];
      seen.sky = mean.map((v, i) => mix(v, l * [1.02, 1, 1.06][i], 0.42 * (1 - smooth(8, 30, el))));
      seen.ground = mean.map((v, i) => (onGround[i] * Math.max(mu, 0)) / Math.PI + v * 0.9); // on it, before it sends any back
    }
    // White cloud takes a warm light as a hue, not as a paint: white with gold in it at seven degrees, afire only as the sun touches the horizon.
    const pale = 0.04 + 0.32 * smooth(-1, 8, el) + 0.22 * this.day, gain = weather * (1 + 0.32 * this.low), m = seen.mood;
    const onCloud = (h) => {
      const c = sunAt(h).map((v, i) => v * mix(1, m[i], 0.3) * gain), l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
      return c.map((v) => mix(v, l, pale));
    };
    const set = (1 - smooth(-2, 1.5, el)) * this.low * weather, glow = seen.glow.map((v, i) => v * AFTERGLOW * ROSE[i] * set);
    const low = onCloud(this.base), high = onCloud(this.base + this.layer.top);
    const mid = moon ? null : onCloud(CELLS_M), ice = moon ? null : onCloud(ICE_M);
    const moonlight = e.sunAloft ?? e.sun;
    for (let i = 0; i < 3; i++) {
      this.sunMid[i] = mid ? mid[i] + glow[i] : e.keyColor[i] * moonlight * rising * 0.17;
      this.sunHigh[i] = ice ? ice[i] : this.sunMid[i];
      this.sunBase[i] = moon ? e.keyColor[i] * moonlight * rising * 0.17 * weather : low[i] + 0.35 * glow[i];
      this.sunTop[i] = moon ? this.sunBase[i] : high[i] + 1.5 * glow[i];
    }
    for (let i = 0; i < 3; i++) this.dome[i] = mix(mix(seen.sky[i], seen.dome[i], seen.dusk), e.cloudUpper[i] * 0.45, e.night);
    const domeLight = 0.2126 * this.dome[0] + 0.7152 * this.dome[1] + 0.0722 * this.dome[2];
    for (let i = 0; i < 3; i++) {
      this.dome[i] = mix(this.dome[i], domeLight * [0.96, 1, 1.08][i], 0.85 * this.gloom);
      this.groundLight[i] = mix(this.below.albedo[i] * seen.ground[i] * weather, NIGHT_LAND[i] * (0.55 + 4.5 * this.below.albedo[i]), e.night);
      this.glow[i] = seen.glow[i] * mix(0.012 * ROSE[i], GOLD[i], smooth(-3, 3, el)) * this.low * weather;
    }
  }

  /** What falls out of heaps (showers) and out of the deck (steady rain), and its slant, metres a metre down. */
  falls() {
    const f = Math.max(this.rain, this.snow);
    return [f * (1 - this.deck), f * smooth(0.3, 0.7, this.deck), this.layer.leanX * 1.6, this.layer.leanZ * 1.6];
  }

  /** Into the pass's uniforms. air: where the eye stands in it; uSkyAir is set already. */
  write(u, air) {
    const l = this.layer;
    u.uSkyAlps.value = this.alps;
    // Shreds hang under heaps by day, in the upper third of the way to the ground, and only while the eye is so high itself.
    const under = u.uSkyCurve.value.w, room = this.base - this.landM, lowest = -Math.min(310, room / 3);
    u.uSkyScrap.value.set(0.6 * smooth(lowest - 160, lowest - 40, under) * (1 - smooth(20, 90, under)) * smooth(420, 700, room) * smooth(0.06, 0.12, this.cover) * (1 - this.deck) * (1 - this.alps), lowest);
    u.uSkyLanes.value = smooth(0.16, 0.32, this.cover + this.deck);
    u.uSkyLayer.value.set(l.tall, l.cumulus, l.cells, l.cellsTall);
    u.uSkyLean.value.set(l.leanX, l.leanZ, l.top, this.rise);
    u.uSkyKey.value.fromArray(this.key);
    u.uSkySunBase.value.fromArray(this.sunBase);
    u.uSkySunTop.value.fromArray(this.sunTop);
    u.uSkyDome.value.fromArray(this.dome);
    u.uSkyGround.value.fromArray(this.groundLight);
    u.uSkyGlow.value.fromArray(this.glow);
    u.uSkyMoonTint.value.fromArray(this.moonTint);
    u.uSkyMood.value.set(this.low, this.day, 1, this.cast);
    u.uSkyGloom.value.set(this.gloom, Math.sqrt(this.falls()[1]));
    u.uSkyMurk.value.set(this.murk, this.dark, this.front * smooth(SWAP, -4, this.seen.el), 1 - smooth(0.3, 0.7, this.deck) * smooth(0, 0.3, this.rain + this.snow) * this.dark);
    const { cells, bolt, placed } = this.storms, a = u.uSkyAir.value;
    cells.forEach((c, i) => u.uSkyCell.value[i].set(a.x + c.x - air[0], a.y + c.z - air[1], c.radius, placed && c.top > 700 ? c.top : 0));
    u.uSkyAnvil.value.set(...ANVIL, placed ? 1 : 0);
    u.uSkyBolt.value.set(bolt.at[0] - air[0], bolt.at[1] - u.uSkyCurve.value.w, bolt.at[2] - air[1], bolt.power);
    u.uSkyRain.value.set(...this.falls());
    u.uSkySunMid.value.fromArray(this.sunMid);
    u.uSkySunHigh.value.fromArray(this.sunHigh);
    u.uSkyHigh.value.set(ICE_M - this.base, CELLS_M - this.base, this.high * this.shown, this.mid * this.shown);
  }
}
