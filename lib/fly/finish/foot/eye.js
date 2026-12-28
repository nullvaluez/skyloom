import { DEG, clamp, lag, mix, wrap } from './calc.js';

/**
 * The eye of the pilot: where he looks, what his neck, his knees and the wind do to that. Pure: the service says where his head is.
 * Whoever does not touch the mouse is shown the thing that happens: his own aircraft above him, the cloth over him, the town before him. The first
 * movement of the hand ends that, without a jump, until the next thing happens.
 */
export const EYE = {
  near: 0.12, up: 88 * DEG, // m; how far up and down one can look
  neck: 0.09, over: 0.11, ahead: 0.115, // m: the neck over the harness, the eyes over it and before it; they go round it as one looks up and down
  nods: [0.085, 0.115], // m they go farther ahead and stay higher when he looks straight down: a neck bends forward, it is no ball in a collar
  leads: 3.1, fastest: 95 * DEG, // 1/s, rad/s: the eyes go where something happens
  hand: 0.0022, // rad a pixel of the mouse, at 50 degrees of lens
  cloth: 75 * DEG, // up: where the wing opens over one
  roll: 0.5, most: 27 * DEG, // share of the lean the horizon shows
  lens: { sill: 50, fall: 55, fast: 65, still: 47, canopy: 51, walk: 52 },
  wind: 0.11, // degrees the wind shakes one at 50 m/s
};
/** How far the neck has bent for him who looks so far down (the sine): 0..1. */
export const nodding = (down) => { const d = Math.max(0, down); return d * d * (3 - 2 * d); };
// A trembling that is the same for the same moment.
const cell = (n, seed) => { const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return 2 * (x - Math.floor(x)) - 1; };
const rough = (t, seed) => { const i = Math.floor(t), f = t - i; return mix(cell(i, seed), cell(i + 1, seed), f * f * (3 - 2 * f)); };

/** Of a lens that is meant for 16:9, what a wider picture needs: nobody wants the corners of a 32:9 screen torn. */
export const lensFor = (deg, aspect) => (2 * Math.atan(Math.tan((deg / 2) * DEG) * mix(1, 0.88, clamp((aspect - 16 / 9) / (16 / 9), 0, 1)))) / DEG;

export function createEye() {
  const E = {
    yaw: 0, pitch: 0, // where the eyes look, rad, in the world
    taken: false, // the hand has the look, until the next thing happens
    lens: 50, roll: 0, shake: 0, knock: 0, sag: 0,
    calm: false, // reduced motion
    thrown: null, // what an opening does to him (jolt.js)
    vy: 0, vp: 0, t: 0,
    /** Something new happens: the eyes may go there by themselves. */
    free() { E.taken = E.calm; },
    /** The hand's movement, rad. */
    turn(dx, dy) {
      if (!dx && !dy) return;
      if (Math.hypot(dx, dy) > 0.0015) E.taken = true;
      E.yaw = wrap(E.yaw + dx);
      E.pitch = clamp(E.pitch - dy, -EYE.up, EYE.up);
    },
    /** Toward something, unless the hand has the look. */
    lead(yaw, pitch, dt, rate = EYE.leads, fastest = EYE.fastest) {
      const go = (to, v) => clamp(to * rate, -fastest, fastest) * (1 - Math.exp(-7 * dt)) + v * Math.exp(-7 * dt);
      E.vy = E.taken ? E.vy * Math.exp(-14 * dt) : go(wrap(yaw - E.yaw), E.vy);
      E.vp = E.taken ? E.vp * Math.exp(-14 * dt) : go(pitch - E.pitch, E.vp);
      E.yaw = wrap(E.yaw + E.vy * dt);
      E.pitch = clamp(E.pitch + E.vp * dt, -EYE.up, EYE.up);
    },
    /** What the body does to it. to: { roll rad, lens deg, shake deg, sag m }. */
    feel(to, dt) {
      E.t += dt;
      E.roll = lag(E.roll, E.calm ? 0 : clamp(to.roll ?? 0, -EYE.most, EYE.most), 6, dt);
      E.lens = lag(E.lens, to.lens, to.quick ?? 2.2, dt);
      E.shake = lag(E.shake, E.calm ? 0 : to.shake ?? 0, 9, dt);
      E.knock *= Math.exp(-5.5 * dt);
      E.sag = lag(E.sag, to.sag ?? 0, 12, dt);
    },
    /** Where the eyes are over a harness, into out: they go round the neck. */
    off(out) { const s = Math.sin(E.pitch), c = Math.cos(E.pitch), n = nodding(-s), far = EYE.ahead * c - EYE.over * s + EYE.nods[0] * n; out.x = Math.sin(E.yaw) * far; out.y = EYE.neck + EYE.over * c + EYE.ahead * s + EYE.nods[1] * n; out.z = -Math.cos(E.yaw) * far; return out; },
    /** Into out: the picture. x, y, z: the eyes. */
    see(x, y, z, k, out) {
      const a = (E.shake + (E.calm ? 0 : E.knock)) * DEG, t = 9 * E.t;
      out.x = x; out.y = y - E.sag; out.z = z;
      out.yaw = E.yaw + (a ? a * rough(t, 1) : 0);
      out.pitch = clamp(E.pitch + (a ? 0.8 * a * rough(t, 2) : 0), -1.52, 1.52);
      out.roll = E.roll + (a ? 1.2 * a * rough(t, 3) : 0);
      out.fov = E.lens; out.near = EYE.near;
      const j = E.thrown;
      if (j) { // along and across the body, that of the wing he hangs under
        const s = Math.sin(j.heading), c = Math.cos(j.heading);
        out.x += j.x * c - j.z * s; out.y += j.y; out.z += j.x * s + j.z * c;
        out.yaw += j.yaw; out.pitch = clamp(out.pitch + j.pitch, -1.52, 1.52); out.roll += j.roll; out.fov += j.lens;
      }
      return out;
    },
  };
  return E;
}
