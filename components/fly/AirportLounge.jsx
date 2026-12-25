'use client';
// Observation lounge — mounts the room (lib/fly/airport-lounge.js) while an
// airport observation is open. OUTSIDE worldRoot: the group subtracts the
// origin anchor itself, carries rotation.y = the room heading and scale
// (k, 1, k), so room-local metres land in scene units.
//
// Per frame (-40, after FlyScene's -50 camera update): place the room, run the
// interior lighting model (room-shading.js), ease the lounge exposure bias,
// redraw the boards (<= 1 Hz), drive the glass and steam overlays, publish
// the room's inverse transform for the indoor fixes (rain cull, cloud-shadow
// exclusion, N8AO sizing), prewarm the programs once the cascade rig has
// adopted the materials, and refresh the interior reflection probe when the
// light changes enough to show.
//
// StrictMode-safe (effects run twice in dev): the resource is created in
// useMemo, every effect undoes exactly what it did, and dispose() releases GPU
// resources only (R3F owns the parenting through <primitive>).
import { ObservatoryInstruments } from './ObservatoryInstruments';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Matrix4, Scene, Vector3, WebGLRenderTarget } from 'three';
import { useFlyStore } from '@/stores/fly-store';
import { createAirportLounge } from '@/lib/fly/airport-lounge';
import { noRoomYet, offerPlan, roomMaps, roomPlan } from '@/lib/fly/lounge/room-store';
import { loadBake } from '@/lib/fly/lounge/room-ao';
import { updateRoomShading } from '@/lib/fly/lounge/room-shading';
import { InteriorProbe } from '@/lib/fly/lounge/lounge-probe';
import { roomVariant } from '@/lib/fly/lounge/room-plan';
import { registerSkyOverlay } from '@/lib/fly/sky-overlay-pass';
import { getR25Sky } from '@/lib/fly/r25-sky';
import { toSceneDir } from '@/lib/fly/true-scale';
import { ROOM_LOOK } from '@/lib/fly/observation-config';
import { binocularDisplay, binocularMeterStops, loungeFidelity, loungeFidelityOn } from '@/lib/fly/lounge-fidelity';
import { cinemaOn } from '@/lib/fly/cinema-policy';
import { isMobileGraphicsClass } from '@/lib/fly/device-class';
import { reachableCinemaCascades } from '@/lib/fly/cinema-profile-prewarm';
import { invalidateRoomProfiles, warmRoomProfiles } from '@/lib/fly/lounge/room-prewarm';
import { createRoomWarmLifecycle } from '@/lib/fly/lounge/room-lifecycle.mjs';
import { compileSceneAsync } from '@/lib/fly/compile-scene-safe';
import { SUN_MAPS_ON } from '@/lib/fly/finish/light/gate';
import { loungeVariant } from '@/lib/fly/ops-flags';

const _key = new Vector3();
const _view = new Vector3();
const _eye = new Vector3();
const glassMeter = loungeFidelityOn() ? loungeFidelity() : null;
const ease = (from, to, dt, sec) => from + (to - from) * (1 - Math.exp(-Math.max(0, dt) / sec));
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The overlay pass compiles against a lightless holder: warm the same key. */
let _overlayWarm = null;
function overlayWarmScene() {
  _overlayWarm ??= new Scene();
  return _overlayWarm;
}

// One room a variant for the whole session (its GPU half too: about 45 MB): the second visit finds it as the first one left it.
const rooms = new Map();
async function roomAhead(gl, variant) {
  if (!rooms.has(variant)) {
    const { room, bake } = await roomPlan(variant);
    if (!rooms.has(variant)) {
      const resource = createAirportLounge({ variant, room });
      if (bake) resource.attachAO(bake, true);
      rooms.set(variant, { resource, shaded: !!bake, maps: null });
    }
  }
  const made = rooms.get(variant);
  roomMaps(gl, variant).catch(() => {}); // asked for; Room attaches them
  return made;
}
/** The room's own programs, asked for under a target like the frame's. */
function linkRoom(gl, resource, camera, scene, target) {
  const before = gl.getRenderTarget();
  try {
    gl.setRenderTarget(target);
    return [compileSceneAsync(gl, resource.group, camera, scene), compileSceneAsync(gl, resource.glass.mesh, camera, overlayWarmScene()), compileSceneAsync(gl, resource.steam.mesh, camera, overlayWarmScene())];
  } finally { gl.setRenderTarget(before); }
}
/** What the lounge will be drawn with, linked while its guest still reads the list of airports. The maps change no program. */
async function linkAhead(gl, scene, camera, variant, { resource }) {
  if (!scene.environment) return;
  const target = new WebGLRenderTarget(1, 1);
  await Promise.allSettled([...linkRoom(gl, resource, camera, scene, target), roomMaps(gl, variant)]);
  target.dispose();
}

