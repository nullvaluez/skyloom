import { BufferGeometry, DepthTexture, GreaterEqualCompare, HalfFloatType, LessEqualCompare, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NearestFilter, OrthographicCamera, Scene, UnsignedIntType, Vector3, WebGLCubeRenderTarget, WebGLRenderTarget } from 'three';
import { compileSceneAsync } from '../../compile-scene-safe.js';
import { loadInterior } from './assets.js';
import { ATLAS } from './displays/atlas.js';
import { Batch } from './displays/batch.js';
import { Chart } from './displays/chart.js';
import { CALM, DECK as BRIGHT } from './displays/marks.js';
import { drawPages } from './displays/pages.js';
import { CanopyGlass } from './glass.js';
import { Hud } from './hud.js';
import { cabinLight, createCabinLight } from './light.js';
import { createInteriorMaterials, PARTS } from './material.js';
import { burn, card, createCard, createReach, createSwing, newness, reach, sway, wool } from './living.js';
import { createReadings, readAircraft } from './readings.js';
import { DEPTH_MIN, inBand } from './scene-pass.js';
import { frontOf, stepThrough, Through } from './through.js';
import { MOVER, jitterMatrix, picture, setMover } from '../image/api.js';
import { FINISH_SKY_CFG } from '../../finish-line.js';

/** How far the controls move, radians and metres: stick back and right (push: a wheel on a tube slides instead), wheel, throttle from idle to full, flap lever. */
const FIGHTER = { stick: [0.16, 0.18], push: 0, wheel: 0, throttle: [0.10, -0.10], slide: [0.075, -0.075], flap: 0 };
const DECK = { stick: [0.20, 0], push: 0, wheel: 1.1, throttle: [0.40, -0.38], slide: [0, 0], flap: 0.55 };
const WARBIRD = { stick: [0.22, 0.20], push: 0, wheel: 0, throttle: [0.55, -0.45], slide: [0, 0], flap: 0 };
const JET_DIALS = 'j-adi j-hsi j-speed j-height j-climb j-aoa j-mach j-g j-rpm j-rpm2 j-nozzle j-cabin j-radar j-air j-clock'.split(' ');
const CENTRE = { stick: [0.20, 0.20], push: 0, wheel: 0, throttle: [0.10, -0.10], slide: [0.075, -0.075], flap: 0 };
/** What each interior shows, and where its symbols stand: on a combiner (its corners in cabin metres) or in the helmet. chart: how far the moving map reaches, in ranges of the rose. plate: middle of the mirror on the bow and one over its radius. through: the helmet can look through the aircraft. calm: darker displays, for crews who look outside. */
const FIT = {
  vector: { calm: true, through: true, chart: 1.7, pages: ['pfd', 'nav', 'stby', 'ufc', 'dial0', 'dial1', 'dial2', 'dial3', 'dial4'], combiner: [[-0.138, -0.138, -0.85], [0.138, -0.138, -0.85], [0.160, 0.122, -0.768], [-0.160, 0.122, -0.768]] },
  f35: { calm: true, through: true, chart: 3.5, pages: ['pcd', 'stby'], helmet: true },
  talon: { lamp: [1, 0.30, 0.13], pages: [...JET_DIALS, 'crt'], move: CENTRE, combiner: [[-0.140, -0.128, -0.848], [0.140, -0.128, -0.848], [0.158, 0.126, -0.772], [-0.158, 0.126, -0.772]] },
  dart: { lamp: [1, 0.22, 0.10], pages: JET_DIALS.filter((n) => !/rpm2|aoa|radar/.test(n)), move: WARBIRD, combiner: [[-0.044, -0.066, -0.640], [0.044, -0.066, -0.640], [0.044, 0.048, -0.590], [-0.044, 0.048, -0.590]], sight: true, plate: [0, 0.114, -0.371, 3.3] },
  stratoliner: { chart: 1.7, pages: ['efis', 'mfd', 'eicas', 'mcp', 'isfd', 'cdu', 'watch'], move: DECK },
  leviathan: { chart: 1.7, pages: ['pfd', 'nav', 'eicas4', 'mcp4', 'stby', 'ufc', 'watch'], move: DECK },
  meridian: { chart: 1.7, pages: ['efis', 'mfd', 'eicas', 'mcp', 'isfd', 'cdu', 'watch'], move: DECK },
  c17: { calm: true, chart: 1.7, pages: ['pfd', 'nav', 'eicas4', 'mcp4', 'stby', 'ufc'], move: { ...DECK, stick: [0.18, 0.18], wheel: 0 }, combiner: [[-0.148, -0.118, -0.600], [0.148, -0.118, -0.600], [0.160, 0.120, -0.560], [-0.160, 0.120, -0.560]] },
  umbra: { calm: true, through: true, chart: 1.7, lamp: [0.26, 0.86, 0.44], pages: ['pfd', 'nav', 'eicas2', 'mcp4', 'stby', 'ufc'], move: { ...DECK, stick: [0.18, 0.18], wheel: 0 } },
  concorde: { pages: [...JET_DIALS.filter((n) => n !== 'j-radar'), 'mcp4', 'watch'], move: DECK },
  skylark: { chart: 2.4, lamp: [0.95, 0.80, 0.60], pages: ['g-pfd', 'g-mfd', 'isfd', 'dial3', 'watch'], move: { stick: [0, 0], push: 0.055, wheel: 1.1, throttle: [0, 0], slide: [0.075, 0], flap: 0.6 } },
  whisper: { chart: 2, pages: ['s-speed', 's-height', 's-vario', 's-load', 'oudie', 'watch'], move: { stick: [0.22, 0.24], push: 0, wheel: 0, throttle: [0, 0], slide: [0.10, -0.08], flap: 0 } },
  mustang: { lamp: [0.95, 0.62, 0.34], pages: ['w-speed', 'w-gyro', 'w-horizon', 'w-height', 'w-turn', 'w-climb', 'w-boost', 'w-rpm', 'w-clock', 'w-air', 'w-load', 'w-terrain', 'w-cabin'], move: WARBIRD, combiner: [[-0.040, -0.072, -0.598], [0.040, -0.072, -0.598], [0.040, 0.033, -0.552], [-0.040, 0.033, -0.552]], sight: true },
};
const NIGHT_LAMP = [0.70, 0.85, 0.74]; // colour of the flood lamps after dark; FIT lamp: red in the older jets, green in the Umbra
const WHEELS = ['wheel', 'wheel2'], BLADES = ['wiper', 'wiper2'];
const RAD = Math.PI / 180;
const NEAR = 0.05, FAR = 20, SHADOW = 2048, SHADOW_R = 1.2;
const MIRROR = 256, MIRROR_AT = new Vector3(0, -0.12, -0.36); // the cabin as its own glass and gloss see it: one face a frame
const FACES = [[1, 0, 0, 0, -1, 0], [-1, 0, 0, 0, -1, 0], [0, 1, 0, 0, 0, 1], [0, -1, 0, 0, 0, -1], [0, 0, 1, 0, -1, 0], [0, 0, -1, 0, -1, 0]];
const SHADOW_AT = new Vector3(0, -0.25, -0.35);
const one = new Vector3(1, 1, 1);
const m4 = new Matrix4();
const m5 = new Matrix4();
const FIXED = new Matrix4(); // the cabin does not move in its own axes, only the view of it does
const v = new Vector3();
const eye = new Vector3();
const up = new Vector3();

