import { Pass } from 'postprocessing';
import { ClampToEdgeWrapping, CustomBlending, DataTexture, GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix3, Matrix4, NearestFilter, RGBAFormat, RGBAIntegerFormat, NoBlending, OneFactor, OneMinusSrcAlphaFactor, RepeatWrapping, ShaderMaterial, SrcAlphaFactor, UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { useFlyStore } from '../../../../stores/fly-store';
import { adventureSunTime } from '../../adventure-environment.mjs';
import { CINEMA_UNIFORMS } from '../../cinema-frame.js';
import { cinemaOn } from '../../cinema-policy';
import { compileSceneAsync } from '../../compile-scene-safe.js';
import { citySky } from '../../city-night.js';
import { hazeGroundY } from '../../cloud-calm';
import { ExhaustHeat } from '../../exhaust-heat.js';
import { readReducedMotion } from '../../immersive';
import { NIGHT_SKY_UNIFORMS, updateNightSky } from '../../night-sky.js';
import { LIVING_GROUND_ACTIVE, LIVING_GROUND_UNIFORMS, updateLivingGround } from '../../living-ground.js';
import { createPassPrewarm } from '../../pass-prewarm.mjs';
import { getR25Sky } from '../../r25-sky';
import { getBend } from '../../toy-world/world-bend';
import { openTexturePack } from '../texture-pack.js';
import { FINISH_SKY_CFG } from '../../finish-line.js';
import { aircraftFacts } from '../aircraft/manifest.js';
import { shake } from '../image/api.js';
import { eveningShare } from '../../wild/mood.js';
import { SHADE } from './cloud-glsl.js';
import { CityLight } from './city-light.js';
import { FallMap } from './fall-map.js';
import { FIRST_ROWS, paintFirstSky } from './first-sky.js';
import { MAP_SIZE, TILE_M, TOPS_SIZE } from './cloud-map.js';
import { HIGH_TILE_M } from './high-glsl.js';
import { LightVolume } from './light-volume.js';
import { NoiseVolume } from './noise-volume.js';
import { SkyPano } from './pano.js';
import { BEAM, BEAM_FRAGMENT, COMPOSITE_FRAGMENT, FIRST_FRAGMENT, MARCH_FRAGMENT, REBUILD_FRAGMENT, SCREEN_VERTEX, TRACE_FRAGMENT } from './pass-glsl.js';

const HISTORY_PIXELS = 3.3e6; // two thirds of 5120x1440 each way; the trace is a quarter of it
const SUBPIXEL = [[0, 0], [1, 1], [1, 0], [0, 1]];
const TAKE_OVER_S = 0.5; // the real sky comes over the first one
const _v = new Vector3();
const mod = (v, n) => ((v % n) + n) % n;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function target() {
  const t = new WebGLRenderTarget(2, 2, { count: 2, type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping });
  t.textures[1].minFilter = t.textures[1].magFilter = NearestFilter;
  return t;
}

/** Eight half floats a pixel in one picture: a program with two outputs is compiled a second time at its first draw, and the page stands still. */
const packed = () => new WebGLRenderTarget(2, 2, { format: RGBAIntegerFormat, type: UnsignedIntType, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter });

/**
 * Clouds, cloud shadow and the visible sky, in the place of ImmersiveCloudPass: it keeps
 * that pass's outside (uniforms and target for the overlay gate, setTier, runtime.cloudWarm,
 * runtime.immersiveClouds). Per frame: four layers of the light volume, a march and a trace of a
 * quarter of the history's pixels, the rebuild from the past, the composite; in rain a small map of it.
 */
const CABIN_M = 2.4, AT_IT = new Set(['seat', 'sill', 'out', 'in']); // FOOT: as long as he is in one of these his aircraft is round him
export class SkyPass extends Pass {
  constructor(camera, runtime) {
    super('SkyPass');
    this.needsDepthTexture = true;
    this.flightCamera = camera;
    this.runtime = runtime;
    this.march = packed();
    this.trace = packed();
    this.beam = new WebGLRenderTarget(2, 2, { type: HalfFloatType, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter });
    this.beamOn = true;
    this.heavy = false; // rain and thunderstorms cost most, and nobody counts pixels in them: a little fewer then
    this.history = [target(), target()];
    this.current = 0;
    this.frame = 0;
    this.elapsed = 0;
    this.tall = 1; // how high the light volume reaches over the bases (m)
    this.anew = false;
    this.dim = 0; // how far the eye has got used to the grey inside a cloud
    this.heat = new ExhaustHeat();
    const v4 = () => ({ value: new Vector4() }), v3 = () => ({ value: new Vector3() });
    this.uniforms = {
      ...CINEMA_UNIFORMS, ...NIGHT_SKY_UNIFORMS, ...LIVING_GROUND_UNIFORMS, ...this.heat.uniforms, uGroundY: { value: 0 },
      sceneDepth: { value: null }, inputBuffer: { value: null }, uSkyTag: { value: null },
      uSkyMap: { value: null }, uSkyTops: { value: null }, uSkyLand: { value: null }, uSkyLandAt: v4(), uSkyAlps: { value: 0 }, uSkyScrap: { value: new Vector2() }, uSkyNoise: { value: null }, uSkyShade: { value: null }, uSkyCity: { value: null }, uSkyCityAt: v4(),
      uSkyLayer: v4(), uSkyLean: v4(), uSkyShadeAt: v4(), uSkyAir: v4(), uSkyMood: v4(), uSkyGloom: { value: new Vector2() }, uSkyMurk: v4(), uSkyAnvil: v4(), uSkyBolt: v4(), uSkyCell: { value: [new Vector4(), new Vector4(), new Vector4()] }, uSkyRain: v4(), uSkyFall: { value: null },
      uSkyHighMap: { value: null }, uSkyHigh: v4(), uSkyHighAt: v4(), uSkySunHigh: v3(), uSkySunMid: v3(),
      uSkyKey: v3(), uSkySunBase: v3(), uSkySunTop: v3(), uSkyDome: v3(), uSkyGround: v3(), uSkyGlow: v3(),
      uSkyLens: v4(), uSkyProjZ: v4(), uSkyTrue: { value: new Matrix3() }, uSkyCurve: v4(), uSkyFrame: v4(), uSkyBeam: { value: this.beam.texture }, uBeamOn: { value: 1 }, uSkyClear: { value: 0 }, uSkyMarch: { value: this.march.texture }, uSkySub: { value: new Vector2() }, uSkyShake: { value: shake }, uSkyMoonTint: v3(), uSkyAurora: v4(),
      uSkyNear: { value: CABIN_M }, uSkyOwn: v4(), uSkyOwnWing: v4(), uSkyOwnNose: v4(), uSkyLanes: { value: 0 }, uSkyInner: v4(), uSkyRing: { value: 0 }, uSkyRun: { value: null }, uSkyLamp: { value: [new Vector4(), new Vector4(), new Vector4()] }, uSkyLampHue: { value: [new Vector3(), new Vector3(), new Vector3()] },
      uTrace: { value: this.trace.texture }, uPastLight: { value: null }, uPastDepth: { value: null },
      uPastClip: { value: new Matrix4() }, uPastBend: v4(), uSceneBend: v4(), uSceneEye: v3(), uPastShift: { value: new Vector2() },
      uCloudLight: { value: null }, uCloudDepth: { value: null }, uSkyExposure: { value: 1 }, uSkyMix: { value: 0 },
      loungeInverse: { value: new Matrix4() }, loungeOn: { value: 0 },
      uFirst: { value: Array.from({ length: FIRST_ROWS * 3 }, () => new Vector3(0.3, 0.4, 0.55)) }, uFirstAir: { value: new Vector4(2.1e-5, 0, 3.5e-10, 9e4) }, uFirstSun: v3(), uFirstShow: { value: 1 },
      // What the overlay gate reads (overlay-gate.js).
      base: { value: 1500 }, thickness: { value: 2300 }, rangeM: { value: 180000 }, metricScale: { value: 1 }, eye: v3(), cloudMix: { value: 0 },
    };
    this.noise = new NoiseVolume(SCREEN_VERTEX);
    this.shade = new LightVolume(SCREEN_VERTEX, this.uniforms);
    this.city = new CityLight(SCREEN_VERTEX, this.uniforms.uSceneEye);
    this.pano = new SkyPano(SCREEN_VERTEX, this.uniforms);
    this.fall = new FallMap(SCREEN_VERTEX, this.uniforms);
    this.uniforms.uSkyFall.value = this.fall.texture;
    this.uniforms.uSkyCity.value = this.city.texture;
    this.uniforms.uSkyNoise.value = this.noise.texture;
    this.uniforms.uSkyShade.value = this.shade.texture;
    const material = (name, fragmentShader, glslVersion) => new ShaderMaterial({ name, glslVersion, vertexShader: SCREEN_VERTEX, fragmentShader, uniforms: this.uniforms, depthTest: false, depthWrite: false, toneMapped: false });
    this.materials = {
      beam: material('sky-beam', BEAM_FRAGMENT, GLSL3),
      march: material('sky-march', MARCH_FRAGMENT, GLSL3),
      trace: material('sky-trace', TRACE_FRAGMENT, GLSL3),
      rebuild: material('sky-rebuild', REBUILD_FRAGMENT, GLSL3),
      composite: material('sky-composite', COMPOSITE_FRAGMENT, null),
      first: material('sky-first', FIRST_FRAGMENT, null),
    };
    Object.assign(this.materials.first, { blending: NoBlending, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor });
    this.first = 1; // how much of the first sky is still seen
    this.painted = -Infinity;
    this.fullscreenMaterial = this.materials.composite;
    this.clear = this.uniforms.uSkyHighMap.value = new DataTexture(new Uint8Array(4), 1, 1); // until the high layers are here
    this.clear.needsUpdate = true;
    this.programWarm = createPassPrewarm();
    this.programWarm.state.required = true; // the curtain waits for the first sky
    this.stats = { active: true, inside: 0, width: 0, height: 0, frames: 0 };
    this.past = { eye: null };
    this.axis = new Vector2();
    this.lens = new Matrix4();
    runtime.cloudWarm = this.programWarm.state;
    runtime.retryCloudWarm = this.programWarm.retry;
  }

  /** The finished clouds: light and transmittance, begin and mean distance in metres. */
  get target() { return this.history[this.current]; }
  get cloudDepth() { return this.target.textures[1]; }

  setTier() {}
  setDepthTexture(texture) { this.uniforms.sceneDepth.value = texture; }

  setSize(width, height, weather = false) {
    this.asked = [width, height];
    const s = Math.min(1, Math.sqrt((HISTORY_PIXELS * (this.heavy ? 0.78 : 1)) / (width * height)));
    const w = Math.round((width * s) / 2) * 2, h = Math.round((height * s) / 2) * 2;
    // Dynamic resolution moves in small steps. The history keeps its size through them.
    const near = !weather && this.stats.width && Math.abs(w / h / (this.stats.width / this.stats.height) - 1) < 0.01 && w / this.stats.width > 0.8 && w / this.stats.width < 1.25;
    if (!near) Object.assign(this.stats, { width: w, height: h });
  }

  draw(material, to, layer = 0) {
    this.fullscreenMaterial = material;
    this.renderer.setRenderTarget(to, layer);
    this.renderer.render(this.scene, this.camera);
  }

  initialize(renderer) {
    this.renderer = renderer;
    this.lost = () => {
      this.loaded = false;
      this.seenEpoch = -1;
      this.past.eye = null;
    };
    renderer.domElement.addEventListener('webglcontextlost', this.lost);
    // Before anybody else asks for programs, first the tiny one: nothing is right without a sky.
    const target = renderer.getRenderTarget(), material = this.fullscreenMaterial;
    this.fullscreenMaterial = this.materials.first;
    renderer.setRenderTarget(this.trace);
    compileSceneAsync(renderer, this.scene, this.camera).catch(() => {});
    renderer.setRenderTarget(target);
    this.fullscreenMaterial = material;
    this.prepare();
    openTexturePack('/finish/sky/high/pack.json', renderer).then((pack) => pack.request([0]).then(() => { this.high = pack.maps.high[0]; }), () => {});
  }

  prepare() {
    const m = this.materials;
    this.programWarm.prepare(this.renderer, this, [this.noise.material, this.shade.material, this.city.material, this.pano.material, this.fall.material, m.beam, m.march, m.trace, m.rebuild, m.composite], this.trace);
    return !this.programWarm.state.required || ['ready', 'failed', 'unsupported'].includes(this.programWarm.state.status);
  }

  /** The map and the noise, once, and again after a lost context. */
  load(field) {
    const map = new DataTexture(field.texels, MAP_SIZE, MAP_SIZE, RGBAFormat, HalfFloatType);
    map.name = 'sky-map';
    map.wrapS = map.wrapT = RepeatWrapping;
    map.minFilter = LinearMipmapLinearFilter;
    map.magFilter = LinearFilter;
    map.generateMipmaps = true;
    map.needsUpdate = true;
    const tops = new DataTexture(field.map.tops, TOPS_SIZE, TOPS_SIZE);
    tops.name = 'sky-tops';
    tops.wrapS = tops.wrapT = RepeatWrapping;
    tops.minFilter = tops.magFilter = LinearFilter;
    tops.needsUpdate = true;
    for (const [name, texture] of [['uSkyMap', map], ['uSkyTops', tops]]) {
      this.uniforms[name].value?.dispose();
      this.uniforms[name].value = texture;
    }
    this.noise.render((material, to, layer) => this.draw(material, to, layer));
    this.loaded = true;
  }

  /** The first sky, until the real one stands and while that takes over. alone: nothing else has drawn this picture. */
  firstSky(input, output, alone) {
    const u = this.uniforms, m = this.materials.first, rt = this.runtime, e = rt.cinemaEnvironment, cam = this.flightCamera, now = performance.now();
    if (e && now - this.painted > (alone ? 400 : Infinity)) {
      const el = (Math.asin(Math.min(1, Math.max(-1, e.sunDir[1]))) * 180) / Math.PI, eye = Math.max(30, cam.position.y), hour = paintFirstSky(u.uFirst.value, el, eveningShare(rt.sun), eye / 1000, e.night);
      u.uFirstSun.value.fromArray(e.sunDir).normalize();
      u.uFirstAir.value.set(8.5e-6 + (hour.haze[0] / 1000) * (1.2 - 0.5 * smooth(4, 16, el)), 350 * hour.haze[1], 3.5e-10, Math.sqrt(2 * 6371000 * eye));
      this.painted = now;
    }
    if (alone) this.lensOf(cam, getBend(), rt.sky?.field?.k ?? 1);
    u.inputBuffer.value = input.texture;
    u.uFirstShow.value = this.first;
    m.transparent = !alone;
    m.blending = alone ? NoBlending : CustomBlending;
    const clears = this.renderer.autoClear;
    this.renderer.autoClear = alone; // fading, it lies over the real one
    this.draw(m, this.renderToScreen ? null : output);
    this.renderer.autoClear = clears;
  }

  render(renderer, input, output, delta = 0) {
    this.renderer = renderer;
    const rt = this.runtime, sky = rt.sky, field = sky?.field, u = this.uniforms;
    if (field) field.pass = this; // stars and rain read its clouds and depth
    // Until the real sky is ready the first one stands in for it (first-sky.js): no picture ever has a black sky.
    const linked = this.prepare();
    this.needsSwap = true;
    if (!field?.placed || !linked) {
      this.first = 1;
      this.past.eye = null;
      u.uSkyMix.value = 0;
      this.firstSky(input, output, true);
      return;
    }
    if (!this.loaded) this.load(field);

    const store = useFlyStore.getState(), cam = this.flightCamera, held = store.phase === 'paused' || store.cameraMode === 'photo';
    field.murk = sky.air.inCloud;
    const cut = this.camera3d(cam, field, rt);
    u.uSkyMix.value += (1 - u.uSkyMix.value) * (1 - Math.exp(-Math.min(delta, 0.1) * 3));
    // An eye that was in cloud for a while stands open: the first second in the sun is dazzling.
    this.dim += (sky.air.inCloud - this.dim) * (1 - Math.exp(-(held ? 0 : Math.min(delta, 0.1)) / (sky.air.inCloud > this.dim ? 1.4 : 0.7)));
    u.uSkyExposure.value = (getR25Sky().flags.exposure ? getR25Sky().exposure : 1) * (1 + 0.6 * field.day * Math.max(0, this.dim - sky.air.inCloud));
    if (!held) this.elapsed += Math.min(delta, 0.1);
    this.heat.update(rt.flight, cam, cinemaOn() && !readReducedMotion(), held ? 0 : delta, rt.origin?.anchor);
    updateNightSky(u, { timeMs: adventureSunTime(rt.adventureEnvironment, Date.now(), window.__flySunOverride), latDeg: rt.flight?.latDeg ?? rt.geo?.y, lonDeg: rt.geo?.x, elapsed: this.elapsed, reducedMotion: readReducedMotion() });
    u.uLivNight.value.x *= (1 - smooth(0.06, 0.45, citySky.strength)) ** 2; // nobody sees the Milky Way over a lit city
    this.aurora(u.uSkyAurora.value, rt);
    const lounge = rt.loungeRoom;
    u.loungeOn.value = lounge?.active ? 1 : 0;
    if (lounge?.active) u.loungeInverse.value.copy(lounge.inverse);

    u.uGroundY.value = hazeGroundY(rt, rt.flight?.groundElev ?? 0);
    if (LIVING_GROUND_ACTIVE) updateLivingGround({ camZ: cam.matrixWorld.elements.slice(8, 11), tanHalfFov: Math.tan((cam.fov * Math.PI) / 360) }, input.height);

    this.lamps(cam, field, sky.air.inCloud, rt);
    u.uSkyInner.value.set(...field.inner, field.close);
    u.uSkyRun.value = field.run;
    u.uSkyRing.value = FINISH_SKY_CFG.ring !== false && field.key[1] > 0.03 ? field.day : 0;
    this.shade.update((material, to, layer) => this.draw(material, to, layer), this.anew || this.seenEpoch !== field.epoch);
    this.anew = false;
    this.seenEpoch = field.epoch;
    this.city.render((material, to) => this.draw(material, to), rt.origin.anchor, field.k, u.uSkyCityAt.value.w);
    const { x, y } = u.uSkyTableAt.value, turned = !(x * this.axis.x + y * this.axis.y > 0.99); // the table turns to the moon at the end of dusk
    this.axis.set(x, y);
    this.pano.update((material, to) => this.draw(material, to), cut || turned, field.groundLight);

    const heavy = Math.max(field.storm, Math.min(1, field.rain * 4) * field.deck) > (this.heavy ? 0.4 : 0.6);
    if (heavy !== this.heavy) {
      this.heavy = heavy;
      if (this.asked) this.setSize(...this.asked, true);
    }
    const { width, height } = this.stats, next = 1 - this.current, now = this.history[next];
    if (this.trace.width !== width / 2 || this.trace.height !== height / 2) {
      this.trace.setSize(width / 2, height / 2);
      this.march.setSize(width / 2, height / 2);
      this.beam.setSize(Math.ceil(width / 2 / BEAM), Math.ceil(height / 2 / BEAM));
    }
    if (now.width !== width || now.height !== height) now.setSize(width, height); // the other one keeps its size and is resampled
    const sub = SUBPIXEL[this.frame & 3];
    u.uSkySub.value.set(sub[0], sub[1]);
    // Each pixel is traced every fourth frame: its samples follow the golden ratio, its three neighbours lie between them.
    u.uSkyFrame.value.set(width, height, ((this.frame >> 2) * 0.618034 + (this.frame & 3) * 0.25) % 1, cut ? 1 : 0);
    u.uBeamOn.value = this.beamOn ? 1 : 0;
    if (this.beamOn) this.draw(this.materials.beam, this.beam);
    this.draw(this.materials.march, this.march);
    this.fall.render((material, to) => this.draw(material, to), u);
    this.draw(this.materials.trace, this.trace);
    u.uPastLight.value = this.history[this.current].textures[0];
    u.uPastDepth.value = this.history[this.current].textures[1];
    this.draw(this.materials.rebuild, now);
    this.current = next;
    this.frame++;

    u.uCloudLight.value = now.textures[0];
    u.uCloudDepth.value = now.textures[1];
    u.inputBuffer.value = input.texture;
    if (!u.uSkyTag.value || u.uSkyTag.value === this.ownTag) u.uSkyTag.value = this.ownTag = input.texture; // IMAGE sets the world's own
    this.draw(this.materials.composite, this.renderToScreen ? null : output);
    if (this.first > 0) {
      this.first = Math.max(0, this.first - Math.min(delta, 0.1) / TAKE_OVER_S);
      this.firstSky(input, output, false);
    }
    this.stats.frames = this.frame;
    this.stats.inside = sky.air.inCloud;
    rt.immersiveClouds = this.stats;
  }

  /** The aurora stands along the magnetic oval, 62 to 72 degrees from the magnetic equator; some nights it hardly shows, some it burns. */
  aurora(out, rt) {
    const lat = ((rt.flight?.latDeg ?? 0) * Math.PI) / 180, lon = ((rt.geo?.x ?? 0) * Math.PI) / 180, pole = [1.4084, -1.2689], south = lat < 0 ? -1 : 1, night = rt.cinemaEnvironment?.night ?? 0;
    const sin = Math.sin(lat) * Math.sin(pole[0]) + Math.cos(lat) * Math.cos(pole[0]) * Math.cos(lon - pole[1]), magnetic = (Math.asin(Math.min(1, Math.abs(sin))) * 180) / Math.PI;
    // How strong they burn is another number every day; it runs from noon to noon between them.
    const time = adventureSunTime(rt.adventureEnvironment, Date.now(), window.__flySunOverride) / 86400000 - 0.5, day = Math.floor(time), of = (d) => 0.25 + 0.75 * ((((Math.sin(d * 12.9898) * 43758.5453) % 1) + 1) % 1), burns = of(day) + (of(day + 1) - of(day)) * smooth(0, 1, time - day);
    out.x = night > 0.6 ? 0.055 * burns * smooth(57, 64, magnetic) * (1 - smooth(74, 80, magnetic)) * (night - 0.6) * 2.5 : 0;
    // The way to the magnetic pole from here.
    const dLon = pole[1] - lon, x = Math.sin(dLon) * Math.cos(pole[0]), north = Math.cos(lat) * Math.sin(pole[0]) - Math.sin(lat) * Math.cos(pole[0]) * Math.cos(dLon), l = Math.hypot(x, north) || 1;
    out.y = this.elapsed % 7200;
    out.z = (south * x) / l;
    out.w = (-south * north) / l;
  }

  /** The aircraft's lamps, for the murk round them: red on the left tip, green on the right, a white double flash on both, a red beacon on the back. */
  lamps(cam, field, inCloud, rt) {
    const { uSkyLamp: { value: at }, uSkyLampHue: { value: hue } } = this.uniforms, dark = 1 - field.day, k = field.k, { pos, quaternion } = rt.flight ?? {};
    const beat = (performance.now() * 0.00085) % 1, flash = beat < 0.035 || (beat > 0.07 && beat < 0.105) ? 1 : 0;
    field.flash = flash * dark;
    const { uSkyOwn: { value: own }, uSkyOwnWing: { value: wing }, uSkyOwnNose: { value: nose } } = this.uniforms;
    const e = rt.flight?.playerRig?.matrixWorld.elements, left = rt.foot?.on === true && !AT_IT.has(rt.foot.mode); // FOOT: who has left it is himself where the flight is: no hull stands there, and what is near him is the ground
    this.uniforms.uSkyNear.value = left ? 0 : CABIN_M;
    if (pos && e) {
      const { spanM: span, lengthM: long } = aircraftFacts(useFlyStore.getState().aircraftId), slim = span > 1.6 * long;
      own.set((pos.x - rt.origin.anchor.x - cam.position.x) / k, pos.y - cam.position.y, (pos.z - rt.origin.anchor.z - cam.position.z) / k, left || rt.flightState?.view.inside ? 0 : 1);
      _v.set(e[0] / k, e[1], e[2] / k).setLength(span / 2); wing.set(_v.x, _v.y, _v.z, (slim ? 0.08 * span : Math.min(0.3 * long, 5.5 + 0.04 * span)) / 2);
      _v.set(-e[8] / k, -e[9], -e[10] / k).setLength(long / 2); nose.set(_v.x, _v.y, _v.z, 0.5 + 0.05 * long);
    }
    for (const l of at) l.w = 0.010 * inCloud * dark * dark;
    if (at[0].w <= 1e-4 || !pos || !quaternion) return;
    const half = aircraftFacts(useFlyStore.getState().aircraftId).spanM / 2, a = rt.origin.anchor, eye = cam.position;
    [[-half, 0, 1], [half, 0, 1], [0, 1.1, 1.5]].forEach((p, i) => {
      _v.set(...p).applyQuaternion(quaternion);
      at[i].set(_v.x + (pos.x - a.x - eye.x) / k, _v.y + pos.y - eye.y, _v.z + (pos.z - a.z - eye.z) / k, at[i].w);
    });
    const white = 3.2 * flash;
    hue[0].set(0.55 + white, 0.05 + white, 0.03 + white * 1.05);
    hue[1].set(0.03 + white, 0.42 + white, 0.16 + white * 1.05);
    hue[2].set(1.7, 0.10, 0.05).multiplyScalar(Math.max(0, Math.sin(performance.now() * 0.0062)) ** 6);
  }

  /** From a pixel to a ray. */
  lensOf(cam, bend, k) {
    const u = this.uniforms, p = this.lens.copy(cam.projectionMatrix).elements, { x, z } = cam.position;
    // IMAGE shifts the picture by a part of a pixel each frame. The clouds are traced and kept unshifted, or their past would be read anew off its own grid every time.
    p[8] -= 2 * shake.x;
    p[9] -= 2 * shake.y;
    u.uSkyLens.value.set(1 / p[0], 1 / p[5], p[8], p[9]);
    u.uSkyProjZ.value.set(p[10], p[14], this.renderer.capabilities.reversedDepthBuffer ? 1 : 0, Math.sqrt((2 * Math.max(0, cam.position.y)) / 6371000));
    const e = u.uSkyTrue.value.setFromMatrix4(cam.matrixWorld).elements;
    for (const i of [0, 2, 3, 5, 6, 8]) e[i] /= k;
    u.uSkyCurve.value.set((x - bend.cx) / k, (z - bend.cz) / k, bend.k * k * k, 0);
  }

  /** Everything that follows from the camera. Returns true when the last picture is no guide to this one. */
  camera3d(cam, field, rt) {
    const u = this.uniforms, bend = getBend(), k = field.k, anchor = rt.origin.anchor, past = this.past;
    this.lensOf(cam, bend, k);
    u.uSkyClear.value = rt.stage?.clearRadiusM ?? 0;
    const { x, y, z } = cam.position, abs = [x + anchor.x, z + anchor.z], air = field.airOf(abs[0], abs[1]);
    u.uSceneEye.value.set(x, y, z);
    u.uSceneBend.value.set(bend.cx, bend.cz, bend.k, k);
    u.uSkyCurve.value.set((x - bend.cx) / k, (z - bend.cz) / k, bend.k * k * k, y - field.base);
    u.uSkyAir.value.set(mod(air[0], TILE_M), mod(air[1], TILE_M), mod(air[0], SHADE.spanM), mod(air[1], SHADE.spanM));
    // As high as the clouds stand that lie within the light volume's reach: a storm fifty kilometres off would make it coarse for the heap one flies past.
    // It changes in steps, and then the whole volume is drawn at once.
    let top = field.layer.tall * 1.12 + 140; const reach = this.tall > 1.3 * top ? 26000 : 22000;
    if (field.storms.placed) for (const c of field.storms.cells) if (c.top > 700 && Math.hypot(c.x - air[0], c.z - air[1]) - 2 * c.radius < reach) top = Math.max(top, c.top * 1.05 + 260);
    top += 60;
    if (Math.abs(top / this.tall - 1) > 0.04) { this.tall = top; this.anew = true; }
    top = this.tall;
    u.uSkyShadeAt.value.set(u.uSkyAir.value.z / SHADE.spanM, u.uSkyAir.value.w / SHADE.spanM, -100, 1 / (top + 100));
    if (this.high) {
      u.uSkyHighMap.value = this.high;
      field.shown = field.shown || past.eye ? Math.min(1, field.shown + 0.01) : 1; // they fade in when they come late
    }
    const [sx, sz] = field.drift;
    u.uSkyHighAt.value.set((air[0] + sx) / HIGH_TILE_M, (air[1] + sz) / HIGH_TILE_M, ((air[0] + 0.5 * sx) * 2.3) / HIGH_TILE_M, ((air[1] + 0.5 * sz) * 2.3) / HIGH_TILE_M);
    field.write(u, air);
    field.land.place(u, abs[0], abs[1], k, field.base);
    this.city.update(u.uSkyCityAt.value, abs[0], abs[1], k, rt.cinemaEnvironment?.night ?? 0);
    u.base.value = field.base;
    u.thickness.value = field.layer.top;
    u.metricScale.value = k;
    u.eye.value.copy(cam.position);
    u.cloudMix.value = u.uSkyMix.value;

    const cutAt = rt.flightState?.view.cut, m = cam.matrixWorld.elements;
    let cut = !past.eye || past.epoch !== field.epoch || past.cut !== cutAt;
    if (!cut) {
      const moved = Math.hypot(abs[0] - past.eye[0], (y - past.y) * k, abs[1] - past.eye[1]) / k;
      cut = moved > 600 || m[8] * past.back[0] + m[9] * past.back[1] + m[10] * past.back[2] < 0.9 * Math.hypot(m[8], m[9], m[10]) * Math.hypot(...past.back);
      u.uPastClip.value.copy(past.clip);
      u.uPastBend.value.copy(past.bend);
      u.uPastShift.value.set(anchor.x - past.anchor[0] + past.eye[0] - abs[0] + (air[0] - past.air[0]) * k, anchor.z - past.anchor[1] + past.eye[1] - abs[1] + (air[1] - past.air[1]) * k);
    }
    Object.assign(past, { eye: abs, y, air, anchor: [anchor.x, anchor.z], back: [m[8], m[9], m[10]], epoch: field.epoch, cut: cutAt });
    past.clip = (past.clip ?? new Matrix4()).multiplyMatrices(this.lens, cam.matrixWorldInverse);
    past.bend = (past.bend ?? new Vector4()).copy(u.uSceneBend.value);
    return cut;
  }

  dispose() {
    this.renderer?.domElement.removeEventListener('webglcontextlost', this.lost);
    this.programWarm.dispose();
    this.city.dispose();
    this.pano.dispose();
    this.fall.dispose();
    this.noise.dispose();
    this.shade.dispose();
    this.trace.dispose();
    this.march.dispose();
    this.beam.dispose();
    for (const h of this.history) h.dispose();
    for (const m of Object.values(this.materials)) m.dispose();
    this.uniforms.uSkyMap.value?.dispose();
    this.uniforms.uSkyTops.value?.dispose();
    this.clear.dispose();
    const rt = this.runtime;
    if (rt.sky?.field.pass === this) rt.sky.field.pass = null;
    if (rt.cloudWarm === this.programWarm.state) {
      delete rt.cloudWarm;
      delete rt.retryCloudWarm;
    }
    delete rt.immersiveClouds;
  }
}

export const createSkyPass = (camera, runtime) => new SkyPass(camera, runtime);
