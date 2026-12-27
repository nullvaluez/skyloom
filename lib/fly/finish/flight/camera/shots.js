import { Matrix4, Quaternion, Vector3 } from 'three';
import { Deck } from '../../physics/deck.js';
import { SHEET } from '../../physics/ship/plan.js';
import { clamp, smooth } from '../core.js';
import { backdropOf } from './backdrop.js';
import { worthOf } from './both.js';

/**
 * The director's cameras. Three ways to hold one:
 *   mount  screwed to the airframe
 *   ride   another aircraft at a standing distance; it follows the flight but not the turns, so a turn shows new sides
 *   stand  a tripod: a fixed point in the world, or on the deck of a ship, that pans and zooms
 * plan(w) picks the place of one camera for a cut at w.t and returns it, or null when the moment has none. All
 * planning asks w.at(t) where the aircraft will be: known in a replay, guessed from the present turn in live flight.
 * True metres and axes (x east, y up, z south); w.k scene units a metre. Lenses are vertical, for 16:9; a plan may bring
 * its own lens and share (of the picture height). `sec` is a shot's length in a replay; a live film is cut 1.5 times slower (w.pace).
 */
const DEG = Math.PI / 180;
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const dir = new Vector3();
const across = new Vector3();
const flat = new Vector3();
const spot = new Vector3();
const m4 = new Matrix4();
const ORIGIN = new Vector3();
const WHOLE = 0.88; // half heights from the middle within which a mounted camera keeps every tip

const lookAlong = (to, up = Y) => new Quaternion().setFromRotationMatrix(m4.lookAt(ORIGIN, to, up));
const between = (w, a, b) => a + (b - a) * w.random();
const either = (w) => (w.random() < 0.5 ? -1 : 1);
/** The aircraft's mean size, what a lens is chosen for. */
export const sizeOf = ({ width, length }) => (width + length) / 2;
/** How close a fly-by stands to the path, m, and how long before it is passed the picture of one begins: far enough off to see it come, never so far that it is a dot. */
const passes = (size, tas) => clamp(0.19 * tas, Math.max(16, 0.95 * sizeOf(size)), 34 + 1.2 * sizeOf(size));
export const leadOf = (size, tas) => clamp((5 * passes(size, tas)) / Math.max(20, tas), 1.5, 3);
/** Direction of flight, and level to its right. */
function axes(m) {
  dir.copy(m.vel).normalize();
  across.set(-dir.z, 0, dir.x);
  if (across.lengthSq() < 1e-4) across.set(1, 0, 0);
  across.normalize();
}

/** A camera on the airframe, looking at a point of it. Body metres: x right, y up, z aft. */
const mounted = (at, to) => ({ at: new Vector3(...at), turn: lookAlong(new Vector3(...to).sub(new Vector3(...at))) });
/** The same, moved off along its line of sight until nothing of the aircraft is cut, and tilted so that as much room is left above it as below. */
function whole(w, lens, at, to) {
  const tan = Math.tan((lens * DEG) / 2) * w.wideTan;
  const p = mounted(at, to);
  for (let i = 0; i < 16; i++) {
    const back = new Quaternion().copy(p.turn).invert();
    const x = [];
    const y = [];
    for (const end of w.outline) {
      spot.fromArray(end).sub(p.at).applyQuaternion(back);
      const depth = Math.max(0.1, -spot.z) * tan;
      x.push(Math.abs(spot.x / depth));
      y.push(spot.y / depth);
    }
    const middle = (Math.max(...y) + Math.min(...y)) / 2;
    p.turn.multiply(new Quaternion().setFromAxisAngle(X, Math.atan(middle * tan)));
    if (Math.max(...y) - middle < WHOLE && Math.max(...x) < WHOLE * w.aspect) break;
    spot.set(...to);
    p.at.sub(spot).multiplyScalar(1.05).add(spot);
  }
  return p;
}
/** The wing to stand on, 1 right: in a turn the high one, from there the land lies behind the aircraft; else the one in the sun. */
function upperSide(w) {
  dir.set(1, 0, 0).applyQuaternion(w.at(w.t + 1).q);
  return Math.sign(Math.abs(dir.y) > 0.25 ? dir.y : dir.dot(w.sun)) || 1;
}