/** The cockpit's own lens: the game's field of view, but from 5 cm to 20 m. */
function projection(out, fovDeg, aspect, reversed) {
  const f = 1 / Math.tan((fovDeg * Math.PI) / 360);
  const d = FAR - NEAR;
  if (reversed) return out.set(f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, NEAR / d, (NEAR * FAR) / d, 0, 0, -1, 0);
  return out.set(f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, -(FAR + NEAR) / d, (-2 * FAR * NEAR) / d, 0, 0, -1, 0);
}

/** Cabin metres to clip space for the seat's eye and head. rest: where the eye is in the cabin while the head is still. */
export function cabinView(out, seat, aspect, reversed, rest = null) {
  m4.compose(rest ? eye.copy(seat.eyeShift).add(rest) : seat.eyeShift, seat.head, one).invert();
  return projection(out, seat.fovDeg, aspect, reversed).multiply(m4);
}

function holder(geometry, material, order = 0) {
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = order;
  return mesh;
}
const breathe = () => new Promise((resolve) => { requestAnimationFrame(resolve); });
const sceneOf = (...meshes) => { const s = new Scene(); s.matrixWorldAutoUpdate = false; s.add(...meshes); return s; };

/** One modelled cockpit: its light, displays, moving parts, HUD and draws. */
export class Interior {
  /** laps: milliseconds of every step, for review. */
  static async load(gl, name, signal, laps = {}) {
    let t = performance.now();
    const lap = (key) => { laps[key] = Math.round(performance.now() - t); t = performance.now(); };
    const file = await loadInterior(name, gl, laps);
    lap('files');
    if (signal.aborted) { file.field.dispose(); file.light.dispose(); return null; }
    const it = new Interior(gl, name, file);
    it.signal = signal;
    // Programs link and buffers arrive before the first frame from the seat, one scene a frame.
    const target = new WebGLRenderTarget(4, 4);
    try {
      await Promise.all(it.scenes.map((s) => compileSceneAsync(gl, s, it.camera, s, { signal })));
      lap('programs');
      await it.feed(gl, target, signal);
      lap('buffers');
      for (const s of it.scenes) {
        if (signal.aborted) break;
        if (s === it.colorScene) it.drawShadow(gl, one); // the depth picture must exist before a shader compares with it
        it.render(gl, s, target);
        await breathe();
      }
      lap('first draws');
    } finally { target.dispose(); }
    if (signal.aborted) { it.dispose(); return null; }
    it.canopy?.prepare(gl, signal);
    return it;
  }

