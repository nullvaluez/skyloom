import { frameData } from '../image/frame-block.js';
import { picture } from '../image/skylight.js';
import { FINISH_SPOTTERS_CFG } from '../../finish-line.js';
import { RIDGE, finder, verdict, worth } from './judge.js';
import { PLACES } from './places.js';
import { createDarkroom } from './darkroom.js';
import { createPeople } from './people.js';
import { createStray } from './stray.js';
import { sheet, shutters } from './click.js';

const EARTH = 6378137, RAD = Math.PI / 180;
export const toScene = (lat, lon) => ({ x: EARTH * lon * RAD, z: -EARTH * Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2)) });

const NEAR_M = 6000, HAND_M = 2600; // from here on they lift their cameras; from here on every picture is looked at
const AFTER = 1.1, QUIET = 1.7, LATEST = 6; // s after the best one until the pass is over; then until he says so, at the earliest and at the latest
const OFFER_MS = 11000;
const EYE_M = 1.65;
const DULL = 0.7; // what an instant is worth to him with nothing but sky behind it
const SHOOTS = 0.5; // worth so much, he presses: one hears it as one goes by
const PEOPLE_M = 9000; // from here on they are there

/**
 * runtime.spotters: who stands where, what they saw of the last pass, and the print. In flight it costs a distance to
 * each place, and near one a few numbers a stand and picture.
 */