/** A tripod on the ship: m to starboard, over the deck, aft. It sails with her, or away from her at `drift` m/s. */
function aboard(w, at, drift = [0, 0, 0]) {
  const eye = new Vector3();
  const { t: from } = w;
  return { eye, sails: (t) => w.aboard(spot.set(...at.map((x, i) => x + drift[i] * (t - from))), t, eye) };
}
/** The aircraft from the ship at the time t: s m past the ramp, off m to the right of the strip, up m over the deck; x, z in deck axes. */
function fromShip(w, t) {
  const ship = w.shipAt(t);
  const { pos } = w.at(t);
  const at = ship.local(pos.x, pos.z, {});
  return { ...ship.along(ship.plan.strip, at, {}), ...at, up: pos.y - ship.plan.height };
}
/** The closest it comes to a place on the ship between two times, m. */
function nearest(w, [x, y, z], from, to) {
  let least = Infinity;
  for (let t = from; t <= to; t += 0.15) {
    const a = fromShip(w, t);
    least = Math.min(least, Math.hypot(a.x - x, a.up - y, a.z - z));
  }
  return least;
}
/** Coming down the ship's slope, or already in her wires, between two times. In live flight nobody knows yet that it will be stopped. */
function traps(w, from, to) {
  const a = fromShip(w, from);
  const b = fromShip(w, to);
  return a.s > -900 && a.s < 170 && b.s > 45 && Math.abs(a.off) < 60 && Math.abs(b.off) < 25 && a.up < 90 && b.up < 14;
}

