import { Euler, Quaternion, Vector3 } from 'three';
import { cockpitFrame, inBand } from '../../cockpit/scene-pass.js';
import { MOVER, addStage, setMover } from '../../image/api.js';
import { frameData } from '../../image/frame-block.js';
import { asPicture } from '../../pace/when-linked.js';
import { workshop } from '../../pace/workshop.js';
import { getTrueScaleK } from '../../../true-scale.js';
import { createSurroundings } from '../../flight/surroundings.js';
import { DEG, lag, slew, smooth } from '../calc.js';
import { createCloth, draw } from './cloth.js';
import { createCaster } from './caster.js';
import { createContact } from './contact.js';
import { bringCrinkle } from './crinkle.js';
import { dyesOf, rampOf } from './dyes.js';
import { createLens } from './lens.js';
import { onTheLand } from './lies.js';
import { createLight } from './light.js';
import { LETS_GO, STANDS } from './pattern.js';
import { createSelf } from './self.js';
import { openTexturePack } from '../../texture-pack.js';

/**
 * What one sees of oneself out of the aircraft: the wing over one (cloth.js) and one's own body (self.js). It reads runtime.foot and the paint of the aircraft. In the air it is drawn through
 * the door of the cockpit (cockpit/scene-pass.js): its own lens, its own slice of depth, the world's picture stays as it is. Once it lies on the ground it is a
 * thing of the world like any other, and a house may stand before it. The lines come last, on the finished picture.
 */
const URL_ = '/finish/foot/canopy.bin', BODY = '/finish/foot/body.bin', PAINT = '/finish/foot/body-skin/pack.json', AGAIN = 8; // s after which a file that did not come is asked for once more
const EYE = new Vector3(0, 0.20, -0.115); // the eyes of one who looks ahead, from the shoulders (EYE in ../eye.js)
const HOUSE = [{ r: 0.86, g: 0.86, b: 0.83 }, { r: 0.020, g: 0.085, b: 0.270 }, { r: 0.86, g: 0.33, b: 0.03 }, { r: 0.5, g: 0.5, b: 0.5 }]; // paint of whoever wears none we know
const LEFT = [110, 150]; // m from it the wing one has left behind begins to go, and is gone: 230 pixels of 5120 are nothing one misses
const FADES = { in: 0.5, out: 0.35 }; // s: a wing whose file came too late for its beginning, and one that is let go in the air
const HIGHEST = 88 * DEG, BEHIND = 92 * DEG; // so far up one can look; while it opens the wind draws the cloth behind the head: farther than this it is not let go, or nobody would see it open
const SHADE = { below: 250, reach: 300, every: 1 / 6, eases: 7 }; // m over the ground from which on houses may stand before the sun; how far one looks toward it (m), how often (s), and how fast the light goes (1/s)
const HANGS = [2.8, 3.8], STANDS_UP = [1.9, 3.1]; // s of the opening: from here on the wing pulls one along, before that the film knows which way it is drawn; and it takes the sky from over one

const load = (kind, url) => workshop.kind(kind, { once: true, open: () => new Worker(new URL('./wing.hand.js', import.meta.url), { type: 'module' }) }).ask(kind, kind, { url: new URL(url, globalThis.location.href).href });
const euler = new Euler();