export function createSpotters(runtime) {
  const places = PLACES.map((p) => ({ ...p, ...toScene(p.lat, p.lon), stands: p.stands.map((s) => ({ ...s, ...toScene(s.lat, s.lon), eye: null, seen: 0, f: {}, best: null })) }));
  const pose = { rel: [0, 0, 0], q: [0, 0, 0, 1], vel: [0, 0, 0], p: 0, qr: 0, n: 1, reheat: 0, vapour: 0 }, craft = { length: 16, span: 11 }, sun = [0, 1, 0];
  const darkroom = createDarkroom(runtime), stray = createStray(runtime);
  let here = null, last = null; // the place at hand; the pass that is over: { ...verdict, place, stand, t, ... }
  let said = false;
  let people = null;

  /** On the game's own graph, so that mute, volume and pause hold for it too. */
  const hear = (play) => { const { audio } = runtime, out = audio?.effects; if (audio?.ctx && out && FINISH_SPOTTERS_CFG.sound !== false) play(audio.ctx, out); };

  /** The brink he stands on: from the place in the list up to 60 m toward the valley, where the ground no longer hides what flies below. */
  function ledge(s, toX, toZ, k) {
    const { engine } = runtime, ground = (x, z) => engine.getGroundAt((x / EARTH) / RAD, (2 * Math.atan(Math.exp(-z / EARTH)) - Math.PI / 2) / RAD);
    const L = Math.hypot(toX - s.x, toZ - s.z) || 1, dx = ((toX - s.x) / L) * k, dz = ((toZ - s.z) / L) * k;
    const first = ground(s.x, s.z);
    if (!Number.isFinite(first?.elev) || first.tileZ < 13) return null;
    if (s.shore) return { x: s.x, y: Math.max(first.elev, 0.5) + EYE_M, z: s.z };
    let best = null, most = -Infinity;
    for (let d = -40; d <= 60; d += 4) {
      const here1 = ground(s.x + dx * d, s.z + dz * d)?.elev, on = ground(s.x + dx * (d + 45), s.z + dz * (d + 45))?.elev, near = ground(s.x + dx * (d + 12), s.z + dz * (d + 12))?.elev;
      // He wants the land to fall away in front of him, and level ground under the tripod.
      const fall = Math.min((here1 - on) / 45, 0.9) + 0.5 * Math.min((here1 - near) / 12, 0.6) - Math.abs(d) * 0.002;
      if (fall > most) { most = fall; best = { x: s.x + dx * d, y: here1 + EYE_M, z: s.z + dz * d }; }
    }
    return best;
  }

  function look(s, st, k, dt) {
    s.eye ??= ledge(s, here.x, here.z, k);
    if (!s.eye) return;
    horizon(s, k);
    const { pos, q, vel } = st;
    pose.rel[0] = (pos.x - s.eye.x) / k; pose.rel[1] = pos.y - s.eye.y; pose.rel[2] = (pos.z - s.eye.z) / k;
    const far = Math.hypot(...pose.rel);
    if (far > HAND_M) { finish(s, st); s.over = false; return; }
    // One pass, one print: he lifts the camera again for somebody who comes back, not for the tail of the one he has.
    if (s.over) { if (st.t - s.overAt > 3 && pose.rel[0] * vel.x + pose.rel[1] * vel.y + pose.rel[2] * vel.z < -40 * far) s.over = false; else return; }
    pose.q[0] = q.x; pose.q[1] = q.y; pose.q[2] = q.z; pose.q[3] = q.w; pose.vel[0] = vel.x; pose.vel[1] = vel.y; pose.vel[2] = vel.z;
    pose.p = st.p; pose.qr = st.qr; pose.n = st.n; pose.reheat = st.reheat; pose.vapour = runtime.aircraftFx?.vapor ?? 0; // what EFFECTS draws over the wing this moment
    const f = finder(pose, craft, sun[1] > 0.02 && !(st.cloud > 0.5) ? sun : null, s.f), land = backed(s, pose.rel), score = worth(f) * (land ? 1 : DULL);
    if (score > SHOOTS && !s.shot && f.dist < 900) { s.shot = true; hear((ctx, out) => shutters(ctx, out, { many: 5 + Math.min(3, s.people >> 1), side: Math.sign(f.side ?? 0), loud: Math.min(1, 260 / f.dist) })); }
    if (!s.best || score > s.best.score) {
      s.best ??= {};
      Object.assign(s.best, { score, land, t: st.t, f: { ...f }, kt: st.tas * 1.943844, bank: st.bank / RAD, agl: st.agl, eye: s.eye });
      s.seen = 0;
    } else if ((s.seen += dt) > AFTER) finish(s, st);
  }

  /** How high the land stands from his eye, a slope for every five degrees round him; a few of them a frame. */
  function horizon(s, k) {
    s.sky ??= { up: new Float32Array(72).fill(-9), n: 0 };
    for (let c = 0; c < 3 && s.sky.n < 72; c++, s.sky.n++) {
      const a = s.sky.n * 5 * RAD;
      for (let d = 240; d < 6000; d *= 1.09) {
        const x = s.eye.x + Math.sin(a) * d * k, z = s.eye.z - Math.cos(a) * d * k, g = runtime.engine.getGroundAt(x / EARTH / RAD, (2 * Math.atan(Math.exp(-z / EARTH)) - Math.PI / 2) / RAD)?.elev;
        if (g != null) s.sky.up[s.sky.n] = Math.max(s.sky.up[s.sky.n], (g - s.eye.y) / d);
      }
    }
  }
  /** Is there land behind the aircraft, or a skyline, or the sea? An empty sky is the dull background. */
  const backed = (s, rel) => rel[1] / (Math.hypot(rel[0], rel[2]) || 1) < Math.max(here.open ?? -9, s.sky.up[((Math.round(Math.atan2(rel[0], -rel[2]) / RAD / 5) % 72) + 72) % 72]) - 0.004;

  function finish(s, st) {
    const b = s.best;
    s.best = null; s.seen = 0; s.shot = false; s.over = true; s.overAt = st.t;
    if (!b || st.t - b.t > 30) return;
    const says = verdict(b.f, b.land);
    if (!says) return;
    if (says.why === RIDGE) says.why = here.lower;
    if (last && !last.told && last.rank * 2 + last.score >= says.rank * 2 + says.score && st.t - last.t < 8) return; // his neighbour had the better one
    last = { ...says, ...b, stand: s, place: here, at: Date.now(), over: st.t, told: false };
    said = false;
    if (says.rank >= 2 && people) { api.gladAt = people.clock(); api.gladStand = s; }
  }

  const api = {
    darkroom,
    stray, near: null, gladAt: null, gladStand: null, // whose people are drawn; since when, on their clock, and where the arms are up
    get people() { return (people ??= createPeople(runtime, api)); },
    get here() { return here; },
    get last() { return last; },
    places,
    /** Once a frame, after the aircraft has flown and before anything is drawn. */
    frame(dt) {
      const st = runtime.flightState;
      if (darkroom.busy) { darkroom.frame(dt); return; }
      if (!st || !runtime.engine) return;
      if (runtime.worldLoading) { // somewhere else altogether: nobody there has seen anything yet
        last = null;
        for (const p of places) for (const s of p.stands) { s.best = null; s.over = s.shot = false; }
        return;
      }
      const k = st.k || 1;
      here = null;
      api.near = null;
      for (const p of places) {
        const far = Math.hypot(st.pos.x - p.x, st.pos.z - p.z) / k;
        if (far < NEAR_M) here = p;
        if (far < PEOPLE_M) { api.near = p; for (const s of p.stands) s.eye ??= ledge(s, p.x, p.z, k); }
      }
      const own = st.mode === 'free' && !st.grounded && (runtime.replay?.state ?? 'off') === 'off';
      if (own) {
        const F = runtime.flight?.dynamics?.F, d = frameData.sunDir;
        if (F) { craft.length = F.L ?? 16; craft.span = F.b ?? 11; }
        const L = Math.hypot(d[0], d[1], d[2]) || 1;
        sun[0] = d[0] / L; sun[1] = picture.sunDeg > 0 ? d[1] / L : -1; sun[2] = d[2] / L;
        if (here) for (const s of here.stands) look(s, st, k, dt);
        else {
          const one = stray.step(dt, st, k, craft, sun[1] > 0.02 && !(st.cloud > 0.5) ? sun : null);
          if (one) { last = { ...one, at: Date.now(), over: st.t, told: false }; said = false; }
        }
      }
      if (last && !last.told && own) {
        const since = st.t - last.over;
        if (since < 0 || since > 60) last = null;
        else if (!said && since > QUIET && !here?.stands.some((s) => s.best) && (since > LATEST || (st.n < 2.5 && Math.abs(st.p) < 0.6))) {
          said = true;
          last.until = performance.now() + OFFER_MS;
          runtime.prompts?.push({ id: 'spotters', key: 'Enter', pad: 'A', text: `${last.word}. A print from ${last.stand.name}`, priority: 6, ttlMs: OFFER_MS });
        } else if (said && performance.now() >= last.until) last.told = true;
      }
    },
    /** Before the scene's own frame, which gives Enter to whatever else could be started: while his sentence stands, it is his. */
    keys() {
      if (said && last && !last.told && !darkroom.busy && performance.now() < last.until && runtime.input?.consumePress?.('enter')) api.show();
    },
    /** The print of the last pass, now. */
    show() {
      if (!last || darkroom.busy) return false;
      last.told = true;
      runtime.prompts?.drop('spotters');
      const ok = darkroom.open(last);
      if (ok) hear(sheet);
      return ok;
    },
    dispose() { darkroom.dispose(); people?.dispose(); },
  };
  return api;
}
