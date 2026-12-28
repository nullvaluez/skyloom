import { Matrix4 } from 'three';
import { steady } from './steady.js';

/**
 * Not everything has to be chosen anew in every picture.
 *
 * Which trees and houses stand in the picture is worked out sixty times a second, by every layer from the beginning, though the eye goes four metres
 * and a degree in that time. Here a layer chooses in every second picture (rarer out of the aircraft), some in the even ones and some in the odd, and
 * it chooses for a wider eye: for wherever this one can look until the next turn. How wide that is follows from how fast it is turning now. In every
 * picture it is asked whether the eye is still within what the choice was made for; if not, the layer chooses at once. So nothing that is in the
 * picture is ever missing from it: scripts/finish/verify-pace-turns.mjs.
 *
 * Behind the curtain and in the picture after a jump everybody chooses as before. What moves by itself is no choice: it goes on in every picture.
 */
const RAD = Math.PI / 180, SPARE = 1.6, LEAST = { a: 0.4 * RAD, m: 2 }, MOST = { a: 9 * RAD, m: 80 };

/** name: pictures from one choice to the next [in the seat, out of the aircraft in the air, on the ground], and in which of them. */
export const TURNS = { trees: [[2, 3, 4], 0], 'far homes': [[2, 3, 4], 1], 'sky table': [[2, 4, 4], 0], airports: [[1, 2, 3], 1], 'sea tiles': [[1, 2, 4], 0] };

/** Where the pilot is: 0 in the seat, 1 out of the aircraft in the air, 2 on the ground. foot: runtime.foot (finish/foot/). Nothing of his own rests: body, parachute, walk, house numbers. */
const GROUND = new Set(['touch', 'walk', 'out', 'in']);
export const whereIs = (foot) => (!steady.rest || !foot?.on ? 0 : GROUND.has(foot.mode) ? 2 : 1);

/** How far one eye is turned against another (radians) and has gone from it, in the eye's own space: there it holds for the game's camera as well, whose matrix is a turn times a stretch of the map (true-scale.js). was: of the older one. */
const _way = { turned: 0, gone: 0 };
function between(was, camera) {
  const i = was.inverse, m = camera.matrixWorld.elements, x = m[12] - was.x, y = m[13] - was.y, z = m[14] - was.z;
  const trace = i[0] * m[0] + i[3] * m[1] + i[6] * m[2] + i[1] * m[4] + i[4] * m[5] + i[7] * m[6] + i[2] * m[8] + i[5] * m[9] + i[8] * m[10];
  _way.turned = Math.acos(Math.min(1, Math.max(-1, (trace - 1) / 2))); _way.gone = Math.hypot(i[0] * x + i[3] * y + i[6] * z, i[1] * x + i[4] * y + i[7] * z, i[2] * x + i[5] * y + i[8] * z); return _way;
}
const eyeOf = () => ({ inverse: new Float64Array(9), x: 0, y: 0, z: 0, h: 0, v: 0 });
function keep(to, camera) { const e = camera.matrixWorldInverse.elements, m = camera.matrixWorld.elements, p = camera.projectionMatrix.elements; for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) to.inverse[c * 3 + r] = e[c * 4 + r]; to.x = m[12]; to.y = m[13]; to.z = m[14]; to.h = Math.atan(1 / p[0]); to.v = Math.atan(1 / p[5]); }

class Turns {
  constructor() { this.stats = { chose: 0, kept: 0, woken: 0 }; this.list = new Map(); this.picture = 0; this.all = true; this.where = 0; this.epoch = 0; this.eyes = []; this.at = { ...eyeOf(), picture: -1, camera: null, a: 0, m: 0 }; }

  /** Before anything of a picture. covered: nobody sees it; epoch: counts the jumps; where: 0 in the seat, 1 in the air without it, 2 on the ground. */
  begin(covered, epoch, where = 0) { this.picture++; this.all = covered || epoch !== this.epoch; this.epoch = epoch; this.where = where; }

  of(name) { let c = this.list.get(name); if (!c) { if (!TURNS[name]) throw new Error(`turns: nobody knows ${name}`); this.list.set(name, (c = new Choice(this, name))); } return c; }