export const SHOTS = {
  wing: {
    name: 'Wing', hold: 'mount', lens: 48, sec: [2.8, 4.5],
    fit: (a) => 0.45 + 1.2 * smooth(2, 5, a.n) + 0.3 * a.glow,
    plan(w) {
      // Out beyond the tip and as high as the fins, so that the wing, what the air does over it, and the land are one picture.
      const { width, height, length } = w.size;
      const side = upperSide(w);
      return { side, flex: 1, ...whole(w, this.lens, [side * Math.max(0.75 * width, 0.5 * length), 1.1 * height, 0.55 * length], [side * -0.05 * width, 0.2 * height, -0.15 * length]) };
    },
  },
  nose: {
    name: 'Over the canopy', hold: 'mount', lens: 58, sec: [2.6, 4],
    fit: (a) => 0.3 + 0.9 * smooth(2, 5, a.n) + 0.3 * a.low,
    plan(w) {
      // Ahead of the pilot, looking back past him: the wings, the fins, and the land the aircraft leaves behind.
      const { width, height, length } = w.size;
      const side = upperSide(w);
      return { side, flex: 0.4, ...whole(w, this.lens, [side * 0.17 * width, Math.max(1.3 * height, 0.3 * length), -0.62 * length], [side * 0.1 * width, 0.2 * height, 0.3 * length]) };
    },
  },
  fin: {
    name: 'Fin', hold: 'mount', lens: 60, sec: [2.8, 4.2],
    fit: (a) => 0.3 + 0.8 * a.low + 0.5 * a.walls,
    plan({ size, tail }) {
      // Over the spine at the height of the fin tips, whether there is one fin or two.
      const [, y, z] = tail;
      const top = Math.max(y, 0.66 * size.height) + 0.25 + 0.012 * size.length;
      return { side: 0, ...mounted([0, top, z + 0.05 * size.length], [0, 0.3 * top, z - size.length]) };
    },
  },
  belly: {
    name: 'Belly', hold: 'mount', lens: 58, sec: [2.4, 3.4],
    fit: (a) => 0.1 + 1.1 * smooth(160, 30, a.agl) + 0.4 * a.reheat,
    plan(w) {
      // On a boom ahead of the nose and under it, looking back up: the whole aircraft over the horizon it flies away from.
      const { size, at, t } = w;
      if (at(t).agl < 0.6 * size.height + 0.06 * size.length + 5) return null;
      const side = either(w);
      return { side, ...whole(w, this.lens, [side * 0.1 * size.width, -0.55 * size.height - 0.06 * size.length, -0.5 * size.length - 0.3 * sizeOf(size)], [0, 0.35 * size.height + 0.04 * size.length, 0.1 * size.length]) };
    },
  },
  flyby: {
    // The operator's zoom holds the aircraft at 13 % of the picture's width as it comes and at a quarter when it is there.
    name: 'Fly-by', hold: 'stand', lens: 62, tele: 4.5, share: 0.44, fall: 0.27, sec: [2, 3],
    fit: (a) => 0.5 + 1.3 * a.low + 0.5 * smooth(150, 260, a.tas) + 0.5 * a.reheat,
    plan(w) {
      const pass = w.pass ?? w.t + between(w, 1.4, 2);
      const m = w.at(pass);
      if (m.tas < 25) return null;
      axes(m);
      const ship = w.shipAt?.(pass);
      const by = ship && Math.hypot(ship.pos.x - m.pos.x, ship.pos.z - m.pos.z) < 300 * w.k; // an aircraft carrier stands behind it, seen from its own height
      const far = passes(w.size, m.tas) * between(w, 0.85, 1.25) * (by ? 1.5 : 1);
      const side = either(w);
      const eye = m.pos.clone();
      eye.x += across.x * side * far * w.k;
      eye.z += across.z * side * far * w.k;
      // Low down a tripod stands on the ground; higher up it hangs a little under or over the path, for from the ground there would be nothing but sky behind the aircraft.
      const ground = w.around.groundAt(eye.x, eye.z) ?? -Infinity;
      eye.y = Math.max(ground + 2.5, by ? eye.y + between(w, 0, 0.16) * far : m.agl < 0.9 * far ? ground + between(w, 2.5, 6) : eye.y + [-0.35, -0.15, 0.2][Math.floor(w.random() * 3)] * far);
      // Over when the aircraft is through the picture: in slow motion that takes the longer to see.
      const after = w.pass ? clamp((1.8 * far) / m.tas, 0.28, 1.6) : clamp(0.35 + (1.3 * far) / m.tas, 0.5, 2);
      return { side, eye, near: far, pass, sec: pass - w.t + after };
    },
  },
  tower: {
    name: 'Tower', hold: 'stand', lens: 24, tele: 4.5, share: 0.4, fall: 0.25, sec: [2.6, 3.6], needs: 0.5, // from so far off the aircraft is small: a short look, and never at one before a bare sky
    fit: (a) => 0.7 + 0.8 * smooth(0.06, 0.3, a.turn) + 0.2 * a.glow,
    plan(w) {
      const S = sizeOf(w.size);
      const { agl, tas } = w.at(w.t);
      // Either land, city or a landmark stands behind the aircraft, or the horizon does, in the lower third. Over the sea and low that is a boat.
      const level = w.n % 2 === 0;
      const boat = level && agl < 3.3 * S;
      const under = boat ? agl - 3.5 : level ? between(w, 0.45, 0.9) * S : 0;
      const share = (level ? clamp((boat ? 0.4 : 0.3) * (S / Math.max(1, under)), 0.28, 0.46) : between(w, 0.4, 0.52)) * (w.aspect > 2.4 ? 1.2 : 1);
      const lens = level ? between(w, 12, 19) : between(w, 9, 14);
      const far = Math.max(S / (2 * share * Math.tan((lens * DEG) / 2) * w.wideTan), 1.1 * tas, 40);
      const sec = w.sec ?? Math.min(between(w, ...this.sec) * w.pace, (2.6 * far) / Math.max(20, tas)); // 1.6 times as far off at the ends, not more
      const m = w.at(w.t + 0.5 * sec);
      let a = 2 * Math.PI * w.random();
      const mark = !level && w.random() < 0.6 && w.landmarks[Math.floor(w.random() * w.landmarks.length)];
      if (mark) a = Math.atan2(m.pos.x - mark.x, mark.z - m.pos.z) + between(w, -6, 6) * DEG;
      const eye = m.pos.clone();
      eye.x += Math.sin(a) * far * w.k;
      eye.z -= Math.cos(a) * far * w.k;
      const top = w.around.topAt(eye.x, eye.z, 60);
      if (!Number.isFinite(top)) return null;
      // On a roof, a ridge or a deck where one is as high; else from a helicopter, so far up that the land behind is a few kilometres off.
      eye.y = level ? m.pos.y - under : m.pos.y + clamp(m.agl / between(w, 1400, 3800), 0.02, 0.45) * far;
      if (m.pos.y < w.base - 30) eye.y = Math.min(eye.y, w.base - 30); // under a cloud, not in it
      eye.y = Math.max(top + 3.5, eye.y);
      return { eye, near: far, share, lens, sec };
    },
  },
  drone: {
    name: 'Drone', hold: 'ride', lens: 30, sec: [3.6, 5.6],
    fit: (a) => 0.6 + 0.4 * a.calm + 0.3 * a.glow,
    plan(w) {
      // Sun 30 to 80 degrees to the side of the camera: lit, and with a shape.
      const a = Math.atan2(w.sun.x, -w.sun.z) + either(w) * between(w, 30, 80) * DEG;
      const up = between(w, 5, 20) * DEG;
      const far = between(w, 2.3, 3.2) * Math.max(w.size.length, 0.9 * w.size.width);
      return { base: new Vector3(Math.sin(a) * Math.cos(up), Math.sin(up), -Math.cos(a) * Math.cos(up)).multiplyScalar(far), spin: either(w) * 6 * DEG, room: 0.16 };
    },
  },
  ship: {
    name: 'Formation', hold: 'ride', lens: 16, sec: [3.6, 5.6],
    fit: (a) => 0.55 + 0.5 * a.calm + 0.5 * a.glow,
    plan(w) {
      const m = w.at(w.t);
      axes(m);
      const side = either(w);
      const far = clamp(4.6 * sizeOf(w.size), 45, 330);
      const ahead = between(w, 0.1, 0.75);
      const base = across.clone().multiplyScalar(side).addScaledVector(dir, ahead).addScaledVector(Y, between(w, -0.03, 0.2)).setLength(far);
      return { side, base, drift: dir.clone().multiplyScalar(-0.055 * far), room: 0.24 };
    },
  },
  away: {
    // The last picture of a film: it comes over the camera and flies off into the land, growing small before it is out of sight.
    name: 'Away', hold: 'stand', lens: 46, tele: 8, share: 0.5, fall: 0.5, least: 0.03, sec: [4, 8], asked: true,
    fit: () => 1,
    plan(w) {
      const m = w.at(w.t + 0.5);
      if (m.tas < 15) return null;
      axes(m);
      const far = clamp(0.16 * m.tas, 0.9 * sizeOf(w.size), 30 + sizeOf(w.size));
      const side = either(w);
      const eye = m.pos.clone();
      eye.x += across.x * side * 0.75 * far * w.k;
      eye.z += across.z * side * 0.75 * far * w.k;
      eye.y = Math.max((w.around.groundAt(eye.x, eye.z) ?? -Infinity) + 2.5, eye.y - between(w, 0.25, 0.7) * far);
      return { side, eye, near: far, pass: w.t + 0.5 };
    },
  },
  high: {
    name: 'From above', hold: 'ride', lens: 38, sec: [3.4, 5.2],
    fit: (a) => 0.15 + 0.9 * a.walls + 0.5 * smooth(700, 150, a.agl) - 0.5 * smooth(700, 1500, a.agl) - 1.2 * smooth(0.45, 0.2, a.sun) - 2 * a.dark, // under a low sun the streets are black, and at night so is the aircraft before their lamps
    plan(w) {
      const m = w.at(w.t);
      axes(m);
      flat.set(dir.x, 0, dir.z).normalize();
      const far = Math.max(64, 3.6 * sizeOf(w.size));
      const up = flat.clone().applyAxisAngle(Y, either(w) * between(w, 20, 65) * DEG);
      return { base: new Vector3(0, far, 0).addScaledVector(flat, -0.17 * far), drift: flat.clone().multiplyScalar(0.02 * far), up, room: 0.1 };
    },
  },
};
const STOPS = 3.8; // s from the wire until it stands
/** Cameras of the aircraft carrier. They stand on her deck, or sail along with her. */
const AT_SEA = {
  wire: {
    // A hand over the deck, where the wires have stopped it: it comes in over the ramp, takes one, and grows until it stands before the lens.
    name: 'At the wires', hold: 'stand', lens: 58, tele: 4, share: 0.62, fall: 0.18, sec: [4.2, 6], sure: true, asked: true,
    fit: () => 2.8,
    plan(w) {
      const to = w.t + (w.sec ?? 5);
      if (!traps(w, w.t, to)) return null;
      // Ten metres before the nose where it stops, a little beside the wing.
      const [x, z] = Deck.beside(w.shipAt(w.t).plan.strip, clamp(fromShip(w, to + 1).s + 0.5 * w.size.length + 10, 186, 222), (w.n % 2 ? 1 : -1) * (0.5 * w.size.width + between(w, 1.6, 3)));
      const eye = [x, 0.95, z];
      return { ...aboard(w, eye), near: Math.max(16, nearest(w, eye, w.t, to)), foot: 0.24, ...(w.pass && { pass: w.pass, sec: w.pass - w.t + STOPS }) };
    },
  },
  island: {
    // From the aft gallery of the island over the whole deck: the strip and the wire it pulls out, or a catapult and the open sea.
    name: 'From the island', hold: 'stand', lens: 48, tele: 5, share: 0.3, fall: 0.35, sec: [3.6, 6], sure: true, asked: true,
    fit: () => 1.3,
    plan(w) {
      const to = w.t + (w.sec ?? 5);
      const eye = [23.2, between(w, 14.5, 16.5), 55];
      const a = fromShip(w, w.t);
      if (!traps(w, w.t, to) && !(a.up < 14 && w.shipAt(w.t).holds(a))) return null; // it lands, stands on the deck or is shot off it
      return { ...aboard(w, eye), near: Math.max(28, nearest(w, eye, w.t, to)), ...(w.pass && { pass: w.pass, sec: w.pass - w.t + STOPS }) };
    },
  },
  bow: {
    // Between the two tracks at the end of the deck: the shot runs at the lens, goes by it and out over the sea.
    name: 'From the bow', hold: 'stand', lens: 56, tele: 5, share: 0.5, fall: 0.15, sec: [4, 5], sure: true, asked: true,
    fit: () => 2.2,
    plan(w) {
      const { plan } = w.shipAt(w.t);
      const a = fromShip(w, w.t);
      const b = fromShip(w, w.t + (w.sec ?? 4));
      if (a.up > 12 || a.z < plan.cats[0].z - 40 || a.z > plan.cats[0].z + 15 || Math.abs(a.x) > 16 || b.z > a.z - 60) return null; // it does not leave
      return { ...aboard(w, [0.6, 1.3, -151]), near: 14, foot: 0.2 };
    },
  },
  beam: {
    // The ship as a whole with the aircraft on her deck, and the sea she sails.
    name: 'Off the beam', hold: 'stand', lens: 30, tele: 6, share: 0.05, fall: 0, least: 0.02, sec: [5, 8], sure: true, asked: true,
    fit: () => 1.8,
    plan(w) {
      const a = fromShip(w, w.t + 1);
      if (a.up > 12 || !w.shipAt(w.t).holds(a)) return null;
      const angle = either(w) * between(w, 35, 150) * DEG; // from ahead
      const out = [Math.sin(angle), between(w, 0.06, 0.2), -Math.cos(angle)];
      // Bow and stern in the picture, half heights right of the aircraft: she fills the middle 16:9 of the screen, which is what a saved film shows.
      const tan = Math.tan((this.lens * DEG) / 2) * w.wideTan;
      const ends = () => [SHEET.z0, SHEET.z1].map((z) => (-a.x * out[2] - (z - a.z) * out[0]) / ((far + a.x * out[0] - (z - a.z) * out[2]) * tan));
      let far = between(w, 240, 320);
      while (far < 700 && Math.abs(ends()[0] - ends()[1]) > 3) far *= 1.04;
      const [bow, stern] = ends();
      return { ...aboard(w, [a.x + out[0] * far, out[1] * far, a.z + out[2] * far], out.map((v) => 7 * v)), near: far, aim: -(bow + stern) / 2 };
    },
  },
};
/** The cameras of the ship, for a film near her. */
export const SHIP_SHOTS = Object.keys(AT_SEA);
Object.assign(SHOTS, AT_SEA);
for (const [id, shot] of Object.entries(SHOTS)) shot.id = id;
/** What V steps through, after the chase camera. */
export const HAND_PICKED = ['wing', 'fin', 'belly', 'drone', 'tower'];

