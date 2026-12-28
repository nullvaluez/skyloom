import { Color, DepthTexture, FloatType, HalfFloatType, NoToneMapping, UnsignedByteType, Vector2, Vector4, WebGLRenderTarget } from 'three';
import { useFlyStore } from '@/stores/fly-store';
import { createComposerPreflight } from '../../composer-preflight';
import { readReducedMotion } from '../../immersive';
import { graphicsReviewOn } from '../../satellite-visuals';
import { registerComposer } from '../../step-safe';
import { revealCovered } from '../../one-reveal-state';
import { getTrueScaleK } from '../../true-scale.js';
import { FINISH_IMAGE_CFG } from '../../finish-line.js';
import { cockpitFrame } from '../cockpit/scene-pass.js';
import { playerSettings } from '../screens/player-settings.js';
import { flushFrameBlock, frameData } from './frame-block.js';
import { createDisplay } from './display.js';
import { createLegacyHosts } from './legacy-hosts.js';
import { createOcclusion, onFoot } from './occlusion.js';
import { MOVER, followTraffic, setMover, tagMover, updateMovers } from './movers.js';
import { createNative } from './native.js';
import { createResolve } from './resolve.js';
import { createScale } from './scale.js';
import { lockAlpha } from './shader-gate.js';
import { NIGHT, expose, picture, skylightOff, withOwnLight } from './skylight.js';
import { runStages } from './stages.js';
import { createFar, createStill, photoCamera, throughLens } from './still.js';
import { showVeil } from './veil.js';
import { beginView, cutHistory, flyView, jitterOff, jitterOn, lastCutReason, outputPhase, sampling } from './view.js';
import { beat } from '../pace/beat.js';

const target = (name, depth = false) => {
  const t = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: depth, depthTexture: depth ? new DepthTexture(1, 1, FloatType) : null });
  t.texture.name = name;
  return t;
};
/** The gathered picture, and beside it what the resolve knows of each pixel: the share of a moving body, how fast it goes. */
const pastTarget = (name) => {
  const t = new WebGLRenderTarget(1, 1, { count: 2, type: HalfFloatType, depthBuffer: false });
  t.textures[0].name = name; Object.assign(t.textures[1], { name: `${name}-side`, type: UnsignedByteType });
  return t;
};
const fit = (t, w, h) => { if (t.width !== w || t.height !== h) t.setSize(w, h); };

const PHOTO_SAMPLES = 16, PHOTO_PIXELS = 8e6; // a picture somebody asks for now; larger ones are drawn finer by their many samples
const REST_SAMPLES = 96, HIDDEN = 12; // photo mode at rest: how far the picture remembers; samples of an open lens before it is shown
const SPAN_M = 12; // half of the player's aircraft, as its shadow lies on the ground
const SHUTTER_S = 0.7 / 60; // open at the full setting; half of it is the default
let fixed = Number(FINISH_IMAGE_CFG.scale) || 0; // review only: one render scale for the page
const REBUILD = FINISH_IMAGE_CFG.rebuild !== false; // review only: false draws every frame on its own, unjittered

/**
 * One frame from the scene to the canvas (audit/image.md, section 4). It
 * replaces the composer; the facade below is what preflight, photo mode and
 * the lounge know the composer by.
 */