  /** Where the eye is in this picture and how far it has gone since the last one. */
  look(camera) {
    const { at } = this; if (at.picture === this.picture && at.camera === camera) return at;
    if (at.camera === camera) { const { turned, gone } = between(at, camera); at.a = Math.min(MOST.a, LEAST.a + SPARE * turned); at.m = Math.min(MOST.m, LEAST.m + SPARE * gone); } else { at.a = LEAST.a; at.m = LEAST.m; }
    keep(at, camera); at.picture = this.picture; at.camera = camera; return at;
  }

  /** The camera as it stands, but for its matrices: they see `a` more on every side, and from so much farther back that what comes in from beside within `m` is seen as well. */
  eye(camera, a, m) {
    const kept = this.eyes.find((w) => w.picture === this.picture && w.from === camera && w.a === a && w.m === m); if (kept) return kept.eye;
    let w = this.eyes.find((q) => q.picture < this.picture - 1); if (!w) { w = { eye: { isCamera: true, isPerspectiveCamera: true, projectionMatrix: new Matrix4(), projectionMatrixInverse: new Matrix4(), matrixWorldInverse: new Matrix4(), updateMatrixWorld() {} } }; this.eyes.push(w); }
    Object.assign(w, { picture: this.picture, from: camera, a, m }); const { eye } = w, p = eye.projectionMatrix.copy(camera.projectionMatrix).elements, { h, v } = this.look(camera), x = Math.min(1.5, h + a / Math.cos(v)), y = Math.min(1.5, v + a / Math.cos(h));
    p[0] = 1 / Math.tan(x); p[5] = 1 / Math.tan(y); eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert(); eye.matrixWorldInverse.copy(camera.matrixWorldInverse); eye.matrixWorldInverse.elements[14] -= m / Math.sin(Math.min(x, y)); // seen from behind: everything lies so much farther
    for (const k of ['position', 'quaternion', 'matrixWorld', 'near', 'far', 'fov', 'aspect', 'layers', 'up', 'userData', 'reversedDepth']) eye[k] = camera[k];
    return eye;
  }
}

/** One layer's choice. eye: the camera to choose for; m: scene units by which it may stand elsewhere when the choice is used, to be added to every distance; dt: seconds since the last one. */
class Choice {
  constructor(turns, name) { [this.every, this.phase] = TURNS[name]; Object.assign(this, { turns, name, eye: null, m: 0, a: 0, dt: 0, sum: 0, made: -9, version: NaN, was: eyeOf() }); }
  /** Pictures from one to the next, as it stands. */
  get rate() { const { turns: T } = this; return steady.turns && !T.all ? this.every[T.where] : 1; }
  /** Is it its turn, whatever the eye does? */
  up(every) { const { picture } = this.turns; return every <= 1 || (picture + this.phase) % every === 0 || picture - this.made >= every; }
  take() { this.made = this.turns.picture; this.dt = this.sum; this.sum = 0; this.turns.stats.chose++; return true; }
  sit() { this.turns.stats.kept++; return false; }

  /** Must it be made for this picture? version: another number when what there is to choose from has changed so that the old choice is wrong. */
  due(camera, version = 0, dt = 0) {
    const { turns: T, rate } = this, up = this.up(rate); this.sum += dt; if (!up && version === this.version && this.holds(camera)) return this.sit();
    const at = T.look(camera), n = rate - 1; this.a = Math.min(MOST.a, at.a * n); this.m = Math.min(MOST.m, at.m * n); this.eye = n ? T.eye(camera, this.a, this.m) : camera; if (!up) T.stats.woken++;
    keep(this.was, camera); this.version = version; return this.take();
  }
  /** Can the eye of this picture see anything that eye could not? Any direction turns by no more than the whole turn; a wider picture is a turn as well. */
  holds(camera) {
    const { h, v } = this.turns.look(camera), { turned, gone } = between(this.was, camera);
    return turned + 1.2 * Math.max(0, h - this.was.h, v - this.was.v) <= this.a && gone <= this.m;
  }
  /** The same for what does not depend on the eye: its turn or not. Then `dt` is the time since the last one. */
  turn(dt = 0) {
    this.sum += dt; return this.up(this.rate) ? this.take() : this.sit();
  }
}

export const turns = new Turns();
export { Turns };