/** Where a camera stands and looks t seconds into its shot, with the aircraft at the moment m: out { off, fwd } in true metres from the aircraft. */
export function stand(p, m, t, k, out) {
  const { off, fwd } = out;
  const { hold } = p.shot;
  if (hold === 'mount') {
    off.copy(p.at).applyQuaternion(m.q);
    fwd.set(0, 0, -1).applyQuaternion(p.turn).applyQuaternion(m.q);
    return out;
  }
  if (hold === 'ride') {
    off.copy(p.base);
    if (p.spin) off.applyAxisAngle(Y, p.spin * t);
    if (p.drift) off.addScaledVector(p.drift, t);
  } else {
    p.sails?.(p.from + t);
    off.set((p.eye.x - m.pos.x) / k, p.eye.y - m.pos.y, (p.eye.z - m.pos.z) / k);
  }
  fwd.copy(off).negate().normalize();
  return out;
}

/** Vertical lens in degrees. A tripod zooms: the aircraft grows as it comes, but less than its distance says. */
export function lensOf(p, far, size, wideTan) {
  const { shot } = p;
  let t = Math.tan(((p.lens ?? shot.lens) * DEG) / 2) * wideTan;
  if (shot.hold === 'stand') {
    const share = clamp((p.share ?? shot.share) * (p.near / far) ** shot.fall, shot.least ?? 0.18, 0.85);
    t = clamp(sizeOf(size) / (2 * far * share), Math.tan((shot.tele * DEG) / 2), t);
  }
  return (2 * Math.atan(t)) / DEG;
}