  constructor(gl, name, { info, solid, labels, glass, canopy, caster, field, detail, light }) {
    this.fit = FIT[name];
    this.info = info;
    this.field = field;
    this.picture = light;
    this.reversed = gl.capabilities.reversedDepthBuffer;
    this.pages = new WebGLRenderTarget(ATLAS.width, ATLAS.height, { depthBuffer: false, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, anisotropy: 8 });
    const depth = new DepthTexture(SHADOW, SHADOW, UnsignedIntType);
    depth.compareFunction = this.reversed ? GreaterEqualCompare : LessEqualCompare;
    depth.minFilter = depth.magFilter = LinearFilter;
    this.shadow = new WebGLRenderTarget(SHADOW, SHADOW, { depthTexture: depth, minFilter: NearestFilter, magFilter: NearestFilter });
    this.materials = createInteriorMaterials(info, { font: field, pages: this.pages.texture, light: light.maps.light[0], detail }, this.fit.through);
    this.uniforms = this.materials.uniforms;
    this.mirror = new WebGLCubeRenderTarget(MIRROR, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
    this.uniforms.uCabin.value = this.mirror.texture;
    if (this.fit.plate) this.uniforms.uPlate.value.set(this.fit.plate);
    this.face = 0;
    this.uniforms.uShadow.value = depth;
    this.geometry = [solid, labels, glass, canopy, caster];
    this.colorScene = sceneOf(holder(solid, this.materials.solid), holder(labels, this.materials.labels, 1), holder(glass, this.materials.glass, 2));
    this.depthScene = sceneOf(holder(solid, this.materials.depth));
    this.shadowScene = sceneOf(holder(solid, this.materials.shadow), holder(caster, this.materials.shadow));
    this.mirrorScene = sceneOf(holder(solid, this.materials.mirror));
    const { open } = this.materials;
    this.through = open && new Through(solid, info, this.uniforms);
    this.openScenes = open && [sceneOf(holder(solid, open.solid), holder(labels, open.labels, 1), holder(glass, open.glass, 2)), sceneOf(holder(solid, open.depth))];
    this.camera = new OrthographicCamera();
    this.batch = new Batch(2400, field);
    this.chart = this.fit.chart ? new Chart() : null;
    if (this.chart) this.batch.uniforms.uMap.value = this.chart.target.texture;
    const blades = info.wiper && BLADES.flatMap((n) => ['at', 'x', 'y'].map((k) => new Vector3().fromArray(info.parts[n][k])));
    this.canopy = info.canopy ? new CanopyGlass(canopy, this.uniforms, info.wiper && { reach: info.wiper, stands: blades }) : null;
    this.hud = this.fit.combiner || this.fit.helmet ? new Hud(field, this.fit.combiner, this.fit.sight) : null;
    this.scenes = [this.shadowScene, this.colorScene, this.depthScene, this.mirrorScene, this.batch.scene, ...(this.chart ? [this.chart.scene] : []), ...(this.canopy ? [this.canopy.scenes[0]] : []), ...(this.hud ? [this.hud.scene, this.hud.batch.scene] : [])];
    this.light = createCabinLight();
    this.readings = createReadings();
    this.readings.look = this.fit.calm ? CALM : BRIGHT;
    this.names = Object.keys(info.parts);
    this.rest = new Vector3().fromArray(info.eye ?? [0, 0, 0]);
    this.swing = createSwing();
    this.hand = createReach();
    this.card = createCard();
    if (info.parts.far) this.uniforms.uPart.value[this.names.indexOf('far')].makeScale(0, 0, 0); // files from before AIRCRAFT's nose could be seen from the seat
    this.last = new Float32Array(16 * PARTS);
    this.seated = 0;
    this.moved = new Vector3(9, 9, 9);
    this.shadowDir = new Vector3();
    this.ease = { spool: 0, x: 0, y: 0, gear: 0, flap: 0, boards: 0 };
    this.view = new Matrix4();
    this.lens = { view: FIXED, projection: this.view, depthRange: [DEPTH_MIN, 1] };
  }

  /** Sends the buffers to the card one a frame: the first draw would send all thirteen megabytes at once. */
  async feed(gl, target, signal) {
    const { index, attributes } = this.geometry[0];
    const g = new BufferGeometry();
    const scene = sceneOf(holder(g, this.materials.depth));
    g.setDrawRange(0, 3);
    for (const a of [...Object.values(attributes), index]) {
      if (signal.aborted) break;
      if (a === index) { g.setAttribute('position', attributes.position); g.setIndex(index); } else g.setAttribute('position', a);
      this.render(gl, scene, target);
      await breathe();
    }
    g.deleteAttribute('position'); // or dispose would take the buffers along
    g.setIndex(null);
    g.dispose();
  }

  /** Turn a part about the x and y of its own frame, and slide it fore and aft (z, cabin metres). on: the part that carries it. */
  pose(name, x, y = 0, slide = 0, on = null) {
    const p = this.info.parts[name];
    if (!p) return;
    const out = this.uniforms.uPart.value[this.names.indexOf(name)];
    const [a, b, c] = p.at;
    out.makeTranslation(a, b, c + slide);
    if (x) out.multiply(m4.makeRotationAxis(v.fromArray(p.x), x));
    if (y) out.multiply(m4.makeRotationAxis(v.fromArray(p.y), y));
    out.multiply(m4.makeTranslation(-a, -b, -c));
    if (on) out.premultiply(this.uniforms.uPart.value[this.names.indexOf(on)]);
  }

  update(gl, runtime, seat, aspect, now, dt) {
    const u = this.uniforms;
    const m = readAircraft(this.readings, runtime, seat.body, now);
    const e = this.ease;
    const step = 1 - Math.exp(-dt * 14);
    // A hand is never quite still, and in rough air it works.
    const t = now / 1000;
    const busy = 0.03 + 0.15 * runtime.sky.air.turb;
    e.x += (m.stickX + busy * (0.6 * Math.sin(t * 1.13) + 0.4 * Math.sin(t * 2.71 + 1)) - e.x) * step;
    e.y += (m.stickY + busy * (0.6 * Math.sin(t * 0.97 + 2) + 0.4 * Math.sin(t * 3.17)) - e.y) * step;
    e.spool += (Math.min(1, m.throttle * 0.8 + m.burner * 0.2) - e.spool) * (1 - Math.exp(-dt * 7));
    e.gear += (m.gear - e.gear) * (1 - Math.exp(-dt * 5));
    e.flap += (m.flap - e.flap) * (1 - Math.exp(-dt * 5));
    e.boards += (m.boards - e.boards) * (1 - Math.exp(-dt * 6));
    const { stick, push, wheel, throttle, slide, flap } = this.fit.move ?? FIGHTER;
    this.pose('stick', e.y * stick[0], e.x * stick[1], e.y * push);
    for (const name of WHEELS) this.pose(name, 0, e.x * wheel, 0, 'stick');
    this.pose('throttle', throttle[0] + e.spool * (throttle[1] - throttle[0]), 0, slide[0] + e.spool * (slide[1] - slide[0]));
    const away = reach(this.hand, m.gear, dt);
    this.pose('gear', -0.9 * this.hand.lever);
    if (this.info.reach) {
      const lever = u.uPart.value[this.names.indexOf('throttle')];
      const { reach: far, grip } = this.info; // from the throttle at rest to the gear lever; where the hand holds the throttle
      v.fromArray(far);
      if (grip) v.add(eye.fromArray(grip)).sub(eye.applyMatrix4(lever));
      u.uPart.value[this.names.indexOf('reach')].makeTranslation(v.x * away, v.y * away + 0.02 * Math.sin(Math.PI * away), v.z * away).multiply(lever);
    }
    this.pose('flap', e.flap * flap);
    this.pose('boards', 0.78 * e.boards);
    this.pose('string', 0, wool(m, now)); // a strand on a glider's canopy shows how the air comes
    this.pose('compass', 0, card(this.card, m.hdg * RAD, dt));
    if (this.info.parts.sway) sway(this.swing, u.uPart.value[this.names.indexOf('sway')], runtime.flightState, dt);

    u.uViewProj.value.copy(cabinView(this.view, seat, aspect, this.reversed, this.rest));
    u.uEye.value.copy(seat.eyeShift).add(this.rest);

    const sky = runtime.sky;
    const exposure = picture.exposure;
    const l = cabinLight(this.light, sky, seat.body, exposure);
    u.uKeyDir.value.copy(l.keyDir); u.uKey.value.copy(l.key);
    if (FINISH_SKY_CFG.run !== false) { const { run } = sky.field; for (let i = 0; i < run.length; i++) u.uKeyRun.value[i] = Math.min(12, run[i] / Math.max(0.02, run[0])); }
    u.uL0.value.copy(l.L0); u.uLx.value.copy(l.Lx); u.uLy.value.copy(l.Ly); u.uLz.value.copy(l.Lz);
    u.uZenith.value.copy(l.zenith); u.uHorizon.value.copy(l.horizon); u.uGround.value.copy(l.ground); u.uUp.value.copy(l.up);
    u.uCabinTone.value.z = 1 / l.lift;
    this.canopy?.step(dt, sky.air, runtime.flightState?.tas ?? 0);
    for (const name of BLADES) this.pose(name, 0, this.canopy?.wiper?.angle ?? 0);
    const n = (m.night = l.night);
    u.uDisplay.value = (1.15 - 0.65 * n) / exposure;
    u.uInk.value = n * 0.85;
    // By day a white strip under the lip keeps the lower panel readable; by night it sinks to a soft glow.
    const lamp = this.fit.lamp ?? NIGHT_LAMP;
    u.uFlood.value.set(0.92, 0.95, 0.88).lerp(v.fromArray(lamp), n).multiplyScalar((0.60 + 0.30 * n) / exposure);
    u.uConsole.value.fromArray(lamp).multiplyScalar((2.7 * n) / exposure);
    u.uGlow.value.set(0.42, 0.66, 0.90).multiplyScalar((0.05 + 2.2 * n) / exposure);
    burn(this.names, u.uPartLit.value, m, runtime.flightState, this.canopy?.state, now, (3.2 - 1.9 * n) / exposure);
    u.uLamp.value.setScalar(e.gear > 0.98 ? (6 - 5 * n) / exposure : 0.02);

    // Looking through the aircraft: k runs from 0, closed, to 1.
    const { through } = this;
    if (through) {
      this.seated += dt;
      if (this.seated > 2 && !through.asked) through.prepare(gl, this.signal, this.openScenes);
      stepThrough(through.state, dt);
      runtime.cockpit.open = through.k > 0.5; // the hull outside goes with it (aircraft/mounts.jsx)
      seat.through = through.state.want ? 'open' : through.ready ? 'ready' : null; // for the hint (flight/hints.js)
      u.uFront.value = frontOf(through.k);
      u.uFresh.value.set(0.35, 1, 0.6).multiplyScalar((2.4 - 1.7 * n) / exposure);
    }

    // Sun patch: a depth picture of the cabin from the key, only when the key has turned or a hand has moved.
    const part = v.set(e.x + away, e.y, e.spool * 2 + this.hand.lever);
    const open = through?.k >= 1;
    if (!open && (l.keyDir.dot(this.shadowDir) < 0.99999 || part.distanceTo(this.moved) > 0.004)) {
      this.shadowDir.copy(l.keyDir);
      this.moved.copy(part);
      this.drawShadow(gl, l.keyDir);
    }
    this.chart?.update(gl, runtime, m, m.range * this.fit.chart, now);
    this.batch.begin();
    drawPages(this.batch, this.fit.pages, m, now);
    // In a turn the map swings round and the names on it would leave a second set behind.
    const swing = Math.abs(Math.sin((m.hdg - (this.hdg ?? m.hdg)) * RAD)) / Math.max(dt, 0.004);
    this.hdg = m.hdg;
    u.uPagesNew.value = this.batch.count ? Math.min(0.95, 0.6 + 1.6 * swing) : Math.max(0, 0.8 * u.uPagesNew.value - 0.01);
    newness(u.uPart.value, this.last, u.uPartNew.value);
    this.batch.render(gl, this.pages, ATLAS.width, ATLAS.height);
    if (!open) this.drawMirror(gl);
  }

  /** Nobody sits here any more. */
  rise() { if (this.seated) { this.seated = 0; this.through?.shut(); } }

  drawShadow(gl, dir) {
    const c = this.camera;
    c.position.copy(SHADOW_AT).addScaledVector(dir, 2.5);
    c.up.set(Math.abs(dir.y) > 0.98 ? 1 : 0, Math.abs(dir.y) > 0.98 ? 0 : 1, 0);
    c.lookAt(SHADOW_AT);
    m4.compose(c.position, c.quaternion, one).invert();
    const r = SHADOW_R;
    const near = 0.1;
    const far = 5;
    const d = far - near;
    if (this.reversed) m5.set(1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, 1 / d, far / d, 0, 0, 0, 1);
    else m5.set(1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / d, -(far + near) / d, 0, 0, 0, 1);
    this.materials.shadow.uniforms.uViewProj.value.multiplyMatrices(m5, m4);
    // clip to texture space; reversed depth is already 0..1
    const z = this.reversed ? [1, 0] : [0.5, 0.5];
    this.uniforms.uShadowMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, z[0], z[1], 0, 0, 0, 1).multiply(this.materials.shadow.uniforms.uViewProj.value);
    this.render(gl, this.shadowScene, this.shadow, true);
  }

