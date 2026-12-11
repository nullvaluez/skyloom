'use client';
/**
 * ONE WORLD LIGHT: the light rig (FLY_ONE_WORLD.md 4.1, light report §5).
 * Mounted only on the ONE WORLD light path (FlyScene's "OW LIGHT mounts"
 * block). Once per frame, after FlyScene's -50 block has published the sun,
 * the weather and the camera, and before anything draws:
 *   1. the law (lib/fly/light/law.js) from the physical atmosphere writes
 *      LIGHT_UNIFORMS: sun, moon, sky, bounce, local solar time;
 *   2. the one key the sky-lit layers read (clouds, water, air: CINEMA
 *      uCinemaKey / KeyColor / Air.w) becomes the law's sun, or its moon once
 *      the moon is the brighter, so the whole frame has one sun;
 *   3. exposure in one place: the law's metered stops go to OwToneEffect
 *      (exposure, then the curve and its look), and every older exposure
 *      channel reads 1;
 *   4. the shadow atlas draws the cascades due this frame from the registry;
 *   5. N8AO's daylight weight, as CinemaShadowRig sets it off this path (city
 *      AO under a high sun, the pass's own at golden hour and night), until
 *      the core's sky visibility replaces the pass.
 * Legacy world content with no ONE WORLD owner yet gets the core on its first
 * draw (the material hook in apply.js); a once-a-second sweep registers it as
 * a shadow caster (the streams that replace it register their own).
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Material, Vector2, Vector3 } from 'three';
import { applyLightCoreImpl, inferLightKind, installOwLight, uninstallOwLightHook } from '@/lib/fly/light/apply';
import { LIGHT_STATE, LIGHT_UNIFORMS } from '@/lib/fly/light/uniforms';
import { LIGHT_CONFIG } from '@/lib/fly/light/config';
import { createLawSampler, evaluateLight, lum, newLightOut } from '@/lib/fly/light/law';
import { bloomThresholdPre, exposureTargetStops, meterIlluminance, stepExposureStops } from '@/lib/fly/light/exposure';
import { ShadowAtlas, casterCensus, registerCasters } from '@/lib/fly/light/shadow-atlas';
import { OW_EXPOSURE, OW_WEATHER_MIE } from '@/lib/fly/light/post';
import { activeTaa } from '@/lib/fly/light/taa';
import { GpuTimer } from '@/lib/fly/light/gpu-timer';
import { physSkyCpu, PHYS_SKY_ACTIVE, PSKY_UNIFORMS } from '@/lib/fly/atmosphere/runtime';
import { worldPreset } from '@/lib/fly/world/preset';
import { getR25Sky } from '@/lib/fly/r25-sky';
import { CINEMA_UNIFORMS } from '@/lib/fly/cinema-frame';
import { moonLightForSun } from '@/lib/fly/sun-model';
import { solarHour } from '@/lib/fly/night-rhythm';
import { getTrueScaleK } from '@/lib/fly/true-scale';
import { useFlyStore } from '@/stores/fly-store';
import { DEPTH_PASS } from '@/lib/fly/fly-constants';
import { lookShadowAoSun } from '@/lib/fly/look-shadow';

const LIT = (m) => !!m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial);
// The shadow policy (light report: terrain the far cascade; the city and the
// trees near and mid; props the near).
const CAST = {
  terrain: { minCascade: 2, maxCascade: 2 },
  built: { minCascade: 0, maxCascade: 1 },
  foliage: { minCascade: 0, maxCascade: 1 },
  prop: { minCascade: 0, maxCascade: 0 },
};

const v3 = (u) => [u.x, u.y, u.z];
const _db = new Vector2();
const round2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);

export function OwLight({ runtime }) {
  // The core sits behind the public contract before any world material on
  // this path compiles (terrain tiles stream in after the first frames).
  installOwLight(Material);
  useEffect(() => {
    installOwLight(Material);
    return () => uninstallOwLightHook();
  }, []);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const preset = worldPreset();
  const atlas = useMemo(() => {
    const L = preset?.light;
    return new ShadowAtlas(L?.shadowAtlas ?? 4096, L?.cascadeHalfM ?? [260, 1500, 8500]);
  }, [preset]);
  useEffect(() => () => atlas.dispose(), [atlas]);
  // GPU timer queries (step 9): the atlas and the composer's chain.
  const timer = useMemo(() => new GpuTimer(gl.getContext()), [gl]);
  useEffect(() => () => timer.dispose(), [timer]);
  const state = useRef({ sample: null, out: newLightOut(), stops: NaN, epoch: -1, sweepAt: -1, handles: null, sunScene: new Vector3(), lookAo: {} });
  useEffect(() => {
    const handles = {};
    for (const k of Object.keys(CAST)) handles[k] = registerCasters(`light/legacy-${k}`, [], CAST[k]);
    state.current.handles = handles;
    return () => {
      for (const h of Object.values(handles)) h.dispose();
    };
  }, []);

  useFrame((frameState, delta) => {
    const s = state.current;
    const e = runtime.cinemaEnvironment;
    if (!e) return;
    const law = LIGHT_CONFIG.law;
    s.sample ??= createLawSampler(physSkyCpu());
    const f = runtime.flight;
    // The sky the law integrates is the sky drawn: saturation 1 on this path.
    PSKY_UNIFORMS.uPskyGrade.value.x = 1;
    if (CINEMA_UNIFORMS.uSkyDepth) CINEMA_UNIFORMS.uSkyDepth.value.x = 0;
    const g = PSKY_UNIFORMS.uPskyGrade.value;
    const sky = (s.sky ??= {});
    sky.nightW = g.z;
    sky.veilW = g.y;
    sky.nightH = v3(PSKY_UNIFORMS.uPskyNightH.value);
    sky.nightZ = v3(PSKY_UNIFORMS.uPskyNightZ.value);
    sky.veilH = v3(PSKY_UNIFORMS.uPskyVeilH.value);
    sky.veilZ = v3(PSKY_UNIFORMS.uPskyVeilZ.value);
    const ml = runtime.sun ? moonLightForSun(runtime.sun.az, true) : null;
    const out = evaluateLight(
      {
        sample: s.sample,
        illum: PHYS_SKY_ACTIVE.sunIlluminance,
        sunDir: e.sunDir,
        moonDir: e.moonDir,
        moonK: (e.moonW ?? 0) * (ml?.keyK ?? 1),
        overcast: e.overcast,
        fog: e.fog,
        groundKm: (Number.isFinite(f?.groundElev) ? f.groundElev + law.groundAboveM : law.groundFallbackKm * 1000) / 1000,
        sky,
      },
      s.out
    );
    const U = LIGHT_UNIFORMS;
    U.uLcSunDir.value.fromArray(e.sunDir);
    U.uLcSunE.value.fromArray(out.sunE);
    U.uLcMoonDir.value.fromArray(e.moonDir);
    U.uLcMoonE.value.fromArray(out.moonE);
    U.uLcSkyE.value.fromArray(out.skyE);
    U.uLcBounceE.value.fromArray(out.bounceE);
    const fol = LIGHT_CONFIG.foliage;
    U.uLcParams.value.set(law.skyFloor, fol.wrap, fol.transmitGain, fol.transmitView);
    U.uLcFoliage.value.set(fol.transmitColor[0], fol.transmitColor[1], fol.transmitColor[2], 1);
    // The weather in the medium (the aerial composite's Mie surplus).
    OW_WEATHER_MIE.value = law.weatherMie[0] * (e.overcast ?? 0) + law.weatherMie[1] * (e.fog ?? 0);
    U.uLcTime.value.set(runtime.sun ? solarHour(runtime.sun, f?.latDeg ?? 40) : 12, e.day, e.night, e.overcast);

    // ONE sun for the sky-lit layers (clouds, water, air): the law's sun, or
    // its moon once that is the brighter body.
    const sunK = lum(out.sunE), moonKey = lum(out.moonE);
    const useMoon = moonKey > sunK;
    const kE = useMoon ? out.moonE : out.sunE;
    const kMax = Math.max(kE[0], kE[1], kE[2], 1e-9);
    CINEMA_UNIFORMS.uCinemaKey.value.fromArray(useMoon ? e.moonDir : e.sunDir);
    CINEMA_UNIFORMS.uCinemaKeyColor.value.set(kE[0] / kMax, kE[1] / kMax, kE[2] / kMax);
    CINEMA_UNIFORMS.uCinemaAir.value.z = 1;
    CINEMA_UNIFORMS.uCinemaAir.value.w = kMax;

    // Exposure in one place.
    const epoch = useFlyStore.getState().warpEpoch;
    const target = exposureTargetStops(meterIlluminance(out.sceneE, lum(out.sunE)));
    // Real time (to half a second a frame): a slow frame must not stretch the fade.
    s.stops = stepExposureStops(s.stops, target, Math.min(delta, 0.5), epoch !== s.epoch);
    s.epoch = epoch;
    const exposure = 2 ** s.stops;
    OW_EXPOSURE.value = exposure;
    const r25 = getR25Sky();
    r25.exposure = 1;
    r25.exposureStops = 0;
    e.exposure = 1;
    e.exposureStops = 0;
    e.bloomThreshold = bloomThresholdPre(exposure);
    e.bloomIntensity = LIGHT_CONFIG.exposure.bloomIntensity;

    // Shadows: the cascades due this frame, while the sun is up.
    const info = U.uLcShadowInfo.value;
    if (sunK > 1e-5) {
      const kMerc = 1 / Math.max(0.1, Math.cos(((f?.latDeg ?? 0) * Math.PI) / 180));
      const d = e.sunDir;
      const k0 = getTrueScaleK();
      s.sunScene.set(d[0], d[1] / k0, d[2]).normalize();
      const timed = timer.begin('atlas');
      const drawn = atlas.render(gl, camera, s.sunScene, kMerc);
      if (timed) timer.end('atlas');
      for (let i = 0; i < 3; i++) if (drawn[i]) U.uLcShadowMat.value[i].copy(atlas.matrices[i]);
      U.uLcShadowTexel.value.set(atlas.texelScene[0], atlas.texelScene[1], atlas.texelScene[2]);
      U.uLcShadowMap.value = atlas.target.depthTexture;
      const sh = LIGHT_CONFIG.shadow;
      info.set(atlas.drawn.every(Boolean) ? 1 : 0, 1 / atlas.size, sh.edgeFade, (atlas.reversed ? 1 : -1) * sh.depthBias);
      U.uLcShadowOffset.value.set(sh.normalTexels, sh.sunTexels, 0, 0);
      // Dev pin for the shadow A/B (scripts/overhaul-capture.cjs --ab=owShadow).
      if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined' && window.__owLightPin?.noShadow) info.x = 0;
      LIGHT_STATE.cascades = drawn;
    } else info.x = 0;

    // The bridge: light and register the legacy content (once a second).
    const now = frameState.clock.elapsedTime;
    if (now - s.sweepAt > 1 && s.handles) {
      s.sweepAt = now;
      const lists = { terrain: [], built: [], foliage: [], prop: [] };
      s.roadDay = null;
      scene.traverse((o) => {
        if (!o.isMesh || o.userData?.owSource) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        if (!s.roadDay) s.roadDay = roadDayUniform(gl, mats);
        let kind = null;
        for (const m of mats) {
          if (!LIT(m)) continue;
          if (!m.userData.lightCore) applyLightCoreImpl(m, inferLightKind(m));
          kind ??= m.userData.lightCore;
        }
        // Terrain casts in the far cascade by the light report's policy whatever
        // its castShadow flag (three defaults it to false and the tile loader
        // never sets it); everything else casts only when its owner asked.
        if (kind && lists[kind] && (kind === 'terrain' || o.castShadow) && !o.isSkinnedMesh) lists[kind].push(o);
      });
      for (const k of Object.keys(lists)) s.handles[k].update(lists[k]);
    }

    // N8AO's daylight weight (CinemaShadowRig's call, which this path does not mount).
    lookShadowAoSun(runtime.aoPass?.configuration, runtime.sun?.sinEl, DEPTH_PASS.n8ao, s.lookAo);
    // The cloud shadow map is drawn by the cloud pass; a map the pass stopped
    // drawing is not read.
    if (LIGHT_STATE.frame - LIGHT_STATE.cloudFrame > 3) U.uLcCloudInfo.value.x = 0;
    LIGHT_STATE.frame++;
    LIGHT_STATE.sunEl = out.sunEl;
    LIGHT_STATE.exposure = exposure;
    LIGHT_STATE.exposureStops = s.stops;
    LIGHT_STATE.targetStops = target;
    LIGHT_STATE.sceneE = out.sceneE;
    if (process.env.NODE_ENV === 'development' && LIGHT_STATE.frame % 4 === 0 && typeof window !== 'undefined') {
      const st = ((window.__flyStats ??= {}).owLight ??= {});
      const c = casterCensus();
      Object.assign(st, {
        sunEl: +out.sunEl.toFixed(2),
        sunE: out.sunE.map((x) => +x.toFixed(4)),
        skyE: out.skyE.map((x) => +x.toFixed(4)),
        moonE: out.moonE.map((x) => +x.toFixed(4)),
        sceneE: +out.sceneE.toFixed(4),
        exposure: +exposure.toFixed(3),
        stops: +s.stops.toFixed(3),
        cascades: drawnText(LIGHT_STATE.cascades),
        shadow: info.x,
        casters: c.proxies,
        owners: c.owners,
        coreMaterials: LIGHT_STATE.coreMaterials,
        cloudMap: U.uLcCloudInfo.value.x,
        roadDay: s.roadDay ? s.roadDay.value : null,
        taa: activeTaa() ? { ...activeTaa().stats } : null,
        gpu: runtime.lightStats?.gpu ?? null,
      });
    }
  }, -49);

  // Roads by day are the photograph lit by the law: the road overlay's daytime
  // seam and glint (an unlit additive term the sun, the weather and exposure
  // never touch) read zero on this path. The overlay writes its day weight in
  // its own frame callback, so this one runs after every scene callback and
  // before the composer draws (priority 1). Its night glow is untouched.
  useFrame(() => {
    const u = state.current.roadDay;
    if (u) u.value = 0;
  }, 0.5);

  // The composer's whole chain on the GPU (spans must not nest: the atlas
  // span closed at -49). Published a few frames late.
  useFrame(() => {
    const ms = timer.poll();
    const st = (runtime.lightStats ??= {});
    st.gpu = timer.available
      ? { available: true, atlasMs: round2(ms.atlas), frameMs: round2(ms.frame), skipped: timer.skipped, disjoint: timer.disjoint }
      : { available: false };
    timer.begin('frame');
  }, 0.998);
  useFrame(() => timer.end('frame'), 1.002);

  // TAA: the projection carries this frame's sub-pixel jitter while the
  // composer (priority 1) draws, and only then.
  useFrame((st) => {
    const t = activeTaa();
    if (!t) return;
    const db = st.gl.getDrawingBufferSize(_db);
    t.jitterBegin(st.camera, db.x, db.y);
  }, 0.999);
  useFrame((st) => activeTaa()?.jitterEnd(st.camera), 1.001);
  return null;
}

// The satellite road overlay's day weight, as the compiled program holds it
// (the overlay's uniforms are shared objects handed to its onBeforeCompile).
const ROAD_KEY = /^world-bend-road-satnight/;
function roadDayUniform(gl, mats) {
  for (const m of mats) {
    if (!m?.isMeshBasicMaterial || typeof m.customProgramCacheKey !== 'function') continue;
    let key = '';
    try {
      key = String(m.customProgramCacheKey());
    } catch {
      continue;
    }
    if (!ROAD_KEY.test(key)) continue;
    const u = gl.properties.get(m)?.uniforms?.uRoadDay;
    if (u) return u;
  }
  return null;
}

const drawnText = (d) => d.map((x) => (x ? 1 : 0)).join('');