/**
 * A tripod keeps the horizon in the picture while it can: it lets the aircraft stand up to 0.45 half heights off the
 * middle for it. rise: the slope up to the aircraft over the tangent of half the lens. Returns the tilt in half heights.
 */
export const keepHorizon = (rise) => Math.sign(rise) * clamp(Math.abs(rise) - 0.72, 0, 0.45) * smooth(1.9, 1.35, Math.abs(rise));

const A = { off: new Vector3(), fwd: new Vector3() };
const MOMENTS = [0.04, 0.3, 0.55, 0.8, 0.97];

/** What happens to the aircraft in a stretch of flight, for choosing the shot. */
export function readStretch(w, from, to) {
  const a = { n: 1, turn: 0, agl: Infinity, near: Infinity, tas: 0, reheat: 0 };
  for (const f of MOMENTS) {
    const m = w.at(from + f * (to - from));
    a.n = Math.max(a.n, m.n);
    a.turn = Math.max(a.turn, m.pathRate.length());
    a.agl = Math.min(a.agl, m.agl);
    a.near = Math.min(a.near, m.near);
    a.tas = Math.max(a.tas, m.tas);
    a.reheat = Math.max(a.reheat, m.reheat);
  }
  a.low = smooth(420, 60, a.agl);
  a.walls = Math.max(smooth(160, 50, a.near), w.around.near < 160 ? 0.6 : 0);
  a.calm = 1 - smooth(1.4, 3, a.n);
  a.glow = smooth(0.35, 0.05, w.sun.y) * smooth(-0.12, 0, w.sun.y);
  a.sun = w.sun.y;
  a.dark = w.dark;
  return a;
}