export function createImagePipeline({ gl, scene, camera, runtime }) {
  const scenes = [target('fly-scene-a', true), target('fly-scene-b', true)];
  const work = [target('fly-work-a'), target('fly-work-b')];
  const past = [pastTarget('fly-past-a'), pastTarget('fly-past-b')];
  const native = target('fly-native', true);
  const hosts = createLegacyHosts({ gl, scene, camera, runtime, depthTexture: scenes[0].depthTexture });
  const reversed = gl.state.buffers.depth.getReversed(), resolve = createResolve(reversed), stills = createStill(), occlusion = createOcclusion(reversed);
  const layer = createNative(reversed);
  const scale = createScale(gl), display = createDisplay();
  const out = new Vector2(), clearColor = new Color(), noAnchor = { x: 0, z: 0 }, cast = { x: 0, y: 0, z: 0 }, shadow = new Vector4();
  let at = 0, was = 0, lastPlace = '', disposed = false, wanted = null, shown = camera; // wanted: the size of a picture that is not the canvas'

  const facade = {
    passes: [], depthTexture: native.depthTexture,
    get inputBuffer() { return scenes[at]; },
    get outputBuffer() { return work[0]; },
    setSize() {}, // the drawing buffer is asked every frame
    // The same camera with another near plane, between towers for one, is no cut: the rebuild knows both depths.
    setMainCamera(c) { hosts.setCamera(c); if (c !== shown) cutHistory('camera'); shown = c; },
    render: (dt) => { if (dt === 0) photo(); else frame(camera, dt); },
  };
  const preflight = createComposerPreflight(gl, scene, camera, facade);
  const listPasses = () => {
    facade.passes = [...occlusion.quads, hosts.aerial, hosts.clouds, hosts.overlay, ...resolve.quads, stills.quad, ...layer.quads, ...display.quads].filter(Boolean);
    preflight.invalidatePosts();
  };

  const main = {
    owner: facade, frames: 0, enabled: true, applyDpr: null, preflight: preflight.state,
    canStageTerrain: (model) => preflight.canStageTerrain(model), holds: preflight.holds, whole: preflight.whole, waits: preflight.waits, ahead: () => preflight.ahead(),
  };
  gl.__flyMainDraw = main;
  gl.toneMapping = NoToneMapping;
  const unregister = registerComposer(facade);
  const restored = () => { cutHistory('context'); scale.reset(); };
  gl.domElement.addEventListener('webglcontextrestored', restored);
  window.__flyComposer = facade;
  (window.__flyStats ??= {}).composerWarm = preflight.state;

  /** The three clears by hand: three's own would come after the cockpit's depth. */
  function clear(color, depth) {
    const { buffers } = gl.state;
    buffers.depth.setTest(true); buffers.depth.setMask(true); buffers.color.setMask(true);
    if (color) gl.setClearColor(gl.getClearColor(clearColor), gl.getClearAlpha());
    gl.clear(color, depth, false);
  }

  function sizes(s) {
    if (wanted) out.copy(wanted); else gl.getDrawingBufferSize(out);
    const even = (v) => Math.max(2, 2 * Math.round((v * s) / 2));
    const size = { scale: s, outW: out.x, outH: out.y, renderW: s === 1 ? out.x : even(out.x), renderH: s === 1 ? out.y : even(out.y) };
    if (past[0].width !== out.x || past[0].height !== out.y) {
      for (const t of [...past, native]) t.setSize(out.x, out.y);
      cutHistory('output size');
    }
    // Only the target this frame draws into: the other one still holds last frame's depth.
    for (const t of [scenes[at], ...work]) fit(t, size.renderW, size.renderH);
    hosts.setSize(size.renderW, size.renderH);
    return size;
  }

  /** still: { i, most, lens }, sample i of a held picture (still.js). toCanvas false: gather only. */
  function draw(cam, dt, s, still = null, toCanvas = true) {
    const { autoClear, autoClearColor, autoClearDepth, autoClearStencil } = gl, back = still?.lens && throughLens(cam, still.lens, still.i);
    try { gather(cam, dt, s, still, toCanvas); } finally {
      jitterOff(cam); back?.(); lockAlpha(false);
      Object.assign(gl, { autoClear, autoClearColor, autoClearDepth, autoClearStencil });
      gl.setRenderTarget(null);
    }
  }

  function gather(cam, dt, s, still, toCanvas) {
    if (!still) at ^= 1; // the rebuild compares with last frame's depth, a held picture has none
    const size = sizes(s), sceneTarget = scenes[at], before = scenes[at ^ 1];
    const anchor = runtime.origin?.anchor ?? noAnchor;
    beginView(cam, anchor, dt, size, still ? still.i : -1);
    if (!runtime.cinemaEnvironment) skylightOff();
    expose(cam, dt, flyView.cut);
    display.sun.disc(picture.sun);
    flushFrameBlock();
    let color = sceneTarget;
    const ctx = {
      gl, scene, camera: cam, runtime, view: flyView, depth: sceneTarget.depthTexture, target: work[0],
      get color() { return color.texture; },
      swap() { color = ctx.target; ctx.target = work[color === work[0] ? 1 : 0]; },
    };

    // The world. Its alpha says which body a pixel belongs to, so nothing transparent may write there.
    if (REBUILD) jitterOn(cam);
    gl.autoClear = gl.autoClearColor = gl.autoClearDepth = gl.autoClearStencil = false;
    lockAlpha(true);
    gl.setRenderTarget(sceneTarget);
    clear(true, true);
    const world = { ...ctx, color: null, target: sceneTarget, swap: null };
    runStages(100, 300, world);
    const cockpit = cockpitFrame.current;
    if (cockpit) withOwnLight(() => cockpit.depth(gl, sceneTarget));
    gl.setRenderTarget(sceneTarget);
    // The next picture shows the same world again: what has no program yet is left out of this one, and nobody stands still for it (pace/submit.js).
    const lane = gl.__flyPace;
    if (lane) { lane.patient = cam; lane.left = 0; }
    try { gl.render(scene, cam); } finally { if (lane) lane.patient = null; }
    if (cockpit) withOwnLight(() => cockpit.color(gl, sceneTarget));
    runStages(300, 400, world);
    lockAlpha(false);

    // Occlusion, haze, clouds.
    gl.autoClear = gl.autoClearColor = gl.autoClearDepth = gl.autoClearStencil = true;
    const pass = (p) => { p.render(gl, color, ctx.target, dt); if (p.needsSwap) ctx.swap(); };
    if (occlusion.on) { (onFoot.light ?? occlusion).render(gl, { color: sceneTarget.texture, depthTexture: ctx.depth, target: ctx.target, projection: cam.projectionMatrix, anchor }); ctx.swap(); }
    runStages(400, 500, ctx);
    // setDepthTexture() of an effect pass compiles it anew.
    if (hosts.aerial) { hosts.aerial.fullscreenMaterial.uniforms.depthBuffer.value = ctx.depth; pass(hosts.aerial); }
    if (hosts.clouds) { hosts.clouds.setDepthTexture(ctx.depth); if (hosts.clouds.uniforms.uSkyTag) hosts.clouds.uniforms.uSkyTag.value = sceneTarget.texture; pass(hosts.clouds); }
    runStages(500, 700, ctx);
    jitterOff(cam);

    // The rebuild.
    gl.autoClear = false;
    const rig = runtime.flight?.playerRig;
    if (rig) { rig.updateWorldMatrix(true, false); setMover(MOVER.PLAYER, rig.matrixWorld); }
    // Where the aircraft throws its shadow, and how far it went since the last picture.
    const k = getTrueScaleK(), at3 = rig?.matrixWorld.elements, out = runtime.foot?.on ? runtime.foot.caster : null; // FOOT: who has left it throws the shadow that is looked at
    const x = out ? out.center.x / k : at3 ? (at3[12] + anchor.x) / k : 0, y = out ? out.center.y : at3?.[13] ?? 0, z = out ? out.center.z / k : at3 ? (at3[14] + anchor.z) / k : 0, went = Math.hypot(x - cast.x, y - cast.y, z - cast.z);
    shadow.set(x - (cam.position.x + anchor.x) / k, y - cam.position.y, z - (cam.position.z + anchor.z) / k, (out || at3) && !flyView.cut && went > (out ? 0.05 : 0.15) && went < 60 ? (out ? out.radius / k : SPAN_M) + went : 0);
    Object.assign(cast, { x, y, z });
    const bodyCount = followTraffic(runtime.traffic?.items, runtime.flight?.pos, cam, anchor, k);
    updateMovers(flyView.view, flyView.projection, flyView.cut);
    const now = past[was ^ 1], history = past[was];
    if (still || !REBUILD) stills.gather(gl, { color: color.texture, scene: sceneTarget, history, target: now, most: still?.most ?? 0 });
    else {
      const u = hosts.clouds?.uniforms;
      resolve.render(gl, {
        color: color.texture, scene: sceneTarget, before, history, target: now, fresh: flyView.cut, reactive: false, night: runtime.cinemaEnvironment?.night ?? 0, grey: 0.18 / picture.exposure, bodyCount, shadow, toSun: frameData.sunDir,
        cloud: hosts.clouds?.target.texture ?? null, cloudAt: hosts.clouds?.cloudDepth ?? null, layerY: u ? u.base.value + 0.35 * u.thickness.value - cam.position.y : 0,
      });
    }
    was ^= 1;
    if (toCanvas) finish(ctx, sceneTarget, now);
  }

  /** What is drawn once, on the rebuilt picture: things in the air, glass, the display chain, symbols. */
  function finish(ctx, sceneTarget, rebuilt) {
    const v = flyView;
    outputPhase();
    flushFrameBlock();
    gl.setRenderTarget(native);
    clear(false, true);
    // An eye that is still, a held picture and a cut have no speed.
    // FLIGHT: fast and low the shutter stays open longer and the trails may grow: the ground streams, what one flies toward stands.
    const race = runtime.flightState?.race ?? 0;
    const shutter = v.cut || v.dt <= 0 || readReducedMotion() ? 0 : (playerSettings().motionBlur * SHUTTER_S * (1 + 1.8 * race) * (picture.foot?.shutter ?? 1)) / v.dt;
    layer.render(gl, { rebuilt, scene: sceneTarget, view: v, jitter: REBUILD, shutter, long: 1 + 5 * race, target: native });
    const on = { ...ctx, color: null, swap: null, target: native, depth: native.depthTexture };
    showVeil(hosts.clouds);
    runStages(700, 850, on);
    hosts.overlay?.render(gl, native);
    runStages(850, 1000, on);
    display.render(gl, native, runtime.cinemaEnvironment, beat.holds);
    if (beat.holds) beat.canvas(() => develop(on)); else runStages(1000, Infinity, { ...on, target: null });
  }

  /** FINISH_STEADY: the canvas itself, when the picture is shown (pace/beat.js). */
  function develop(on) {
    const { autoClear } = gl; gl.autoClear = false;
    try { display.show(gl); runStages(1000, Infinity, { ...on, target: null }); } finally { gl.autoClear = autoClear; gl.setRenderTarget(null); }
  }

  /**
   * The ground asks for its tiles when it is drawn (three-tile updates with the renderer). On a first visit nothing is drawn for some fifteen
   * seconds, until the first programs are linked, and the ground, which the curtain waits for, had not asked for one tile by then. So a held frame asks.
   */
  function groundAhead(cam) {
    const map = runtime.engine?.map;
    if (!map?.isLOD || !map.autoUpdate || !map.parent) return;
    scene.updateMatrixWorld(); cam.updateMatrixWorld();
    map.update(cam);
  }

  function frame(cam, dt) {
    if (disposed || wanted || gl.getContext().isContextLost()) return;
    if (runtime.map?.covers || runtime.lastPictureUntil > performance.now()) return; // SCREENS: the map hides the world, which stands still under it; ARRIVAL: the last picture stays while one climbs into the cloud
    if (hosts.configure() || !facade.passes.length) { hosts.setCamera(cam); listPasses(); }
    tagMover(runtime.flight?.playerRig, MOVER.PLAYER); // before the preflight sees a new part, so that it compiles once
    // A frame held for a shader keeps the last picture on the canvas.
    if (!preflight.prepare()) { groundAhead(cam); return; }
    const apply = main.applyDpr; main.applyDpr = null; apply?.();
    // A warp, a cut FLIGHT counts, or the step into and out of a seat: nothing on the screen stays.
    const place = `${useFlyStore.getState().warpEpoch}/${runtime.flightState?.view?.cut ?? ''}/${!!cockpitFrame.current && !cockpitFrame.current.outside}`; // FOOT: what one sees of oneself out of the aircraft comes and goes without a cut
    if (place !== lastPlace) { lastPlace = place; cutHistory('warp, view or seat'); }
    preflight.beforeRender();
    scale.begin(useFlyStore.getState().warpEpoch, revealCovered());
    try {
      const rest = atRest(cam);
      draw(cam, dt, fixed || scale.current(gl.getDrawingBufferSize(out)), rest, !rest?.hidden);
      preflight.didRender();
      main.frames++;
      if (photoCamera.snap) { const snap = photoCamera.snap; photoCamera.snap = null; beat.canvas(() => snap(gl.domElement)); }
    } finally {
      scale.end(dt);
      preflight.afterRender();
      if (beat.holds) gl.getContext().flush(); // the card begins now, not when the picture is shown
    }
  }

  /** Photo mode asks for a picture now: many samples of the held view, gathered before it returns. */
  function photo() {
    if (disposed) return;
    gl.getDrawingBufferSize(out);
    const s = Math.min(1, Math.sqrt(PHOTO_PIXELS / (out.x * out.y)));
    for (let i = 0; i < PHOTO_SAMPLES; i++) draw(camera, 0, s, { i, most: i ? Infinity : 0 }, i === PHOTO_SAMPLES - 1);
    cutHistory('photo');
  }

  /** Photo mode holds the world. While the view rests too, its picture goes on gathering; what still streams in fades in. */
  const rest = { key: '', i: 0 };
  function atRest(cam) {
    const s = useFlyStore.getState(), { lens } = photoCamera;
    if (s.cameraMode !== 'photo') { rest.key = ''; return null; }
    const key = `${cam.matrixWorld.elements.map((v) => v.toFixed(4))}/${cam.projectionMatrix.elements[5]}/${lens?.radiusM}/${lens?.focusM}/${picture.sunDeg.toFixed(2)}`;
    if (key !== rest.key) { rest.key = key; rest.i = -8; }
    const i = rest.i++;
    if (i < 0) return null; // so many frames it must stand first
    return { i: i % 1024, lens, most: lens && !i ? 0 : REST_SAMPLES, hidden: !!lens && i < HIDDEN };
  }

  /** still.js renderStill: gathered a few samples a frame, developed at the end; the canvas keeps its picture meanwhile. */
  async function take({ width, height, samples = 64, lens = null, fovDeg = 0, each = null }) {
    if (wanted || disposed) throw new Error('The camera is busy.');
    const { aspect, fov } = camera, ratio = gl.getPixelRatio(), css = gl.getSize(new Vector2()), photo = document.createElement('canvas');
    wanted = new Vector2(width, height);
    try {
      camera.aspect = width / height; if (fovDeg) camera.fov = fovDeg;
      camera.updateProjectionMatrix();
      const s = Math.min(1, Math.sqrt(PHOTO_PIXELS / (width * height)));
      for (let i = 0; i < samples; i++) {
        if (i === samples - 1) { gl.setPixelRatio(1); gl.setSize(width, height, false); }
        each?.(i, samples); // SPOTTERS: every sample may be another instant of an open shutter
        draw(camera, 0, s, { i, lens, most: i ? Infinity : 0 }, i === samples - 1);
        if (gl.getContext().isContextLost()) throw new Error('The graphics context was lost while taking the picture.');
        if (i % 4 === 3 && i < samples - 1) await new Promise(requestAnimationFrame);
      }
      Object.assign(photo, { width, height });
      photo.getContext('2d').drawImage(gl.domElement, 0, 0);
    } finally {
      wanted = null; rest.key = '';
      camera.aspect = aspect; camera.fov = fov; camera.updateProjectionMatrix();
      gl.setPixelRatio(ratio); gl.setSize(css.x, css.y, false);
      cutHistory('photo');
      if (!disposed) facade.render(0);
    }
    return photo;
  }
  photoCamera.take = take;
  const distances = createFar();
  /** Right after a picture, before the next one: how far its points are (still.js createFar). */
  photoCamera.far = (width, height) => distances.read(gl, { depth: native.depthTexture, projection: flyView.projection.elements, width, height, from: [native.width, native.height] });

  if (graphicsReviewOn()) {
    window.__flyImage = {
      view: flyView, scale, cut: cutHistory, lastCut: lastCutReason, targets: { scenes, work, past, native },
      tune: { ...resolve.uniforms, uCrisp: layer.uniforms.uCrisp, sampling }, light: frameData, picture, night: NIGHT, display, occlusion, renderStill: take, far: photoCamera.far, fixed(v) { fixed = v; }, newest: () => past[was],
      /** n samples of the held view, averaged at full size: what a frame should look like. */
      truth(n = 64) { for (let i = 0; i < n; i++) draw(camera, 0, 1, { i, most: i ? Infinity : 0 }, i === n - 1); cutHistory('truth'); },
    };
  }

  return {
    frame,
    dispose() {
      disposed = true;
      gl.domElement.removeEventListener('webglcontextrestored', restored);
      unregister(); preflight.dispose(); hosts.dispose(); resolve.dispose(); stills.dispose(); layer.dispose(); display.dispose(); occlusion.dispose(); scale.dispose();
      for (const t of [...scenes, ...work, ...past, native]) { t.depthTexture?.dispose(); t.dispose(); }
      if (gl.__flyMainDraw === main) delete gl.__flyMainDraw;
      if (photoCamera.take === take) photoCamera.take = photoCamera.far = photoCamera.snap = null;
      distances.dispose();
      if (window.__flyComposer === facade) delete window.__flyComposer;
    },
  };
}