  /** One face of the mirror, with this frame's light. */
  drawMirror(gl) {
    const [x, y, z, ux, uy, uz] = FACES[this.face];
    const u = this.materials.mirror.uniforms;
    m4.lookAt(v.setScalar(0), eye.set(x, y, z), up.set(ux, uy, uz)).setPosition(MIRROR_AT).invert();
    u.uViewProj.value.multiplyMatrices(projection(m5, 90, 1, this.reversed), m4);
    u.uEye.value.copy(MIRROR_AT);
    const old = gl.getRenderTarget();
    const auto = gl.autoClear;
    const alpha = gl.getClearAlpha();
    gl.autoClear = false;
    gl.setClearAlpha(0);
    gl.setRenderTarget(this.mirror, this.face);
    gl.clear();
    gl.setClearAlpha(alpha);
    gl.render(this.mirrorScene, this.camera);
    gl.setRenderTarget(old);
    gl.autoClear = auto;
    this.face = (this.face + 1) % 6;
  }

  render(gl, scene, target, clear = false) {
    const old = gl.getRenderTarget();
    const auto = gl.autoClear;
    gl.autoClear = false;
    gl.setRenderTarget(target);
    if (clear) gl.clear(false, true, false);
    gl.render(scene, this.camera);
    gl.setRenderTarget(old);
    gl.autoClear = auto;
  }