/** The sun, the size, the sky and the landmarks of a planned shot, without a question to the ground. 0: the aircraft would be too small or too big. */
export function judge(w, p) {
  const { shot } = p;
  const { k, size } = w;
  const sec = Math.min(p.sec, 8);
  let score = 0;
  if (shot.hold === 'stand' && !p.sails) {
    // A path that bends may lead right over the tripod, or far away from it.
    for (let t = 0; t <= sec; t += 0.2) {
      const far = stand(p, w.at(p.from + t), t, k, A).off.length();
      if (far < 0.6 * p.near || (!p.pass && far > 2.6 * p.near)) return 0;
      const mate = w.mateAt?.(p.from + t, w.at(p.from + t));
      if (mate && mate.distanceTo(A.off) < 14 + w.mateHalf) return 0; // nor may he fly through it
    }
  }
  for (const f of MOMENTS) {
    const m = w.at(p.from + f * sec);
    const { off, fwd } = stand(p, m, f * sec, k, A);
    const far = off.length();
    if (shot.hold !== 'mount') {
      const share = sizeOf(size) / (2 * far * Math.tan((lensOf(p, far, size, w.wideTan) * DEG) / 2));
      if (share < (shot.least ?? 0.08) || share > 1.15) return 0;
      score -= 0.35 * smooth(0.25, 0.6, off.y < 0 ? -off.y / far : 0); // nothing but sky behind it
      // Wings spread toward the lens, or the length of the hull: not the thin line an aircraft is from the front.
      const wings = Math.abs(dir.set(0, 1, 0).applyQuaternion(m.q).dot(fwd));
      const hull = Math.abs(dir.set(1, 0, 0).applyQuaternion(m.q).dot(fwd));
      score += 0.7 * Math.max(wings, 0.7 * hull) - 0.35;
    }
    // Sun over the camera's shoulder, or low and behind the aircraft.
    const mate = w.mateAt?.(p.from + f * sec, m);
    if (mate) {
      // Who flies beside us belongs into the picture (both.js).
      const tan = Math.tan(((shot.hold === 'mount' ? shot.lens : lensOf(p, far, size, w.wideTan)) * DEG) / 2);
      if (shot.hold === 'mount') score += dir.copy(mate).sub(off).normalize().dot(fwd) > Math.cos(Math.atan(0.7 * w.aspect * tan)) ? 0.7 : 0;
      else {
        const worth = worthOf(off, mate, sizeOf(size) / 2, w.mateHalf, tan, w.aspect);
        if (worth == null) return 0;
        score += worth;
      }
    }
    const c = fwd.dot(w.sun);
    const lit = smooth(0.05, -0.25, c) * (1 - 0.5 * smooth(-0.86, -1, c));
    if (w.sun.y > -0.1) score += 0.7 * Math.max(lit, 0.85 * smooth(0.75, 0.93, c) * w.low);
    flat.set(fwd.x, 0, fwd.z).normalize();
    if (w.landmarks.some((l) => {
      dir.set((l.x - m.pos.x) / k - off.x, 0, (l.z - m.pos.z) / k - off.z);
      const away = dir.length();
      return away > far + 250 && dir.dot(flat) > 0.94 * away;
    })) score += 0.5;
  }
  // The aircraft carrier behind it: in the moment it passes, else for as long as that lasts.
  const looks = p.pass ? [p.pass] : MOMENTS.map((f) => p.from + f * sec);
  const ship = (1.3 * looks.filter((t) => shipBehind(w, p, t)).length) / looks.length;
  return 0.01 + Math.max(0, score / MOMENTS.length + 1 + ship);
}
function shipBehind(w, p, t) {
  const ship = w.shipAt?.(t);
  const { pos } = w.at(t);
  if (!ship || Math.hypot(ship.pos.x - pos.x, ship.pos.z - pos.z) > 900 * w.k) return false;
  const { fwd } = stand(p, w.at(t), t - p.from, w.k, A);
  const far = w.k / Math.max(0.2, Math.hypot(fwd.x, fwd.z));
  return [25, 60, 110, 190, 320, 500].some((d) => ship.holds(ship.local(pos.x + fwd.x * d * far, pos.z + fwd.z * d * far)));
}

