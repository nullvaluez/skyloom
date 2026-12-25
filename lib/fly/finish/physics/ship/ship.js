import { Group, Matrix4, Mesh, Vector3 } from 'three';
import { trueHorizontalK } from '../../../true-scale.js';
import { openTexturePack } from '../../texture-pack.js';
import { CARRIER } from '../deck.js';
import { assemble, floats, openShip } from './file.js';
import { shipLamps } from './lamps.js';
import { shipMaterial, shipShadow, shipUniforms } from './material.js';
import { PART, SHIELD } from './plan.js';
import { shipSteam } from './steam.js';
import { shipThreads } from './threads.js';
import { shipWake } from './wake.js';

const NEAR = 900; // m from which the finest shape is drawn, and the middle one
const FAR = 4200;
const SLACK = 1.1;
const FADE = 0.6; // s one level takes over from the other
const SHOWN = 28000; // m
const LAMP = [1, 0.6, 0.25]; // sodium
const HALL = [1, 0.79, 0.5];
const AFT = [0, 13]; // m/s of wind over the deck

const lag = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
const turn = new Matrix4();
const move = new Matrix4();
const stretch = new Matrix4();
const hinge = new Vector3();

/** What one sees of the ship that deck.js moves: its body with the jets on it, its rails and wires, its lamps, its wake. */
export function createShip({ gl, parent, runtime }) {
  const uniforms = { ...shipUniforms(), uRows: { value: 1440 } };
  const group = new Group();
  const wake = shipWake();
  group.name = 'ship'; group.matrixAutoUpdate = false; group.visible = false;
  parent.add(group, wake.mesh);
  const s = { alive: true, solid: null, threads: null, lamps: null, sheets: false, job: null, ranges: null, level: 2, from: -1, t: 1, seen: 0, spin: 0, shields: [0, 0], shuttles: [0, 0], ball: 0, cut: 0 };
  const caster = { center: new Vector3(), radius: 0, meshes: [] };

  (async () => {
    const [file, pack, paint] = await Promise.all([openShip(), openTexturePack('/finish/physics/ship/pack.json', gl), openTexturePack('/finish/physics/paint/pack.json', gl)]);
    if (!s.alive) return;
    for (const [name, map] of [['uWear', 'wear'], ['uGrit', 'grit'], ['uSteel', 'steel'], ['uJets', 'jets']]) uniforms[name].value = pack.maps[map][0];
    uniforms.uPaint.value = paint.maps.paint;
    s.job = assemble(file, gl.getContext()); s.file = file;
    await Promise.all([pack.request(), paint.request()]);
    s.sheets = true;
  })().catch((error) => { s.failed = true; console.warn('[ship]', error); });

  /** Builds for a few milliseconds a frame until the body stands. */
  function build(ms) {
    for (const t0 = performance.now(); performance.now() - t0 < ms;) {
      const { done, value } = s.job.next();
      if (!done) continue;
      s.job = null;
      const solid = s.solid = new Mesh(value.geometry, shipMaterial(uniforms));
      s.ranges = value.ranges;
      solid.name = 'ship-solid'; solid.customDepthMaterial = shipShadow(uniforms); solid.castShadow = solid.receiveShadow = true; solid.matrixAutoUpdate = false;
      solid.userData.flySunLimit = 0; // it moves: never in the maps that are kept, always in the one that is drawn every frame (light/sun-rig.js)
      s.threads = shipThreads(floats(s.file, s.file.head.lines, 8), uniforms); s.lamps = shipLamps(floats(s.file, s.file.head.lamps, 8), uniforms); s.steam = shipSteam(uniforms);
      s.file = null;
      group.add(solid, s.threads.mesh, s.lamps.mesh, s.steam.mesh);
      caster.meshes = [solid];
      level();
      return;
    }
  }
  /** The index holds the three levels one after the other: draw the one in use, and its neighbour while one takes over. */
  function level() {
    const both = s.t < 1 ? [s.level, s.from] : [s.level], first = Math.min(...both.map((l) => s.ranges[l][0])), last = Math.max(...both.map((l) => s.ranges[l][0] + s.ranges[l][1]));
    s.solid.geometry.setDrawRange(first, last - first);
  }
  function moving(dt) {
    const { value: part } = uniforms.uPart;
    s.spin += dt;
    for (const [n, x, z, rate] of [[PART.radar, 30.2, 49.7, 0.78], [PART.scanner, 30.2, 23.2, 2.6]]) part[n].makeTranslation(x, 0, z).multiply(turn.makeRotationY(-s.spin * rate)).multiply(move.makeTranslation(-x, 0, -z));
    part[PART.ready].makeScale(s.firing ? 0 : 1, s.firing ? 0 : 1, s.firing ? 0 : 1); part[PART.fires].makeScale(s.firing ? 1 : 0, s.firing ? 1 : 0, s.firing ? 1 : 0);
    CARRIER.cats.forEach((cat, i) => {
      const sin = Math.sin(cat.turn), cos = Math.cos(cat.turn);
      hinge.set(cos, 0, -sin); // across the catapult
      const n = [PART.shieldA, PART.shieldB][i], x = cat.x + sin * SHIELD.back, z = cat.z + cos * SHIELD.back;
      part[n].makeTranslation(x, 0, z).multiply(turn.makeRotationAxis(hinge, -s.shields[i] * SHIELD.up)).multiply(move.makeTranslation(-x, 0, -z));
      part[[PART.shuttleA, PART.shuttleB][i]].makeTranslation(-sin * s.shuttles[i], 0, -cos * s.shuttles[i]);
    });
  }

  const ship = {
    group, uniforms, caster: null,
    /** Everything stands: body, sheets. */
    get ready() { return s.failed === true || (!!s.solid && s.sheets); },
    get seen() { return s.seen; },
    /** eye: scene units, absolute. night 0..1. wet 0..1. rows: height of the picture, px. show: { shields: [0..1, 0..1], shuttles: [m, m], firing, shot: catapult or -1, air: wind over the deck, ball: deg, cut, wire, hook } */
    update(dt, { deck, eye, night, wet = 0, rows = 1440, show = {} }) {
      if (s.job) build(runtime.worldLoading ? 12 : 2);
      ship.caster = null;
      const k = deck ? trueHorizontalK(deck.k) : 1, metres = deck ? Math.hypot((eye.x - deck.pos.x) / deck.k, eye.y - deck.pos.y, (eye.z - deck.pos.z) / deck.k) : Infinity;
      const there = !!deck && !!s.solid && s.sheets && metres < SHOWN;
      group.visible = there;
      wake.mesh.visible = false;
      if (!there) { s.seen = 0; return; }
      s.seen = Math.min(1, s.seen + dt / 0.8);
      group.matrix.makeTranslation(deck.pos).multiply(stretch.makeScale(k, 1, k)).multiply(turn.makeRotationFromQuaternion(deck.q));
      group.matrixWorldNeedsUpdate = true;

      if (s.t < 1) { s.t = Math.min(1, s.t + dt / FADE); if (s.t === 1) level(); }
      else {
        const want = metres < NEAR * (s.level === 0 ? SLACK : 1) ? 0 : metres < FAR * (s.level === 2 ? 1 / SLACK : 1) ? 1 : 2;
        if (want !== s.level) { s.from = s.level; s.level += Math.sign(want - s.level); s.t = s.seen < 1 ? 1 : 0; level(); }
      }
      const shown = [0, 0, 0];
      shown[s.level] = s.t < 1 ? Math.max(s.t, 0.001) : s.seen;
      if (s.t < 1) shown[s.from] = -Math.max(s.t, 0.001);
      uniforms.uShow.value.fromArray(shown);

      const { shields = [0, 0], shuttles = [0, 0], firing = false, ball = null, cut = 0, wire = 0, hook, shank } = show;
      s.firing = firing;
      for (const i of [0, 1]) { s.shields[i] += Math.max(-dt / 5, Math.min(dt / 4, shields[i] - s.shields[i])); s.shuttles[i] = shuttles[i]; }
      moving(dt);
      s.ball = lag(s.ball, ball == null ? 0 : Math.max(-1, Math.min(1, ball / 0.75)), 9, dt);
      s.lamps.lens.set(s.ball, cut, 1, 0);
      s.threads.update(wire, hook, shank);
      s.steam.update(dt, shuttles, show.shot ?? -1, show.air ?? AFT, metres < 1500);

      const { uWeather, uLamp, uHall, uRows } = uniforms;
      uWeather.value.set(night, wet, (uWeather.value.z + dt) % 3600, 0); uRows.value = rows;
      uLamp.value.fromArray(LAMP).multiplyScalar(4.4 * night); uHall.value.fromArray(HALL).multiplyScalar(4 * (0.55 + 0.45 * night));
      wake.update(deck, k, s.seen * Math.min(1, Math.max(0, (SHOWN - metres) / 5000)), night);
      if (metres < 6000) { caster.center.copy(deck.pos); caster.radius = 186 * k; ship.caster = caster; }
    },
    dispose() {
      s.alive = false;
      group.removeFromParent(); wake.mesh.removeFromParent(); wake.dispose();
      s.threads?.dispose(); s.lamps?.dispose(); s.steam?.dispose();
      if (s.solid) { s.solid.geometry.dispose(); s.solid.material.dispose(); s.solid.customDepthMaterial.dispose(); }
    },
  };
  return ship;
}
