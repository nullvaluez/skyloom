import { BufferGeometry, CustomBlending, DataTexture, NearestFilter, OneFactor, Points, RGBAFormat, RGBAIntegerFormat, ShaderMaterial, ShortType, UnsignedByteType, Vector2, Vector3, Vector4, ZeroFactor } from 'three';
import { GROUND_FIELD_UNIFORMS } from '../../ground-mist.js';
import { NIGHT_LIGHTS_UNIFORMS } from '../../night-lights-atlas.js';
import { cloudVeil } from '../image/api.js';
import { SKY_TABLE_UNIFORMS } from '../sky/uniforms.js';
import { CAP, FAR, FLOW, NEAR, SPAN } from './carpet-build.js';
import { LAMP_WAVE } from './lamp-wave.js';
import { CARPET_FRAGMENT, CARPET_VERTEX, FAR_SIDE, NEAR_SIDE, NEAR_TILES, OUTER_SIDE, PLACES, ROWS, SLOTS, TILES, WIDTH } from './carpet-shader.js';

/**
 * The carpet of a town's lights to the horizon, one draw of points
 * (carpet-shader.js). Round the eye lie 7 x 7 tiles of the z12 map, each with
 * the lamps of its own streets, and 3 x 3 of the z9 map with those of the big
 * roads to 50 km, made in a worker (carpet-build.js) and written to the card
 * once; a tile keeps its slot while the window moves over it. Behind them a
 * lattice stands where the satellite saw light. A frame costs the main thread a
 * handful of uniforms.
 */
const EQUATOR = 2 * Math.PI * 6378137, AT_ONCE = 3, RETRY_S = 8;
const WINDOWS = [[NEAR, NEAR_SIDE, 0], [FAR, FAR_SIDE, NEAR_TILES]].map(([zoom, side, first]) => ({ zoom, side, first, half: side >> 1, wide: EQUATOR / 2 ** zoom }));
/** Metres between two points of the lattice. */
const STEP_M = 990;
const mod = (v, n) => ((v % n) + n) % n;

export class Carpet {
  constructor() {
    const room = (more) => { const t = new DataTexture(null, WIDTH, ROWS * PLACES, RGBAIntegerFormat); Object.assign(t, { minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false, unpackAlignment: 1 }, more); t.source.dataReady = false; t.needsUpdate = true; return t; };
    this.at = room({ type: ShortType, internalFormat: 'RGBA16I' }); this.look = room({ type: UnsignedByteType, internalFormat: 'RGBA8UI' });
    this.uniforms = {
      uAt: { value: this.at }, uLook: { value: this.look }, uTile: { value: Array.from({ length: TILES }, () => new Vector4()) }, uUnit: { value: new Vector2(WINDOWS[0].wide / SPAN, WINDOWS[1].wide / SPAN) }, uFar: { value: new Vector4() },
      uEye: { value: new Vector4() }, uNight: { value: new Vector4() }, uLampWave: LAMP_WAVE, uReach: { value: new Vector4(2500, 20000, 7000, 95000) }, uFlow: { value: FLOW.map(() => new Vector4()) }, uHue: { value: Array.from({ length: 8 }, () => new Vector3()) }, uBend: { value: new Vector3() },
      uTune: { value: [new Vector4(0.34, 0.65, 2.2, 0.35), new Vector4(0.62, 0.02, 0.9, 2.4), new Vector4(0.45, 1.2, 0.45, 0)] },
      uWfHeights: { value: null }, uWfNowAt: { value: [] }, uWfWasAt: { value: [] }, uWfGround: { value: new Vector4() }, uWfReach: { value: new Vector3() },
      ...cloudVeil.uniforms, ...GROUND_FIELD_UNIFORMS, uSkyHaze: SKY_TABLE_UNIFORMS.uSkyHaze, uNLAtlas: NIGHT_LIGHTS_UNIFORMS.uNLAtlas, uNLBounds: NIGHT_LIGHTS_UNIFORMS.uNLBounds, uNLSlots: NIGHT_LIGHTS_UNIFORMS.uNLSlots,
    };
    const geometry = new BufferGeometry(); geometry.setDrawRange(0, CAP * SLOTS);
    this.points = new Points(geometry, new ShaderMaterial({ name: 'land-carpet', uniforms: this.uniforms, vertexShader: CARPET_VERTEX, fragmentShader: CARPET_FRAGMENT, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor }));
    Object.assign(this.points, { name: 'land-carpet', frustumCulled: false, matrixAutoUpdate: false, visible: false }); this.points.userData.paceRange = true;
    this.slots = Array.from({ length: TILES }, () => ({ key: '', zoom: 0, x: 0, y: 0, count: 0, ease: 0, state: 'none', at: 0 }));
    this.landed = []; this.busy = 0; this.seconds = 0; this.near = false; this.here = 0; this.stats = { tiles: 0, points: 0, ms: 0, worker: 0, errors: 0 };
  }

  /** hues: linear rgb of a town's lamps by HUE (carpet-build.js); led: whether it has changed them. A new place asks for its tiles anew. */
  place(hues, led) { hues.forEach((c, i) => this.uniforms.uHue.value[i].fromArray(c)); this.led = led; }

  _ask(slot, now) {
    this.worker ??= Object.assign(new Worker(new URL('./carpet.worker.js', import.meta.url), { type: 'module' }), { onmessage: ({ data }) => { this.busy--; this.landed.push(data); } });
    Object.assign(slot, { state: 'building', at: now }); this.busy++; this.worker.postMessage({ key: slot.key, zoom: slot.zoom, x: slot.x, y: slot.y, led: this.led });
  }