/** How much there is to see behind the aircraft (backdrop.js), early, in the middle and late in the shot: the emptiest of them. Of a fly-by only the pass counts. */
export function behind(w, p, look) {
  const sec = Math.min(p.sec, 8);
  return Math.min(...(p.pass ? [0.6] : [0.1, 0.5, 0.9]).map((f) => {
    const m = w.at(p.from + f * sec);
    const { off, fwd } = stand(p, m, f * sec, w.k, A);
    const half = Math.tan((lensOf(p, off.length(), w.size, w.wideTan) * DEG) / 2);
    if (p.shot.hold === 'stand') fwd.y -= keepHorizon(fwd.y / half) * half;
    return backdropOf(look, w, m.pos.y + off.y, fwd, half);
  }));
}

const FOG = 0.033; // 1/m, what a full cloud takes of the light far from the lens; near it SKY draws it thinner

/** The share of its light that comes through the clouds to a camera at off from the aircraft at a. Inside a cloud that is a third at 150 m. */
function through({ cloudAt, k }, a, { x, y, z }) {
  if (!cloudAt) return 1;
  const far = Math.hypot(x, y, z);
  const steps = far < 150 ? 4 : 6;
  let fog = 0;
  for (let i = 0.5; i < steps; i++) {
    const u = i / steps;
    fog += (cloudAt(a.x + x * k * u, a.y + y * u, a.z + z * k * u) * (0.16 + 0.84 * smooth(30, 480, (1 - u) * far)) * far) / steps;
  }
  return Math.exp(-FOG * fog);
}
/** How deep in a cloud the camera of a planned shot stands halfway through it, 0..1. */
export function inCloud(w, p) {
  if (!w.cloudAt) return 0;
  const half = 0.5 * Math.min(p.sec, 8);
  const { pos } = w.at(p.from + half);
  const { off } = stand(p, w.at(p.from + half), half, w.k, A);
  return w.cloudAt(pos.x + off.x * w.k, pos.y + off.y, pos.z + off.z * w.k);
}

