import { Matrix4, Object3D, Vector4 } from 'three';
import { drawnPoint } from '../../airport-watch-runtime.js';
import { star } from './star.js';

/**
 * Rigid bodies that do not stand still in the world. Their pixels carry the
 * body's number in the scene's alpha, and the rebuild looks for last frame's
 * colour where the body was, not where the ground was.
 */
export const MOVER = Object.freeze({ PLAYER: 1, COCKPIT: 2 });
const COUNT = 16, TAGS = 8; // from 8 on: traffic, known by its place
const slots = Array.from({ length: COUNT }, (_, id) => ({ used: id > 0 && id < 3, live: false, was: false, world: new Matrix4(), opts: null, now: new Matrix4(), prev: new Matrix4(), p: new Matrix4(), prevP: new Matrix4() }));
/** previous clip = clip[id] * (ndc.xy, depth, 1) */
export const moverClip = Array.from({ length: COUNT }, () => new Matrix4());

export function allocMover() {
  const id = slots.findIndex((s, i) => i > 2 && i < TAGS && !s.used);
  if (id < 0) return 0; // none free: 0 is the world, its pixels then only lose their history
  slots[id].used = true;
  return id;
}
export function freeMover(id) { if (id > 2) { slots[id].used = slots[id].live = slots[id].was = false; } }

/**
 * Its pose this frame, a scene matrix, after the last thing that moves it.
 * opts.view and opts.projection: for a body drawn through a camera of its own;
 * opts.depthRange [near end, far end]: when it has a slice of the depth buffer to itself.
 */
export function setMover(id, matrixWorld, opts = null) {
  const s = slots[id];
  if (!s || id < 1) return;
  s.world.copy(matrixWorld); s.opts = opts; s.live = true;
}

/** Give every opaque material under `root` the body's number. Safe to call again after a model change. */
export function tagMover(root, id) {
  root?.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || m.transparent || m.defines?.FLY_MOVER === id) continue;
      m.defines = { ...m.defines, FLY_MOVER: id };
      m.needsUpdate = true;
    }
  });
}

/** Traffic needs no number in its paint: what lies inside a sphere round its place, and above the ground it stands on, moves with it. */
export const bodies = Array.from({ length: COUNT - TAGS }, () => new Vector4()); // place from the eye, radius squared
export const floors = new Float32Array(COUNT - TAGS);
const names = bodies.map(() => null), pose = new Object3D(), largest = [];
const MIN_PX = 14;
let starred = null; // who had the star's number in the last picture
function stand(id, t, flightPos, anchor) {
  drawnPoint(t, flightPos, pose.position);
  pose.position.x -= anchor.x; pose.position.z -= anchor.z;
  pose.rotation.set(0, -t.yaw, t.flags & 1 ? 0 : -t.bank, 'YXZ');
  pose.updateMatrix();
  setMover(id, pose.matrix);
}
/** The largest few on the screen, each keeping its slot while it stays among them. Returns how many slots to look at. The star has its number in its paint. */
export function followTraffic(items, flightPos, camera, anchor, k) {
  largest.length = 0;
  let own = null;
  for (const t of items ?? []) {
    if (!t.livingDetailed || !(t.opacity > 0.05)) continue;
    if (star.id && t.hex === star.hex) own = t; else if (t.fleetPx > MIN_PX) largest.push(t);
  }
  if (star.id && starred !== star.hex) { slots[star.id].was = false; starred = star.hex; }
  if (own) stand(star.id, own, flightPos, anchor);
  if (star.hex) star.id ||= allocMover();
  if (largest.length > names.length) largest.sort((a, b) => b.fleetPx - a.fleetPx).length = names.length;
  let count = 0;
  names.forEach((hex, i) => { bodies[i].w = 0; if (hex && !largest.some((t) => t.hex === hex)) names[i] = null; });
  for (const t of largest) {
    let i = names.indexOf(t.hex);
    if (i < 0) { i = names.indexOf(null); names[i] = t.hex; slots[TAGS + i].was = false; }
    stand(TAGS + i, t, flightPos, anchor);
    const r = (0.65 * (t.fleetType?.spec?.length ?? 40) * (t.scaleK ?? 1) + 3) * k;
    bodies[i].set(pose.position.x - camera.position.x, pose.position.y - camera.position.y, pose.position.z - camera.position.z, r * r);
    floors[i] = t.fleet?.groundY != null ? t.fleet.groundY + 0.4 - camera.position.y : -1e9;
    count = Math.max(count, i + 1);
  }
  return count;
}

const inverse = new Matrix4(), slice = new Matrix4();
/** Once a frame, before the rebuild. */
export function updateMovers(view, projection, cut) {
  slots.forEach((s, id) => {
    if (!s.live) { if (s.was) moverClip[id].identity(); s.was = false; return; }
    s.prev.copy(s.now); s.prevP.copy(s.p);
    s.now.multiplyMatrices(s.opts?.view ?? view, s.world); s.p.copy(s.opts?.projection ?? projection);
    if (!s.was || cut) { s.prev.copy(s.now); s.prevP.copy(s.p); }
    // P' W' W^-1 P^-1, all in doubles
    moverClip[id].copy(s.prevP).multiply(s.prev).multiply(inverse.copy(s.now).invert()).multiply(inverse.copy(s.p).invert());
    if (s.opts?.depthRange) {
      const [a, b] = s.opts.depthRange;
      moverClip[id].multiply(slice.set(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1 / (b - a), -a / (b - a), 0, 0, 0, 1));
    }
    s.was = true; s.live = false;
  });
}