export function createKit({ gl, runtime }) {
  const lens = createLens(gl.capabilities.reversedDepthBuffer), turn = new Quaternion(), level = new Quaternion(), hangs = new Vector3(), from = new Vector3(), went = new Vector3(), v = new Vector3(), thrown = { x: 0, y: 0, z: 0 };
  const cloth = createCloth(), self = createSelf({ gl, runtime }), shadow = createCaster({ gl, runtime, body: self.body, cloth }), contact = createContact({ gl, runtime }), light = createLight(cloth.u), state = { film: 0, way: 0, left: 0, right: 0, front: 0, down: -1 };
  const lies = onTheLand();
  let place = null; // of the wing: null packed, 'air' over one, 'ground' where one has landed, 'gone' let go in the air
  let there = 0, shown = 0; // 0..1 of it: by itself, and with how far away it is
  let warm = false, worn = -1, seer = null, eye = null, dead = false, seconds = 0, count = 0, asked = false, rests = 0;
  const around = createSurroundings({ runtime, engine: runtime.engine, flight: runtime.flight }), sun = { asks: 0, free: 1, seen: 1, a: new Vector3(), b: new Vector3() };
  const share = { ready: false, wing: false, gaze: HIGHEST }; // runtime.foot.kit: the throw waits while the wing is false; null: it cannot come. gaze: where the cloth is, rad over the horizon ahead, for eyes that nobody turns
  const lamp = { x: 0, y: 0, z: -1, lit: 0 }; // runtime.foot.lamp: where the one on the helmet shines, scene axes, and how brightly, 0..1

  function bring() {
    asked = true;
    Promise.all([load('wing', URL_), bringCrinkle().catch((error) => { console.error('[foot]', error); return null; })]).then(([file, crinkle]) => { if (!dead) { cloth.fill(file, crinkle); share.wing = false; } else crinkle?.dispose(); })
      .catch((error) => { console.error('[foot]', error); asked = false; rests = AGAIN; share.wing = null; });
  }
  bring();
  // The body comes for itself: without it one is as invisible as before, and nobody waits.
  Promise.all([load('body', BODY), openTexturePack(PAINT, gl, { whole: true }).then(async (pack) => { await pack.request([0]); return pack.maps; })]).then(([mesh, maps]) => { if (!dead) { self.body.fill(mesh, maps.lean[0], maps.skin[0]); share.ready = true; } }).catch((error) => console.error('[foot]', error));

  /** The dyes of the wing are the paint of the aircraft one left. */
  function wear() {
    const paints = runtime.flight?.aircraftVisual?.paints?.() ?? HOUSE;
    let key = 0;
    for (let i = 0; i < 4; i++) key = 7 * key + paints[i].r + 2 * paints[i].g + 3 * paints[i].b;
    if (key !== worn) { worn = key; const ramp = rampOf(dyesOf(paints.slice(0, 4).map((c) => [c.r, c.g, c.b]))); light.dyed(ramp); self.light.dyed(ramp); }
  }
  /** The share of the sun that reaches the wing, past clouds and between houses. */
  function sunny(foot, dt) {
    const { a, b } = sun, { sunDir: d } = frameData, k = getTrueScaleK();
    if ((sun.asks -= dt) <= 0) {
      sun.asks = SHADE.every; a.copy(foot.pos).y += 2; b.set(a.x + d[0] * SHADE.reach * k, a.y + d[1] * SHADE.reach, a.z + d[2] * SHADE.reach * k);
      sun.free = foot.agl > SHADE.below || d[1] < 0.02 || around.freeLine(a, b) >= 1 ? 1 : 0;
    }
    sun.seen = lag(sun.seen, sun.free, SHADE.eases, dt);
    return sun.seen * (runtime.sky?.air?.sunEye ?? 1);
  }
  /** m, true, from a camera to a place. */
  const far = (camera, p) => { const { anchor } = runtime.origin, k = getTrueScaleK(); return Math.hypot((camera.position.x + anchor.x - p.x) / k, camera.position.y - p.y, (camera.position.z + anchor.z - p.z) / k); };
  /** One's own eyes, not those of a camera that looks at one. Then how far a blow has thrown them, else null. */
  const own = (camera) => {
    const { foot } = runtime, { x = 0, z = 0, heading = 0 } = foot.jolt ?? {};
    if (far(camera, foot.eye) >= 0.5) return null;
    thrown.x = x * Math.cos(heading) - z * Math.sin(heading) + self.lean.x; thrown.y = self.lean.y; thrown.z = x * Math.sin(heading) + z * Math.cos(heading) + self.lean.z;
    return thrown;
  };

  /** Where the wing is in this picture, and how much there is of it. */
  function follow(foot, camera, dt) {
    const thrown_ = foot.events?.some((e) => e.type === 'throw'); // whoever is there when it is thrown has all of it; one who comes later sees it come up
    if (thrown_ || (place !== 'air' && (foot.mode === 'open' || foot.mode === 'canopy'))) { place = 'air'; state.down = -1; there = warm && thrown_ ? 1 : 0; cloth.pose?.cut(); }
    for (const e of foot.events ?? []) {
      if (e.type === 'touch') { place = 'ground'; state.down = 0; hangs.set(e.x, e.y + STANDS, e.z); from.copy(foot.pos); level.setFromEuler(euler.set(0, -foot.yaw, 0, 'YXZ')); }
    }
    if (place === 'air' && (foot.mode === 'rise' || foot.mode === 'fall')) place = 'gone'; // called up, or he has cut it away
    if (place === 'air') { hangs.copy(foot.pos); went.copy(foot.vel ?? went); went.x *= getTrueScaleK(); went.z *= getTrueScaleK(); }
    if (place === 'gone') hangs.addScaledVector(went, dt);
    if (place === 'ground') { // as long as it pulls it goes along with him who runs it out, then it stays where it is
      hangs.addScaledVector(v.subVectors(foot.pos, from), 1 - smooth(LETS_GO - 0.45, LETS_GO, state.down)); from.copy(foot.pos);
      state.down += dt; turn.slerp(level, 1 - Math.exp(-6 * dt));
      hangs.y = lies(hangs.y, state.down > LETS_GO && !foot.touchdown?.roof ? foot.land?.(hangs.x, hangs.z) ?? null : null);
    }
    there = slew(there, warm && place !== 'gone' ? 1 : 0, dt / (place === 'gone' ? FADES.out : FADES.in));
    if (place === 'gone' && there === 0) place = null;
    shown = !place || !warm ? 0 : there * (place === 'ground' ? 1 - smooth(...LEFT, far(camera, hangs)) : 1);
  }
  self.own = own;
  const see = (camera, inWorld) => lens.see(camera, runtime.origin.anchor, getTrueScaleK(), hangs, turn, place === 'air' ? own(camera) : null, inWorld);
  /** Everybody else's camera sees it in the world, and one's own eyes too once it lies there. */
  const inWorld = () => !!eye && (place !== 'air' || !own(eye));

  const stages = [
    addStage({ name: 'foot contact', order: 310, run({ target }) { if (self.rooted && self.shown > 0) contact.run(target, seer, self.feet, getTrueScaleK(), self.shown); } }),
    addStage({ name: 'foot cloth', order: 320, run({ target }) { if (!eye || !inWorld()) return; see(eye, true); aim(cloth.u, false); draw(gl, cloth.color, target); } }),
    addStage({ name: 'foot lines', order: 760, run({ target }) {
      if (!eye) return;
      const band = !inWorld(), { own: u } = cloth; see(eye, !band);
      u.uViewProj.value.copy(lens.viewProj); cloth.u.uEye.value.copy(lens.eye); u.uPx.value = u.uWide.value = frameData.flags[1];
      if (band) inBand(gl, () => draw(gl, cloth.lines, target)); else draw(gl, cloth.lines, target);
    } }),
  ];
  function aim(u, band) {
    u.uViewProj.value.copy(lens.viewProj); u.uEye.value.copy(lens.eye); u.uGone.value.set(1 - shown, 5.588238 * (count % 64), band ? 1 : 0);
    u.uPx.value = frameData.flags[1] * frameData.flags[2];
  }

  /** The wing in this picture: its nodes, and how it is turned. */
  function posed(foot) {
    const c = foot.canopy, { pose } = cloth;
    if (place === 'air' || place === 'gone') Object.assign(state, { film: c.film, way: c.way, left: c.left, right: c.right, front: c.front });
    if (shown > 0) pose.step(state); else pose?.cut();
    if (place === 'air') { // up its lines: turned to where it flies, over to the side it banks to, ahead of one where it pulls one along
      const m = shown > 0 ? pose.middle() : null, pulls = smooth(...HANGS, c.film), late = m ? Math.max(0, Math.atan2(m.y - EYE.y, EYE.z - m.z) - BEHIND) * (1 - pulls) : 0;
      turn.setFromEuler(euler.set(-c.nod * pulls - late, -foot.yaw, -c.bank, 'YXZ'));
      if (m) { v.set(m.x, m.y, m.z).applyQuaternion(turn).sub(EYE); share.gaze = Math.min(HIGHEST, Math.atan2(v.y, v.x * Math.sin(foot.yaw) - v.z * Math.cos(foot.yaw))); }
    }
  }
  /** And its light, once the hands are where they are: the brake lines end in them. sun: how much of it gets here. */
  function hung(camera, dt, sun_) {
    if (shown <= 0) return;
    const { u, pose } = cloth; pose.ties(self.cords, state, self.hang); u.uNodes.value.needsUpdate = true;
    seconds = (seconds + dt) % 600; u.uTime.value = seconds; u.uBag.value = 0.06 - 0.048 * smooth(0.9, 1.3, state.film); u.uLimp.value = smooth(1.4, 3.2, state.down);
    eye = camera; see(camera, false);
    lamp.lit = Math.max(lamp.lit, light.update(turn, sun_, lens.look, smooth(...STANDS_UP, state.film) * (state.down < 0 ? 1 : 1 - smooth(0.2, 1.2, state.down)), dt) ?? 0);
  }

  /** What throws a shadow of him and of what he hangs under, for light/sun-rig.js. */
  const sheds = { x: 0, y: 0, z: 0, turn, middle: null, lies: false };
  function casts(foot) {
    const { anchor } = runtime.origin, has = shown > 0 && place !== 'gone' && !!cloth.pose; if (has) Object.assign(sheds, { x: hangs.x - anchor.x, y: hangs.y, z: hangs.z - anchor.z, middle: cloth.pose.middle(), lies: state.down > 3 });
    return shadow.update({ him: self.place, wing: has ? sheds : null, agl: foot.agl, shown: self.shown, count });
  }

  const kit = {
    outside: true, share, self,
    get wing() { return cloth.pose ? cloth : null; }, get light() { return light; }, get place() { return place; }, get shown() { return shown; }, turned: turn, hangs, // for the stand (scripts/finish/kit-stand.cjs) and the checks
    /** Has everything linked that he wears and that throws his shadow? Asked while he still sits: then the next part of the way out comes (mounts.jsx). */
    ahead: () => warm && self.warm && shadow.ahead(),
    /** Once a picture, after the eye and the sky, before anything is drawn. */
    update(camera, delta) {
      const { foot } = runtime, dt = foot?.dt ?? delta; // foot.dt: 0 while the game rests
      seer = camera; eye = null; count++;
      if (foot && foot.kit !== share) { foot.kit = share; foot.lamp = lamp; }
      if (!asked && foot?.on && (rests -= delta) <= 0) bring();
      if (!warm && cloth.linked(gl) && cloth.pose) {
        for (const s of [cloth.depth, cloth.color, cloth.lines]) draw(gl, s, asPicture()); // its buffers go to the card now, not at the throw
        warm = share.wing = true;
      }
      lamp.lit = 0;
      if (!foot?.on) { if (cockpitFrame.current === kit) cockpitFrame.current = null; place = null; state.down = -1; self.rests(); return; }
      cockpitFrame.current = kit;
      wear(); follow(foot, camera, dt);
      const free = sunny(foot, dt); posed(foot); lamp.lit = self.update(camera, dt, { own: own(camera), wing: turn, down: state.down, open: place === 'air' ? shown * smooth(...STANDS_UP, foot.canopy.film) : 0, sun: free }); hung(camera, dt, free); foot.caster = casts(foot); // the hands first: the brake lines end in them
      if (lamp.lit > 0) { const e = camera.matrixWorld.elements, l = 1 / Math.hypot(e[8] / getTrueScaleK(), e[9], e[10] / getTrueScaleK()); lamp.x = (-e[8] / getTrueScaleK()) * l; lamp.y = -e[9] * l; lamp.z = (-e[10] / getTrueScaleK()) * l; }
    },
    depth(_, target) {
      if (eye && !inWorld()) { see(eye, false); aim(cloth.u, true); setMover(MOVER.COCKPIT, lens.world, lens.forMover); inBand(gl, () => draw(gl, cloth.depth, target)); }
      self.depth(target);
    },
    color(_, target) { if (eye && !inWorld()) inBand(gl, () => draw(gl, cloth.color, target)); self.color(target); },
    dispose() { dead = true; for (const off of stages) off(); if (cockpitFrame.current === kit) cockpitFrame.current = null; if (runtime.foot?.kit === share) delete runtime.foot.kit; if (runtime.foot) runtime.foot.caster = null; shadow.dispose(); contact.dispose(); cloth.dispose(); self.dispose(); },
  };
  return kit;
}