  _write(renderer, texture, slot, data, type) {
    const gl = renderer.getContext(), rows = Math.ceil(data.length / 4 / WIDTH); let t = renderer.properties.get(texture).__webglTexture; if (!rows) return;
    if (!t) { renderer.initTexture(texture); t = renderer.properties.get(texture).__webglTexture; }
    renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D, t);
    renderer.state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); renderer.state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); renderer.state.pixelStorei(gl.UNPACK_ALIGNMENT, 1); renderer.state.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    const whole = new data.constructor(rows * WIDTH * 4); whole.set(data); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, (slot < NEAR_TILES ? slot : 2 * slot - NEAR_TILES) * ROWS, WIDTH, rows, gl.RGBA_INTEGER, type, whole);
  }

  /**
   * ctx: { renderer, maps (runtime.groundMaps.uniforms), bend (world-bend's uniforms), anchor, eye (scene), x, z (map place of the eye), look (its direction), k, ground (m), lat, now, dt, night 0..1, busy 0..1, held (the loading curtain is down), near (false: from so high only the wide map counts, for what is land), atlas (night-lights-atlas.js) }.
   */
  update({ renderer, maps, bend, anchor, eye, x, z, look, k, ground, lat, now, dt, night, busy, held, near = true, atlas = null }) {
    const u = this.uniforms; let next = null, least = Infinity, tiles = 0, points = 0, missing = false;
    for (const { zoom, side, first, half, wide } of WINDOWS) {
      if (!first && !near) continue;
      const tx = (x + EQUATOR / 2) / wide, ty = (z + EQUATOR / 2) / wide, x0 = Math.floor(tx) - half, y0 = Math.floor(ty) - half;
      for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
        const px = x0 + i, py = y0 + j, n = first + mod(py, side) * side + mod(px, side), s = this.slots[n], key = `${zoom}/${px}/${py}/${this.led ? 1 : 0}`;
        if (s.key !== key) Object.assign(s, { key, zoom, x: px, y: py, count: 0, ease: 0, state: 'waiting', at: -99, land: null, told: null });
        if (s.state === 'error' && now - s.at > RETRY_S) s.state = 'waiting';
        const dx = px + 0.5 - tx, dz = py + 0.5 - ty, d = Math.hypot(dx, dz), ahead = dx * look.x + dz * look.z > -0.7, late = d + (ahead ? 0 : 3) + (first ? 2 : 0);
        if (s.state === 'waiting' && late < least) { least = late; next = s; }
        if (ahead && d < 2.6 && s.state !== 'ready' && s.state !== 'empty') missing = true;
        s.ease = s.state === 'ready' ? (held ? 1 : Math.min(1, s.ease + dt / 1.6)) : 0; if (s.count) { tiles++; points += s.count; }
        u.uTile.value[n].set(px * wide - EQUATOR / 2 - anchor.x, py * wide - EQUATOR / 2 - anchor.z, s.count, s.ease * s.ease * (3 - 2 * s.ease));
      }
    }
    if (next && this.busy < AT_ONCE) this._ask(next, now);
    for (let n = held ? 6 : 1; n > 0 && this.landed.length; n--) {
      const { key, at, look: looks, count, land, none, error, ms } = this.landed.shift(), i = this.slots.findIndex((s) => s.key === key), s = this.slots[i]; if (!s) continue;
      if (error) { Object.assign(s, { state: 'error', at: now }); this.stats.errors++; this.stats.error = error; continue; }
      s.land = land ?? null; if (none || !count) { s.state = 'empty'; continue; }
      const gl = renderer.getContext(); this._write(renderer, this.at, i, at, gl.SHORT); this._write(renderer, this.look, i, looks, gl.UNSIGNED_BYTE); Object.assign(s, { state: 'ready', count }); this.stats.worker += (ms - this.stats.worker) * 0.2;
    }
    // The satellite's lights learn from the wide map where the water is: one tile a frame, each once.
    const dry = atlas && this.slots.find((s) => s.land && s.told !== atlas); if (dry) { atlas.land(dry.zoom, dry.x, dry.y, dry.land); dry.told = atlas; }
    this.near = !missing; Object.assign(this.stats, { tiles, points });

    // Three tiles away the map of all streets ends for whoever flies along its edge: 22 km at New York.
    u.uReach.value.y = Math.min(24000, (WINDOWS[0].half * WINDOWS[0].wide) / k);
    const step = STEP_M * k, cx = Math.floor(x / step) - OUTER_SIDE / 2, cz = Math.floor(z / step) - OUTER_SIDE / 2; u.uFar.value.set(cx * step - anchor.x, cz * step - anchor.z, step, mod(cx, 4096) + 4096 * mod(cz, 4096));
    this.seconds += dt; FLOW.forEach(([gap, speed], i) => { const moved = (this.seconds * speed) / gap, whole = Math.floor(moved); u.uFlow.value[i].set(whole % 0x2000000, moved - whole, 0, 0); });
    u.uEye.value.set(eye.x, eye.y, eye.z, k); u.uNight.value.set(night, this.seconds % 3600, busy, ground); u.uBend.value.set(bend.uBendCenter.value.x, bend.uBendCenter.value.y, bend.uBendK.value);
    for (const n of ['uWfHeights', 'uWfNowAt', 'uWfWasAt', 'uWfGround', 'uWfReach']) u[n].value = maps[n].value;
    this.points.visible = night > 0;
  }

  /** The card has forgotten everything: write it again. */
  reset() { for (const s of this.slots) s.key = ''; }
  dispose() { this.worker?.terminate(); this.at.dispose(); this.look.dispose(); this.points.geometry.dispose(); this.points.material.dispose(); }
}