/**
 * Nothing stands between the camera and the aircraft, no wall, no hill and no cloud, and the camera is not buried. A
 * generator that stops at every question to the ground (about 20 us each), so that a live flight can spread them over
 * its frames.
 */
export function* clear(w, p) {
  if (p.shot.hold === 'mount') return true;
  const { around, k } = w;
  const sec = Math.min(p.sec, 8);
  for (const f of MOMENTS) {
    const m = w.at(p.from + f * sec);
    const { off } = stand(p, m, f * sec, k, A);
    const { x, y, z } = off;
    const at = m.pos.clone();
    // An aircraft in a cloud is filmed from close, and may come out of the grey half a second before it passes.
    if (!(w.fog && p.pass && p.from + f * sec < p.pass - 0.5) && through(w, at, off) < (w.fog ? 0.35 : 0.9)) return false;
    if (p.sails && p.shot.id !== 'island') continue; // these places are chosen free
    const low = Math.min(y, 0) + m.agl;
    if (low > 700) continue;
    const buried = (u, room) => at.y + y * u < (around.groundAt(at.x + x * k * u, at.z + z * k * u) ?? -Infinity) + room;
    if (p.shot.hold === 'ride') {
      if (buried(1, 4)) return false;
      yield;
    }
    for (const u of Math.hypot(x, z) > 200 ? [0.25, 0.55, 0.8] : [0.5]) {
      if (buried(u, 3)) return false;
      yield;
    }
    if (w.freeLine(spot.set(at.x + x * k, at.y + y, at.z + z * k), at, p.from + f * sec) < 1) return false;
    yield;
  }
  return true;
}
