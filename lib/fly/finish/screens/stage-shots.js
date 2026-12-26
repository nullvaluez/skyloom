/**
 * The shots the stage camera may take, as numbers: where the eye stands round the aircraft and where the
 * aircraft stands in the frame. Degrees and true metres. az: 0 behind, 90 its right side, 180 head on.
 * nx, ny: the aircraft in half heights from the centre of the screen, to the right and up.
 */
import { RAILS } from './still-way.js';

const RAD = Math.PI / 180;
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

/** Sideways place in half heights of a point `units` right of the left edge of the 16:9 centre. */
export const inBox = (units) => (units - 960) / 540;

/**
 * Words stand on the left third, so every shot keeps the aircraft right of the middle with its nose toward
 * the open side. A subject off the axis is seen further round than its azimuth says: keep the angles small.
 */
const TITLE = [
  { az: [-18], el: 9, fov: 40, fill: 0.46, nx: inBox(1330), ny: -0.34, faces: true, drift: 18 }, // off its tail; what the place is known for stands between the words and the aircraft
  { az: [-84], el: -3, fov: 32, fill: 0.56, nx: inBox(1340), ny: -0.1, lit: 118 }, // low beside it, sky behind, the sun over the eye's shoulder
  { az: [-24, -40], el: 27, fov: 44, fill: 0.42, nx: inBox(1310), ny: -0.06 }, // from above, the ground behind
];
export const TITLE_SHOT_SEC = RAILS.shotSec;
const DRIFT_DEG = 8;
const GAP_DEG = 0.5; // the middle of the gap lies this far left of the middle of the screen
const MAX_TURN = 65; // Fly now may come at any moment, and the place should not lie behind

/** Metres from the eye to the aircraft that make its larger side fill `fill` of the frame height. */
export function shotDistance({ spanM, lengthM }, fill, fovDeg) {
  return Math.max(spanM, lengthM * 0.72) / (2 * fill * Math.tan((fovDeg * RAD) / 2));
}

/**
 * How good an azimuth is for a shot: the sun 20 to 80 degrees off the view axis models the shape, and the
 * nose points across the frame toward its open side. sunDir is true frame or null at night.
 */
export function scoreAzimuth(azDeg, el, headingRad, sunDir) {
  const view = headingRad / RAD - azDeg; // compass direction the eye looks along
  let score = 0;
  if (sunDir && sunDir[1] > -0.05) {
    const s = Math.atan2(sunDir[0], -sunDir[2]) / RAD;
    const off = Math.acos(Math.cos(wrap(view - s) * RAD) * Math.cos((el + Math.asin(Math.min(1, sunDir[1])) / RAD) * RAD)) / RAD;
    score -= Math.max(0, 20 - off, (off - 80) * 0.5) / 20;
  }
  // The heading relative to the view: to the left is into the open.
  if (Math.sin(azDeg * RAD) > 0) score -= 0.6;
  return score;
}

/**
 * Title shot `i` for this heading and light: { az, el, fov, fill, nx, ny, drift, heading }. A shot with `lit`
 * turns the flight until the sun stands that many degrees off the view: the side we see is the bright one.
 * faceRad: the bearing of what the place is known for. A shot that `faces` it turns the flight until that
 * stands in the gap between the words and the aircraft, for as long as the shot lasts.
 * own: the shots of the place itself (dest.title.shots); what they leave out comes from the shots above.
 */
export function composeShot(i, headingRad, sunDir, faceRad = headingRad, own = null) {
  const shot = own?.[i % TITLE.length] ? { ...TITLE[i % TITLE.length], ...own[i % TITLE.length] } : TITLE[i % TITLE.length];
  if (shot.flies != null) { // a place's own seat (destinations.js): the eye looks at `face`, the aircraft flies its own way
    // Both are said of its first picture, the one the photograph shows; the rails turn on from there.
    const off = Math.atan(shot.nx * Math.tan((shot.fov * RAD) / 2)) / RAD, drift = shot.drift ?? DRIFT_DEG, sweep = (shot.turn ?? 1) * (RAILS.speed / RAILS.radiusM) * TITLE_SHOT_SEC;
    return { ...shot, az: wrap(shot.flies - (shot.face ?? faceRad / RAD) - GAP_DEG - off) + drift / 2, heading: shot.flies * RAD + sweep / 2, drift };
  }
  // The aircraft stands right of the picture's axis, so the eye looks that much left of it.
  let heading = shot.faces ? faceRad + (shot.az[0] + GAP_DEG) * RAD + Math.atan(shot.nx * Math.tan((shot.fov * RAD) / 2)) : headingRad;
  if (shot.lit && sunDir && sunDir[1] > -0.05) {
    const s = Math.atan2(sunDir[0], -sunDir[2]) / RAD;
    const turns = [1, -1].map((side) => wrap(s + side * shot.lit + shot.az[0] - headingRad / RAD));
    const turn = Math.abs(turns[0]) < Math.abs(turns[1]) ? turns[0] : turns[1];
    heading += Math.max(-MAX_TURN, Math.min(MAX_TURN, turn)) * RAD;
  }
  let az = shot.az[0];
  let best = -Infinity;
  shot.az.forEach((a, n) => {
    const s = scoreAzimuth(a, shot.el, headingRad, sunDir) - n * 0.05;
    if (s > best) { best = s; az = a; }
  });
  return { ...shot, az, heading, drift: (shot.drift ?? DRIFT_DEG) * (i % 2 ? -1 : 1) };
}
export const TITLE_SHOTS = TITLE.length;

/** The pause: round to the better lit side by 32 degrees. */
export function pauseShot(azNow, headingRad, sunDir) {
  let side = azNow >= 0 ? 1 : -1;
  if (sunDir && sunDir[1] > -0.05) {
    const sunAz = wrap(180 + (headingRad - Math.atan2(sunDir[0], -sunDir[2])) / RAD); // where an eye with the sun behind it stands
    side = Math.sign(wrap(sunAz - azNow)) || 1;
  }
  return { az: azNow + side * 32, el: 9, ny: -0.36 };
}

/** Where the paused aircraft stands and how large: the middle of what the words leave free. `panel` 0..1: the settings are open. */
export function pauseRoom(aspect, panel) {
  const wide = Math.min(1, Math.max(0, (aspect - 16 / 9) / (32 / 9 - 16 / 9)));
  const mix = (a, b, t) => a + (b - a) * t;
  const plain = [mix(1270, 1560, wide), mix(0.62, 0.74, wide)];
  const beside = [mix(1500, 1760, wide), mix(0.38, 0.62, wide)];
  return { nx: inBox(mix(plain[0], beside[0], panel)), fill: mix(plain[1], beside[1], panel) };
}