function Room({ runtime, variant, made }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const { resource } = made;
  const probe = useMemo(() => new InteriorProbe(ROOM_LOOK.probeSize), []);
  const st = useRef(null);
  if (!st.current) {
    const lifetime = createRoomWarmLifecycle();
    st.current = {
      maps: false, warm: 'pending', warmRT: null, exposure: 0, hidden: false, probeAt: -Infinity,
      probeKey: null, probeDirty: true, shade: {}, inverse: new Matrix4(), started: performance.now(),
      lifetime, programWarm: lifetime.state,
    };
  }

  // GPU-baked surface maps, attached before the cascade rig or the prewarm
  // ever see the materials.
  useLayoutEffect(() => {
    const state = st.current, life = state.lifetime;
    life.activate();
    const rebuild = ({ preserveReveal = false, anew = false } = {}) => {
      life.reset('texture-bake', { preserveReveal });
      const token = life.current();
      state.maps = false; state.warm = 'pending';
      state.programWarm.textureStatus = 'baking';
      // attachMaps replaces/disposes live materials, so it must follow any
      // pending shader poll which still owns those material programs.
      return Promise.all([roomMaps(gl, variant, anew), life.afterPending()]).then(([next]) => {
        if (!life.valid(token) || state.contextLost) return;
        if (made.maps !== next) { resource.attachMaps(next.maps); made.maps = next; }
        state.maps = true; state.textureBytes = next.bytes;
        state.programWarm.textureStatus = 'ready';
        state.probeDirty = true; state.probeKey = null;
      }).catch((error) => {
        if (!life.valid(token)) return;
        // An explicit reduced entry can still show the original untextured
        // material path. Keep the failed bake truthful and retryable.
        resource.attachMaps({}); made.maps = null;
        state.textureBytes = 0; state.warm = 'failed';
        state.programWarm.textureStatus = 'failed';
        life.fail(error, 'texture-bake-error');
      });
    };
    state.rebuildMaps = rebuild;
    const lost = () => {
      state.contextLost = true; state.maps = false; state.warm = 'pending';
      life.reset('context-lost');
      invalidateRoomProfiles(gl);
    };
    const restored = () => {
      state.contextLost = false;
      invalidateRoomProfiles(gl);
      rebuild({ anew: true });
    };
    gl.domElement.addEventListener('webglcontextlost', lost);
    gl.domElement.addEventListener('webglcontextrestored', restored);
    rebuild();
    return () => {
      gl.domElement.removeEventListener('webglcontextlost', lost);
      gl.domElement.removeEventListener('webglcontextrestored', restored);
      state.rebuildMaps = null;
      life.deactivate(() => {
        probe.dispose();
        state.warmRT?.dispose(); state.warmRT = null;
      });
    };
  }, [gl, resource, probe, variant, made]);

  // The offline AO bake (fetched once per session).
  useEffect(() => {
    if (made.shaded) return undefined;
    let live = true;
    loadBake(variant).then((bake) => {
      if (!live || !bake) return;
      const ok = resource.attachAO(bake);
      made.shaded = ok;
      st.current.probeDirty = true;
      if (!ok && process.env.NODE_ENV === 'development') console.warn('[lounge] AO bake does not match the room geometry: run node scripts/build-lounge-ao.mjs');
    });
    return () => { live = false; };
  }, [resource, variant, made]);

  // Glass and steam draw after the cloud composite.
  useEffect(() => {
    const offGlass = registerSkyOverlay(resource.glass.mesh);
    const offSteam = registerSkyOverlay(resource.steam.mesh);
    return () => { offGlass(); offSteam(); };
  }, [resource]);

  // Indoor fixes read this (PrecipLayer, the cloud composite, the N8AO rig).
  useEffect(() => {
    const state = st.current;
    const publish = { active: false, shown: false, opacity: 0, inverse: state.inverse, envelope: roomVariant(variant).envelope, aoRadius: ROOM_LOOK.ao.radius, aoIntensity: ROOM_LOOK.ao.intensity, weight: 0,
      programWarm: state.programWarm,
      bypassWarm: (reason) => state.lifetime.bypass(reason),
      retryWarm() {
        if (!['failed', 'bypassed'].includes(state.programWarm.status)) return false;
        if (state.programWarm.textureStatus === 'failed' || !state.maps) state.rebuildMaps?.({ preserveReveal: true });
        else { state.lifetime.reset('retry', { preserveReveal: true }); state.warm = 'pending'; }
        return true;
      },
    };
    runtime.loungeRoom = publish;
    return () => {
      if (runtime.loungeRoom === publish) delete runtime.loungeRoom;
      runtime.loungeExposureStops = 0;
      if (glassMeter) binocularDisplay.density = 0;
    };
  }, [runtime, variant]);

  useFrame((frame, dt) => {
    const s = st.current;
    const w = runtime.airportWatch, seat = w?.seat;
    const group = resource.group;
    const pub = runtime.loungeRoom;
    if (pub) pub.instrumentMaterial = resource.materials.metal;
    if (!seat || !w.active) {
      group.visible = false;
      if (glassMeter) binocularDisplay.density = 0;
      if (pub) { pub.active = false; pub.shown = false; pub.opacity = 0; }
      return;
    }
    const camera = frame.camera;
    group.position.set(seat.x - runtime.origin.anchor.x, seat.y, seat.z - runtime.origin.anchor.z);
    group.rotation.set(0, w.roomHeading, 0);
    group.scale.set(w.frame.k, 1, w.frame.k);
    group.updateMatrixWorld(true);
    camera.updateMatrixWorld();

    // Binoculars focus at infinity. As the twin-lens mask rises
    // (optics.amount, 0..1, owned by the watch runtime) the room defocuses
    // away — frames, furniture, glass and steam dissolve together — and is
    // hidden outright once the mask is up. Without optics (an older runtime)
    // the field of view stands in, with hysteresis.
    let amount = w.optics?.amount;
    if (!Number.isFinite(amount)) {
      if (camera.fov < ROOM_LOOK.binocularHideFov) s.fovHidden = true;
      else if (camera.fov > ROOM_LOOK.binocularShowFov) s.fovHidden = false;
      amount = s.fovHidden ? 1 : 0;
    }
    // The dissolve is a transition, never a resting state: while the glasses
    // move it tracks the mask; once the magnification parks (a wheel zoom can
    // stop anywhere) it settles to whole room or no room, so a parked
    // half-raised view never shows the dither.
    const raw = smooth(ROOM_LOOK.optics.fadeFrom, ROOM_LOOK.optics.fadeTo, amount);
    const moving = Math.abs(amount - (s.lastAmount ?? amount)) > 1e-3;
    s.lastAmount = amount;
    s.still = moving ? 0 : (s.still ?? 0) + dt;
    s.fade = moving || s.fade == null ? raw : ease(s.fade, s.still > 0.25 ? (raw >= 0.5 ? 1 : 0) : raw, dt, 0.1);
    if (s.fade < 0.002) s.fade = 0;
    if (s.fade > 0.998) s.fade = 1;
    const fade = s.fade;
    s.hidden = fade >= 0.999;

    // Prewarm: once the maps are in and the cascade rig (when one runs) has
    // adopted every lit material (it adopts hidden objects too), compile the
    // room under a render target so the program keys match the composer's
    // (linear, no tone mapping). Also retain the reachable cascade/light-count
    // permutations: governor transitions must not compile the room mid-walk.
    // The shared arrival cap/explicit reduced entry owns any degraded reveal;
    // a failed compile is not silently relabelled as a successful warm.
    if (s.maps && s.warm === 'pending' && !s.contextLost) {
      const store = useFlyStore.getState();
      const cinematic = cinemaOn(store);
      const csm = runtime.cinemaShadows?.cascades > 0;
      const adopted = !csm || resource.litMaterials().every((m) => m.customProgramCacheKey().includes('cinema-csm'));
      if (adopted && (!cinematic || (scene.environment && runtime.cinemaShadows))) {
        s.warm = 'running';
        const warm = s.programWarm;
        const parallel = gl.extensions.has('KHR_parallel_shader_compile');
        warm.parallel = parallel;
        warm.profileStatus = cinematic && !parallel ? 'unsupported' : 'compiling';
        warm.cascadeCounts = cinematic && parallel ? reachableCinemaCascades({ preset: store.qualityPreset, phone: isMobileGraphicsClass() }) : [];
        s.warmRT ??= new WebGLRenderTarget(1, 1);
        s.lifetime.run(() => {
          const prev = gl.getRenderTarget(), jobs = [];
          try {
            gl.setRenderTarget(s.warmRT);
            // With LIGHT's own sun maps there is one light profile, the live one: no twins of the room are needed.
            if (cinematic && parallel && !SUN_MAPS_ON) jobs.push(warmRoomProfiles({ gl, camera, scene, resource, variant, cascadeCounts: warm.cascadeCounts }).promise);
            jobs.push(...linkRoom(gl, resource, camera, scene, s.warmRT));
          } catch (error) { jobs.push(Promise.reject(error)); }
          finally { gl.setRenderTarget(prev); }
          return Promise.allSettled(jobs).then((results) => {
            const failed = results.find((result) => result.status === 'rejected');
            if (failed) throw failed.reason;
          });
        }, () => {
          s.warm = 'done';
          if (warm.profileStatus !== 'unsupported') warm.profileStatus = 'ready';
        }, () => { s.warm = 'failed'; });
      }
    }
    const ready = s.lifetime.canShow();
    const shown = !!w.validated && !s.hidden && ready;
    if (pub) { pub.shown = shown; pub.opacity = 1 - fade; }
    group.visible = shown;
    resource.uniforms.uLoungeFade.value = fade;
    resource.board.mesh.visible = fade < 0.5; // on the back wall: never in a binocular view

    const env = runtime.cinemaEnvironment;
    if (env?.keyDir) toSceneDir(_key.fromArray(env.keyDir), _key);
    else {
      const sin = runtime.sun?.sinEl ?? 1, az = runtime.sun?.az ?? 0, c = Math.sqrt(Math.max(0, 1 - sin * sin));
      toSceneDir(_key.set(-Math.sin(az) * c, sin, Math.cos(az) * c), _key);
    }
    const time = (performance.now() - s.started) / 1000;
    s.nightWatch = ease(s.nightWatch ?? 0, w.observatory?.night ? 1 : 0, dt, 0.7);
    const shade = updateRoomShading(resource.uniforms, { group, camera, env, sun: runtime.sun, keyScene: _key, time, nightWatch: s.nightWatch }, s.shade);

    // Exposure: an eased bias so the interior reads while the outside stays
    // bright (SessionRecovery applies runtime.loungeExposureStops).
    const X = ROOM_LOOK.exposure;
    // (the bias is for reading the room: through the binoculars it eases out)
    const roomBias = !w.validated ? 0 : (X.night + (X.day - X.night) * shade.day - (X.day - X.golden) * shade.golden * shade.day) * (1 - fade);
    const meter = glassMeter && fade > 0 ? binocularMeterStops(w, shade.day, camera.getWorldDirection(_view).y, fade, glassMeter) : 0;
    const target = roomBias + meter;
    // Meter the entire optical field. The display response keeps cloud white
    // while separating its midtones from the aircraft. Both ends of the
    // existing curve are fixed and the naked-eye view returns to zero.
    if (glassMeter) {
      const density = glassMeter.binocularHighlightStops > 0 ? -meter / glassMeter.binocularHighlightStops * glassMeter.binocularMidtoneGain : 0;
      binocularDisplay.density = fade > 0 ? ease(binocularDisplay.density, density, dt, .22) : 0;
    }
    s.exposure = ease(s.exposure, target, dt, X.easeSec);
    runtime.loungeExposureStops = s.exposure;

    if (pub) {
      pub.active = !!w.validated;
      pub.inverse.copy(group.matrixWorld).invert();
      pub.weight = ease(pub.weight, w.validated ? 1 - fade : 0, dt, 0.6);
    }
    if (!shown) {
      if (runtime.loungeStats) { runtime.loungeStats.hidden = s.hidden; runtime.loungeStats.fade = +fade.toFixed(3); }
      return;
    }

    // Overlays (TRUE-space key -> room-local and view space).
    const sky = getR25Sky();
    const exposure = sky.live && sky.flags.exposure ? sky.exposure : 1;
    const u = resource.uniforms;
    const wx = runtime.weather?.wx;
    const keyColor = env?.keyColor ?? [1, 0.95, 0.85];
    const keyI = (env?.sun ?? 6.2 * shade.day) * (env?.sunVisibility ?? 1);
    const zen = env?.zenith ?? [0.05, 0.1, 0.3], hor = env?.horizon ?? [0.25, 0.4, 0.7];
    resource.glass.update({
      eye: u.uLoungeEye.value,
      sun: u.uLoungeKey.value,
      sunColor: [keyColor[0] * keyI, keyColor[1] * keyI, keyColor[2] * keyI],
      sky: [zen[0] * 0.5 + hor[0] * 0.5, zen[1] * 0.5 + hor[1] * 0.5, zen[2] * 0.5 + hor[2] * 0.5],
      exposure,
      rain: wx?.precip === 'rain' ? Math.min(1, wx.precipT ?? 0) : 0,
      night: shade.night,
      nightWatch: s.nightWatch,
      lens: 1 - fade,
      time,
      roomRad: u.uLoungeRoomRad.value,
      probe: probe.texture && s.probeKey ? probe : null,
      probeLod: ROOM_LOOK.probeLod,
    });
    _view.copy(_key).transformDirection(camera.matrixWorldInverse);
    resource.steam.update({
      time, exposure, strength: 1, keyOn: shade.keyI > 0.01 ? 1 : 0, lens: 1 - fade,
      sunView: _view,
      keyColor: [keyColor[0] * keyI, keyColor[1] * keyI, keyColor[2] * keyI],
      ambient: u.uLoungeBounce.value,
    });
    // The boards hang behind whoever watches the runway: nobody draws and uploads them once a second for the back of a head.
    const sphere = (resource.board.mesh.geometry.boundingSphere ?? (resource.board.mesh.geometry.computeBoundingSphere(), resource.board.mesh.geometry.boundingSphere));
    if (!s.boards || _view.copy(sphere.center).applyMatrix4(group.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z < sphere.radius) { s.boards = true; resource.board.update(performance.now(), w, false, runtime.trafficStatus?.state ?? 'live'); }

    // Interior reflection probe: refresh when the light changed enough.
    if (s.warm === 'done') {
      const plan = roomVariant(variant);
      const upperProbe = plan.upper && w.eyeLocal.y >= plan.upper.floorY + 0.5;
      const pe = upperProbe ? plan.upper.probeEye : plan.probeEye;
      const key = `${Math.round(shade.practical * 25)}|${Math.round(shade.day * 20)}|${Math.round(s.nightWatch * 10)}|${upperProbe ? 1 : 0}`;
      const now = performance.now();
      if ((s.probeDirty || key !== s.probeKey) && now - s.probeAt > ROOM_LOOK.probeMinMs) {
        // The glass box-projects the probe from the room's probe eye. Seated at
        // the window that is the live eye (as always); a walking observer
        // (LOUNGE_WALK) leaves it at the room's probe eye (room-plan.js roomVariant).
        if (variant !== 'pier' && (!w?.walk || (w.posture === 'seated' && w.seatId === 'window'))) _eye.setFromMatrixPosition(camera.matrixWorld);
        else {
          group.updateMatrixWorld();
          _eye.set(pe[0], pe[1], pe[2]).applyMatrix4(group.matrixWorld);
        }
        const objects = [...resource.meshes, resource.board.mesh];
        // The pier shades each probe face from its own camera (lounge-probe.js).
        probe.capture(gl, scene, group, objects, _eye, pe, variant === 'pier' ? resource.uniforms : null);
        s.probeAt = now;
        s.probeKey = key;
        s.probeDirty = false;
      }
    }

    if (process.env.NODE_ENV === 'development' || runtime.graphicsReview) {
      runtime.loungeStats = { warm: s.warm, ao: resource.aoApplied, probe: probe.stats, exposureStops: +s.exposure.toFixed(3), practical: +shade.practical.toFixed(3), day: +shade.day.toFixed(3), textureBytes: s.textureBytes ?? 0, hidden: s.hidden, fade: +fade.toFixed(3) };
    }
  }, -40);

  return <primitive object={resource.group} dispose={null} />;
}

export function AirportLounge({ runtime }) {
  const gl = useThree((s) => s.gl), scene = useThree((s) => s.scene), camera = useThree((s) => s.camera);
  const snapshot = useFlyStore((s) => s.airportWatch), choosing = useFlyStore((s) => s.airportBrowserOpen);
  const variant = (snapshot && runtime.airportWatch?.site?.variant) || loungeVariant();
  const wanted = !!snapshot || choosing, [made, setMade] = useState(null);
  useEffect(() => {
    if (!wanted) return undefined;
    let live = true;
    roomAhead(gl, variant).then((room) => { if (!live) return; setMade({ variant, room }); linkAhead(gl, scene, camera, variant, room).catch(() => {}); });
    return () => { live = false; };
  }, [wanted, variant, gl, scene, camera]);
  // The walk reads the room's plan as soon as the lounge is entered; without this it would build a room of its own on the spot.
  useEffect(() => offerPlan(runtime, loungeVariant), [runtime]);
  // Until the room stands, whoever holds a curtain for it reads that it does not.
  useEffect(() => {
    if (!snapshot || made?.variant === variant) return undefined;
    return noRoomYet(runtime);
  }, [snapshot, made, variant, runtime]);
  return snapshot ? <>{made?.variant === variant && <Room key={variant} runtime={runtime} variant={variant} made={made.room} />}<ObservatoryInstruments runtime={runtime} /></> : null;
}