  depth(gl, target) {
    const k = this.through?.k ?? 0;
    if (k >= 1) return;
    jitterMatrix(this.uniforms.uViewProj.value.copy(this.view));
    setMover(MOVER.COCKPIT, FIXED, this.lens);
    inBand(gl, () => this.render(gl, k ? this.openScenes[1] : this.depthScene, target));
  }
  color(gl, target) {
    const k = this.through?.k ?? 0;
    if (k < 1) inBand(gl, () => this.render(gl, k ? this.openScenes[0] : this.colorScene, target));
  }
  /** The canopy over the rebuilt picture, before bloom and tone; or what is left of the aircraft for one who looks through it. */
  glass(gl, target) {
    const t = this.through, k = t?.k ?? 0;
    if (k < 1) this.canopy?.draw(gl, target, this.view, this.light, 1 - k);
    if (k) t.draw(gl, target, this.view, picture.exposure, this.light.night);
    else if (t?.target) t.rest();
  }
  /** After the picture is finished: the HUD on the canvas. */
  overlay(gl, runtime, depth) { this.hud?.show(gl, runtime, this.readings, this.view, depth, this.light.night); }

  dispose() {
    for (const g of this.geometry) g.dispose();
    for (const m of ['solid', 'labels', 'glass', 'depth', 'shadow', 'mirror']) this.materials[m].dispose();
    this.batch.dispose();
    this.chart?.dispose();
    this.hud?.dispose();
    this.canopy?.dispose();
    this.through?.dispose();
    for (const m of Object.values(this.materials.open ?? {})) m.dispose();
    this.pages.dispose();
    this.shadow.dispose();
    this.mirror.dispose();
    this.field.dispose();
    this.picture.dispose();
  }
}
