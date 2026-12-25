'use client';
/* eslint-disable react-hooks/immutability -- Three.js buffers, materials and the shared flight runtime are imperative simulation objects, updated by useFrame without React renders. */
import { LandingGear } from './LandingGear';
import { aircraftSurfaceParameters } from '@/lib/fly/aircraft-surface';
import { applyPainterlyAircraft } from '@/lib/fly/painterly-aircraft';
import { BAY_LIGHT_ON } from '@/lib/fly/bay-light-flags';
import { bayPaintShader } from '@/lib/fly/bay-light';
import { PHOTO_LIGHT_ON } from '@/lib/fly/photo-flags';
import { photoFinish,patchPhotoAircraft } from '@/lib/fly/photo-aircraft';
import { CINEMA_UNIFORMS } from '@/lib/fly/cinema-frame';
import { CITY_NIGHT_ON, CITY_NIGHT_KEY } from '@/lib/fly/city-night';
import { cinematicAircraftParameters } from '@/lib/fly/cinematic-models';
import { satelliteVisualsOn } from '@/lib/fly/satellite-visuals';
import { registerCameraModel } from '@/lib/fly/camera-framing';
import { cinematicEarthOn, aircraftPresentation } from '@/lib/fly/cinematic-earth';
import { isPhoneClass } from '@/lib/fly/device-class';
import { attachVectorControls, fleetAnimator, applyFleetLivery, disposeFleetGeometry } from '@/lib/fly/fleet-animation';
import { useAdventureStore } from '@/stores/adventure-store';
import { registerSkyOverlay } from '@/lib/fly/sky-overlay-pass';


import { Component, Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import {
  AdditiveBlending,
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  Matrix4,
  MeshPhysicalMaterial,
  PointsMaterial,
  Vector3,
} from 'three';
import { NAV_LIGHTS, PLAYER } from '@/lib/fly/fly-constants';
import { computeModelCorrection } from '@/lib/fly/model-loader';
import {
  DEFAULT_AIRCRAFT_ID,
  resolveAircraft,
} from '@/lib/fly/player-aircraft';
import { useFlyStore } from '@/stores/fly-store';
import { useTitleHidden } from '@/lib/fly/front-door';
import { FINISH_EFFECTS_ON } from '@/lib/fly/finish-line';
import { createEngineExhaust, measureAircraftAnchors, softenAircraftLights } from '@/lib/fly/aircraft-presentation';
import { smoothBand } from '@/lib/fly/aircraft-effects';
import { reheatLevel } from '@/lib/fly/flight-character';
import { readReducedMotion } from '@/lib/fly/immersive';
import { cinemaOn } from '@/lib/fly/cinema-policy';
import { bobClock, groundHullOffset, idleBobAmplitude, poseAircraftRig } from '@/lib/fly/aircraft-pose';
import { renderView } from '@/lib/fly/render-view';
import { playerVisible } from '@/lib/fly/player-visibility';
// SHIP PASS LIGHT imports begin
import { airframeShadowOn } from '@/lib/fly/cinema-shadows';
import { shipPassOn } from '@/lib/fly/ship-light';
const AIRFRAME_SHADOW_FLAG = shipPassOn('AIRFRAME_SHADOW');
// SHIP PASS LIGHT imports end

/**
 * The player's aircraft: a CC-BY glTF airframe (poly.pizza, see
 * lib/fly/assets.js) with the Phase-2 primitive plane as the Suspense fallback
 * so the rig is never empty. Rig mapping (rotation order YXZ): heading → -Y,
 * pitch → +X, bank → -Z. The GLB keeps its own geometry; orientation/scale
 * correction comes from computeModelCorrection (nose -Z, ~targetLenM long).
 *
 * Round 8: the hero mounts a per-mount CLONE — useGLTF's cached scene must
 * NEVER be mutated (the inspect turntable shares it). Round 13 Phase 2: every
 * hull material is regraded (clearcoat/lower-roughness MeshPhysical + a per-
 * style fresnel rim), the additive nav-light Points strobe double-flashes and
 * clears the per-style bloom threshold, and a throttle-driven afterburner cone
 * lights up on boost. All are load/clone-time or PLANE-LOCAL effects — the
 * player renders near the rebased origin (bend negligible) so none need a
 * world-bend patch.
 *
 * Round 17 ("Your Wings"): WHICH airframe is a prop now. `aircraft` is a
 * resolveAircraft() config — its `.entry` carries the url/targetLenM/yawFixRad/
 * canopyMaterial the six PLAYER_MODEL reads used to supply, and `.afterburner`
 * decides whether the flame mounts at all (props, gliders and heavies have no
 * burner, so those aircraft carry ZERO afterburner nodes rather than a hidden
 * one). FlyScene keys this component on aircraftId, so a hangar pick is a clean
 * remount: old clone + graded materials disposed, new GLB mounted, no material
 * hot-swap. Default (no prop) is the fighter, byte-identical to round 16.
 */
export function PlayerPlane({ flight, aircraft }) {
  const ac = aircraft ?? resolveAircraft(DEFAULT_AIRCRAFT_ID);
  const group = useRef();
  const groundHull = useRef();
  const assetRevision=useAdventureStore(s=>s.assetRevision||0);
  // R25 W0: the title flyby hides the (frozen) player aircraft.
  const titleHidden = useTitleHidden();
  const observing = useFlyStore(s=>!!s.airportWatch);
  // GATE TO GATE: the lounge may show your aircraft parked at its stand (LOUNGE_BRIDGE).
  const parked = useFlyStore(s=>s.airportWatch?.playerParked ?? null);

  // Dev-only rig handle (the __satRoads pattern): verify-sat-night hides the
  // hero during its ground-layer A/B probes — the idle bob straddles the probe
  // crop's top edge and its phase luck dominated the "corrected" pixel signal
  // (R17 control experiment: the PRE-R17 build measured 1.79–1.95 corrected
  // against the 1.2 gate — the plane, not the round, was the signal).
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') return undefined;
    const rig = group.current;
    window.__flyPlayer = rig;
    return () => {
      if (window.__flyPlayer === rig) delete window.__flyPlayer;
    };
  }, []);

  // GATE TO GATE: the visible rig, for consumers that must follow the drawn airframe.
  useEffect(() => {
    const rig = group.current;
    flight.playerRig = rig;
    return () => {
      if (flight.playerRig === rig) flight.playerRig = null;
    };
  }, [flight]);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    if(groundHull.current)groundHull.current.position.y=groundHullOffset(flight);
    // The one pose helper (lib/fly/aircraft-pose.js): the render view, the
    // presentation offsets, the idle bob and the Mercator projection.
    const t = bobClock(useFlyStore.getState().cameraMode === 'photo');
    const bob = idleBobAmplitude(flight, { reduced: readReducedMotion(), cinema: cinemaOn() });
    poseAircraftRig(g, renderView(flight), flight.presentation, { bob, t, latDeg: flight.latDeg });
  }, -30);

  return (
    <group ref={group} visible={playerVisible({ titleHidden, observing, parked })} userData-warmForLaunch={titleHidden} matrixAutoUpdate={false}>
      <Suspense fallback={<PrimitivePlane />}>
        <group ref={groundHull}><PlayerAssetBoundary key={`${ac.id}:${assetRevision}`}><PlayerModel flight={flight} aircraft={ac} /></PlayerAssetBoundary></group>
        <LandingGear flight={flight} aircraftId={ac.id} />
      </Suspense>
    </group>
  );
}
class PlayerAssetBoundary extends Component {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  componentDidCatch(){useAdventureStore.setState({assetWarning:true});}
  render(){return this.state.failed?<PrimitivePlane/>:this.props.children;}
}

const CANOPY_RE = /canopy|glass|cockpit/i;

// Round 13 Phase 2: per-style hull fresnel-rim uniforms, SHARED across every
// graded hull material (mirrors the world-bend uniform pattern) and updated on
// the discrete style switch only — a sun-white edge in satellite, a cold
// moonlit edge in toy that clears the bloom threshold at the silhouette.
const _hullRim = {
  uRimColor: { value: new Color(PLAYER.hull.byStyle.satellite.rim) },
  uRimStrength: { value: PLAYER.hull.byStyle.satellite.rimStrength },
  uRimPower: { value: PLAYER.hull.rimPower },
};

/**
 * Grade one source hull material into a clearcoat MeshPhysical + fresnel rim.
 * The rim is injected as emissive via OWN varyings (transformedNormal +
 * mvPosition captured after <project_vertex> — version-robust, no reliance on
 * three's internal vViewPosition/geometryNormal naming). PLANE-LOCAL: no bend.
 *
 * `hasVC` is the round-17 FLAT-WHITE-HULL GUARD. Several of the reused traffic
 * GLBs had their textures baked to per-vertex COLOR_0 offline in round 15
 * (military, cargo, glider, both warbirds) — and the R15 record is explicit
 * that traffic-military.glb rendered FLAT WHITE from round 8 to round 14
 * precisely because a livery the geometry carried was never actually read. The
 * source material's own `vertexColors` flag cannot be trusted to be set on such
 * a file, so the caller passes the geometry's ground truth. player-jet.glb has
 * NO color attribute and no forceVertexColors flag, so the fighter is unmoved.
 */
function gradeHullMaterial(src, isCanopy, hasVC = false, metresPerUnit = 1, bakedSkyAccess = false) {
  const c = PLAYER.hull;
  const m = new MeshPhysicalMaterial({
    color: src?.color?.clone() ?? new Color(isCanopy ? '#9fd8e8' : '#d7dde3'),
    map: src?.map ?? null,
    normalMap: src?.normalMap ?? null,
    roughnessMap: src?.roughnessMap ?? null,
    metalnessMap: src?.metalnessMap ?? null,
    aoMap: src?.aoMap ?? null,
    emissiveMap: src?.emissiveMap ?? null,
    emissive: src?.emissive?.clone() ?? new Color(0),
    emissiveIntensity: src?.emissiveIntensity ?? 1,
    side: src?.side,
    alphaTest: src?.alphaTest ?? 0,
    transparent: src?.transparent ?? false,
    opacity: src?.opacity ?? 1,
    vertexColors: hasVC || (src?.vertexColors ?? false),
    roughness: isCanopy ? c.canopy.roughness : c.roughness,
    metalness: isCanopy ? c.canopy.metalness : c.metalness,
    clearcoat: isCanopy ? c.canopy.clearcoat : c.clearcoat,
    clearcoatRoughness: c.clearcoatRoughness,
    envMapIntensity: isCanopy ? c.canopy.envMapIntensity : c.envMapIntensity,
    ...(useFlyStore.getState().mapStyle === 'satellite' && satelliteVisualsOn('models') ? cinematicAircraftParameters(src,isCanopy) : {}),
    ...aircraftSurfaceParameters(src,isCanopy),
  });
  if (src?.userData?.aircraftSurface === 2) m.userData.aircraftSurface = 2;
  if(PHOTO_LIGHT_ON&&cinematicEarthOn()){
    Object.assign(m,photoFinish(src,isCanopy));m.userData.photoFinish=true;
    // Preserve authored decal depth and sidedness when a legacy aircraft
    // actually carries them. Do not turn a closed painted windscreen into a
    // transparent shell with no cabin behind it.
    if(src){
      for(const p of ['depthWrite','depthTest','polygonOffset','polygonOffsetFactor','polygonOffsetUnits','alphaMap'])m[p]=src[p];
      if(src.normalScale)m.normalScale.copy(src.normalScale);
    }
    m.onBeforeCompile=shader=>patchPhotoAircraft(shader,bakedSkyAccess);
    m.customProgramCacheKey=()=>bakedSkyAccess?'photo-finish-occluded-v1':'photo-finish-v1';
    return m;
  }
  const nightHull = CITY_NIGHT_ON && cinemaOn() && !isCanopy;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = _hullRim.uRimColor;
    shader.uniforms.uRimStrength = _hullRim.uRimStrength;
    shader.uniforms.uRimPower = _hullRim.uRimPower;
    if (nightHull) shader.uniforms.uHullLight = CINEMA_UNIFORMS.uCinemaLight;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vRimNormal;\nvarying vec3 vRimView;'
      )
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvRimNormal = normalize( transformedNormal );\nvRimView = normalize( -mvPosition.xyz );'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vRimNormal;\nvarying vec3 vRimView;\nuniform vec3 uRimColor;\nuniform float uRimStrength;\nuniform float uRimPower;' +
        (nightHull ? '\nuniform vec4 uHullLight;' : '')
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\nfloat rimF = pow( 1.0 - clamp( dot( normalize( vRimNormal ), normalize( vRimView ) ), 0.0, 1.0 ), uRimPower );\ntotalEmissiveRadiance += uRimColor * rimF * uRimStrength;' +
        (nightHull ? `
// Soft sky reflection on exposed shoulders. Keep paint markings, windows
// and the unlit nozzle distinct even when the moon is below the horizon.
vec3 hullN=inverseTransformDirection(normal,viewMatrix);
float skyAccess=smoothstep(-.22,.91,hullN.y);
vec3 hullSky=vec3(.42,.69,1.)*(.006+.042*rimF)*skyAccess;
totalEmissiveRadiance+=hullSky*uHullLight.y*(.12+min(vec3(.88),diffuseColor.rgb*3.));
` : '')
      );
  };
  m.customProgramCacheKey = () => 'player-hull-rim' + (nightHull ? CITY_NIGHT_KEY : '');
  applyPainterlyAircraft(m,isCanopy,metresPerUnit);
  if(BAY_LIGHT_ON && cinemaOn() && !isCanopy && /^(hull|accent|trim)$/i.test(src?.name??'')){
    const prior=m.onBeforeCompile, key=m.customProgramCacheKey();
    m.onBeforeCompile=(shader,renderer)=>{prior.call(m,shader,renderer);bayPaintShader(shader,CINEMA_UNIFORMS,bakedSkyAccess);};
    m.customProgramCacheKey=()=>key+'|bay-paint-1'+(bakedSkyAccess?'|bay-sky-access':'');
  }
  return m;
}

function PlayerModel({ flight, aircraft }) {
  const visuals = useFlyStore((s) => s.visuals);
  const mapStyle = useFlyStore((s) => s.mapStyle);
  // Choose a device LOD at mount, never rebuild the plane during a governor step.
  const entry = useMemo(() => aircraftPresentation(aircraft, isPhoneClass(), {mapStyle, visuals}), [mapStyle, visuals, aircraft]);
  const { scene } = useGLTF(entry.url);
  // Per-mount clone: the material regrade below must never reach the useGLTF
  // cache (ModelTurntable renders the same cached scenes elsewhere — and since
  // round 17 the hangar preview and the traffic fleet share these same files).
  // A style change owns a fresh clone/material grade; the cached asset stays
  // untouched. Keeping the style in this memo is deliberate.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const cloned = useMemo(() => {const clone=scene.clone(true);if(entry.parts&&aircraft.id==='fighter')attachVectorControls(clone);return clone;}, [scene, mapStyle]);
  const correction = useMemo(
    () =>
      computeModelCorrection(
        cloned,
        entry.targetLenM,
        entry.yawFixRad ?? null,
        entry.extraYawRad ?? 0
      ),
    [cloned, entry]
  );
  // Measure before the clone is mounted. Afterwards matrixWorld already includes
  // correction and the flight rig, which would apply the model scale twice.
  const cameraDimensions=useMemo(()=>correctedBox(cloned,correction).getSize(new Vector3()),[cloned,correction]);
  const anchors = useMemo(() => {
    const measured = measureAircraftAnchors(cloned, correction, aircraft.id);
    if (entry.engines) measured.engines = entry.engines.map(p => p.map(v => v * correction.scale));
    // Airframes whose bbox corners are the wrong place for a light (the Umbra
    // flying wing has no fin) author their own tail strobe / landing lamps.
    if (entry.lights) measured.lights = {
      tail: entry.lights.tail.map(v => v * correction.scale),
      landing: entry.lights.landing.map(p => p.map(v => v * correction.scale)),
    };
    return measured;
  }, [cloned, correction, aircraft.id, entry]);
  useEffect(() => {
    flight.aircraftVisual = anchors;
    return () => { if (flight.aircraftVisual === anchors) delete flight.aircraftVisual; };
  }, [flight, anchors]);
  useEffect(() => {
    const dimensions=cameraDimensions;
    // Visual metadata only: collision shape and flight envelope retain ownership.
    return registerCameraModel(flight,{width:dimensions.x,height:dimensions.y,length:dimensions.z});
  },[cameraDimensions,flight]);
  // Round 13 Phase 2: regrade EVERY hull material (canopy gets the glassier
  // sub-grade) and arm the player to cast shadows — the toy ortho rig (whose
  // receiver plane already exists) then draws the hero's own shadow for free.
  const gradedMats = useMemo(() => {
    const made = [];
    let meshes = 0;
    let withColorAttr = 0;
    let vertexColored = 0;
    cloned.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      o.castShadow = true;
      o.receiveShadow = false;
      meshes += 1;
      const geoHasColor = !!o.geometry?.hasAttribute?.('color');
      if (geoHasColor) withColorAttr += 1;
      const hasVC = !!entry.forceVertexColors || geoHasColor;
      const grade = src => {
        const matName = src.name ?? '';
        const isCanopy = CANOPY_RE.test(o.name) || CANOPY_RE.test(matName) ||
          (entry.canopyMaterial && matName === entry.canopyMaterial);
        const cabin=matName==='cabin',photos=PHOTO_LIGHT_ON&&cinematicEarthOn();
        const graded = cabin&&!photos ? src.clone() : gradeHullMaterial(src, isCanopy||cabin, hasVC, correction.scale, o.geometry.hasAttribute('_bay_access'));
        graded.name=src.name;
        if (graded.vertexColors) vertexColored += 1;
        made.push(graded); return graded;
      };
      o.material = Array.isArray(o.material) ? o.material.map(grade) : grade(o.material);
    });
    if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
      // Evidence for scripts/verify-hangar.js: proof the GLB actually parsed
      // and that the baked-livery guard fired (a flat-white hull would read
      // vertexColored 0 against a non-zero withColorAttr) — plus the RANGE of
      // the baked livery, because a hull can be vertexColors:true and still be
      // uniformly white, which is exactly the R15 bug this guard exists for.
      let lo = 1;
      let hi = 0;
      cloned.traverse((o) => {
        const attr = o.isMesh && o.geometry?.getAttribute?.('color');
        if (!attr) return;
        // getX/Y/Z, NOT attr.array[i * itemSize + c]: a glTF COLOR_0 can be an
        // INTERLEAVED and/or normalized-integer attribute, in which case the
        // raw array is the whole vertex struct and naive indexing reads
        // positions (measured: a "livery range" of -411…408).
        const step = Math.max(1, Math.floor(attr.count / 200));
        for (let i = 0; i < attr.count; i += step) {
          const ch = [attr.getX(i), attr.getY(i), attr.getZ(i)];
          for (const v of ch) {
            if (v < lo) lo = v;
            if (v > hi) hi = v;
          }
        }
      });
      // The CORRECTED-frame footprint: what the GPU actually draws, in world
      // meters. The hangar sells "a 70 m freighter feels like a 70 m freighter",
      // so the harness gates this against the manifest's targetLenM.
      const cb = correctedBox(cloned, correction);
      (window.__flyStats ??= {}).player = {
        url: entry.url,
        meshes,
        withColorAttr,
        vertexColored,
        colorLo: withColorAttr ? lo : null,
        colorHi: withColorAttr ? hi : null,
        lenM: cb.max.z - cb.min.z,
        spanM: cb.max.x - cb.min.x,
        heightM: cb.max.y - cb.min.y,
        // How far the drawn geometry sits from the group origin — i.e. from the
        // player's actual position. A large value means the airframe is drawn
        // somewhere other than where you are flying.
        offCenterM: cb.getCenter(new Vector3()).length(),
      };
    }
    return made;
    // `correction` changes exactly when `cloned`/`entry` do (its own memo has
    // the same deps), so listing it here only feeds the dev-stats footprint.
  }, [cloned, entry, correction]);
  const livery=useAdventureStore(s=>s.progress.liveries[aircraft.id]);
  const animate=useMemo(()=>fleetAnimator(cloned,entry.parts),[cloned,entry]);
  useEffect(()=>{applyFleetLivery(cloned,aircraft.id,livery);},[cloned,aircraft.id,livery,gradedMats]);
  useFrame((_,dt)=>animate(flight,dt,useFlyStore.getState().cameraMode==='photo',readReducedMotion()));
  useEffect(()=>()=>disposeFleetGeometry(cloned),[cloned]);
  // Style-driven fresnel rim (discrete write — never per frame)
  useEffect(() => {
    const cfg = PLAYER.hull.byStyle[mapStyle] ?? PLAYER.hull.byStyle.satellite;
    _hullRim.uRimColor.value.set(cfg.rim);
    _hullRim.uRimStrength.value = cfg.rimStrength * (mapStyle === 'satellite' && satelliteVisualsOn('models') ? 0.22 : 1);
  }, [mapStyle]);
  useEffect(
    () => () => {
      for (const m of gradedMats) m.dispose();
    },
    [gradedMats]
  );
  // LIVING WORLD AIRFRAME — begin
  // FLY_LIVING_WORLD.md (VAPOR_FX, AIRFRAME_DETAIL): the airframe finish
  // (panel lines, glass and a pilot, propeller discs, running lights that read
  // by day) and condensation round it, all in lib/fly/living-airframe.js. It
  // is imported here rather than at the top so every edit to this file stays
  // inside this block; it patches the graded materials after they exist (the
  // livery paint's own idiom). With both flags off the mount returns null and
  // nothing is patched, added or drawn.
  const livingAirframe = useRef(null);
  useEffect(() => {
    let live = true;
    let mounted = null;
    import('@/lib/fly/living-airframe').then(({ mountLivingAirframe }) => {
      if (!live) return;
      mounted = mountLivingAirframe({ flight, aircraft, entry, root: cloned, correction, anchors });
      livingAirframe.current = mounted;
    });
    return () => {
      live = false;
      if (livingAirframe.current === mounted) livingAirframe.current = null;
      mounted?.dispose();
    };
  }, [flight, aircraft, entry, cloned, correction, anchors, gradedMats]);
  useFrame((state, dt) => livingAirframe.current?.update(state, dt));
  // LIVING WORLD AIRFRAME — end
  // SHIP PASS LIGHT begin
  // FLY_SHIP_PASS.md LT-4 (AIRFRAME_SHADOW): receiveShadow and the cascade-0
  // fit for the player aircraft. Every edit to this file stays in this block.
  // The airframe receives the cinema cascades on High/Ultra (wing-root and
  // tail shadows); CinemaShadowRig fits cascade 0 to it in chase and photo.
  // receiveShadow is a uniform in three r185, so neither way recompiles.
  // Flag off: nothing here runs and the graded meshes keep receiveShadow
  // false exactly as above.
  const airframeReceive = useRef(null);
  useFrame(() => {
    if (!AIRFRAME_SHADOW_FLAG) return;
    const on = airframeShadowOn(useFlyStore.getState());
    const last = airframeReceive.current;
    if (last && last.on === on && last.mats === gradedMats) return;
    airframeReceive.current = { on, mats: gradedMats };
    cloned.traverse((o) => {
      if (o.isMesh && o.castShadow) o.receiveShadow = on;
    });
  });
  // SHIP PASS LIGHT end
  return (
    <group>
      <group rotation-y={correction.rotY} scale={correction.scale}>
        <primitive object={cloned} />
      </group>
      {!FINISH_EFFECTS_ON && <PlayerLights anchors={anchors} flight={flight} />}
      {/* Round 17: no burner on props, gliders or heavies — the component is
          simply not mounted, so those airframes carry zero flame nodes. */}
      {!FINISH_EFFECTS_ON && aircraft.afterburner?.enabled && (
        <Afterburner
          flight={flight}
          anchors={anchors}
          cfg={aircraft.afterburner}
          fidelity={entry.revision === 5}
          aircraftId={aircraft.id}
        />
      )}
    </group>
  );
}

// Module scope stays FIGHTER-ONLY on purpose: this fires at import time for
// every session, and preloading nine GLBs would cost every player who never
// opens the hangar. A saved pick is preloaded by FlyMode pre-canvas-mount, and
// the hangar preloads on card select.

// Precomputed nav colors (linear)
const _port = new Color(NAV_LIGHTS.port);
const _stbd = new Color(NAV_LIGHTS.starboard);
const _tail = new Color(NAV_LIGHTS.tail);
const _beacon = new Color(NAV_LIGHTS.beacon);
const _lightView = new Vector3();

function setPointColor(arr, i, c, k) {
  arr[i * 3] = c.r * k;
  arr[i * 3 + 1] = c.g * k;
  arr[i * 3 + 2] = c.b * k;
}

// Corrected-frame bbox of the raw model (raw bbox pushed through rotY+scale).
function correctedBox(model, correction) {
  const box = new Box3().setFromObject(model, true);
  const m = new Matrix4()
    .makeRotationY(correction.rotY)
    .multiply(
      new Matrix4().makeScale(correction.scale, correction.scale, correction.scale)
    );
  box.applyMatrix4(m);
  return box;
}

/**
 * Running lights on the hero: ONE additive Points draw (+1) — steady port/
 * starboard, DOUBLE-FLASH white tail + wingtip strobes, blinking belly beacon.
 * Anchors are corrected-frame bbox corners; colors strobed per frame on the
 * tiny attribute (no React state). Per-style emit clears the bloom threshold so
 * the lights GLOW at night/toy (red/green luma is low without the ×emit lift).
 */
function PlayerLights({ anchors, flight }) {
  const points = useRef();
  const { geometry, material } = useMemo(() => {
    const { box, center: c, tips, lights } = anchors;
    const len = box.max.z - box.min.z;
    const pts = [
      tips[0], // 0 port, measured red wingtip
      tips[1], // 1 starboard, measured green wingtip
      lights?.tail ?? [0, box.max.y, box.max.z - len * 0.06], // 2 tail, double-flash white
      [0, box.min.y, c.z], // 3 belly beacon, blink
      [tips[0][0], tips[0][1], tips[0][2] + .25],
      [tips[1][0], tips[1][1], tips[1][2] + .25],
      lights?.landing?.[0] ?? [c.x - .6, c.y - .35, box.min.z + len * .16],
      lights?.landing?.[1] ?? [c.x + .6, c.y - .35, box.min.z + len * .16],
    ];
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(pts.flat()), 3));
    geo.setAttribute('color', new BufferAttribute(new Float32Array(pts.length * 3), 3));
    const mat = new PointsMaterial({
      size: PLAYER.navLights.sizeM * Math.max(.75,Math.min(1.5,len/24)),
      vertexColors: true,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    softenAircraftLights(mat);
    return { geometry: geo, material: mat };
  }, [anchors]);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material]
  );

  useFrame(({ camera }) => {
    const attr = points.current?.geometry.attributes.color;
    if (!attr) return;
    const nl = PLAYER.navLights;
    const style = useFlyStore.getState().mapStyle;
    const steady = nl.steadyEmit[style] ?? nl.steadyEmit.satellite;
    const strobeE = nl.strobeEmit[style] ?? nl.strobeEmit.satellite;
    const beaconE = nl.beaconEmit[style] ?? nl.beaconEmit.satellite;
    const t = performance.now() / 1000;
    const a = attr.array;
    setPointColor(a, 0, _port, steady);
    setPointColor(a, 1, _stbd, steady);
    // Double-flash: two quick pops (gap apart), then a long dark gap.
    const flash = (off) => {
      const ph = (t * nl.strobeHz + off) % 1;
      return ph < nl.strobeDuty || (ph >= nl.strobeGap && ph < nl.strobeGap + nl.strobeDuty)
        ? strobeE
        : 0;
    };
    setPointColor(a, 2, _tail, flash(0)); // tail double-flash
    setPointColor(a, 4, _tail, flash(0.5)); // wingtip strobes, half-cycle offset
    setPointColor(a, 5, _tail, flash(0.5));
    // Belly beacon: slow blink with a dim ember between flashes
    const bph = (t * nl.beaconHz) % 1;
    setPointColor(a, 3, _beacon, beaconE * (bph < 0.4 ? 1 : nl.beaconEmber));
    // Landing lamps track deployed gear, not merely altitude. Forward-facing
    // visibility keeps them from shining through the tail in chase view.
    points.current.worldToLocal(_lightView.copy(camera.position));
    const facing = -_lightView.z / Math.max(1, _lightView.length());
    const landing = (flight.operations?.gear ?? 0) * 2.8 * smoothBand(.55, .9, facing);
    setPointColor(a, 6, _tail, landing);
    setPointColor(a, 7, _tail, landing);
    attr.needsUpdate = true;
  });

  return <points ref={points} geometry={geometry} material={material} frustumCulled={false} />;
}

/**
 * Engine-aligned afterburners: feathered blue cores, warm shear layers and
 * shock cells, merged into ONE draw when lit (zero at cruise). Throttle is
 * read from flight.speed (the HUD's own speed source — no per-frame store
 * subscription): OFF at cruise, ramping to a FULL bloom-clearing flame near the
 * boost preset. PLANE-LOCAL (corrected-frame, real meters) — no world-bend.
 *
 * Round 17: `cfg` is the aircraft's burner descriptor. startMps/fullMps make the
 * ramp relative to THAT airframe's envelope (the Dart's 420 boost lights its
 * flame at 200, not the fighter's 250→720), and `scale` sizes the plume to the
 * airframe. The fighter's cfg is PLAYER.afterburner's own values at scale 1.
 */
const plumeRadius = { fighter: .55, military: .40, 'warbird-jet': .29, concorde: .63 };
function Afterburner({ flight, anchors, cfg, fidelity, aircraftId }) {
  const radius = fidelity ? plumeRadius[aircraftId] ?? cfg.radius : cfg.radius;
  const exhaust = useMemo(() => createEngineExhaust(anchors.engines, cfg.scale ?? 1, radius), [anchors, cfg, radius]);
  useEffect(() => () => exhaust.dispose(), [exhaust]);
  useEffect(() => registerSkyOverlay(exhaust.mesh), [exhaust]);
  useFrame((_, dt) => {
    if(useFlyStore.getState().cameraMode==='photo')return;
    const cinema = cinematicEarthOn();
    const speedPower = Math.max(0, Math.min(1, (flight.speed - cfg.startMps) / (cfg.fullMps - cfg.startMps)));
    // Thrust should be visible on engagement, before the aircraft has accelerated.
    const fullPower = flight.operations?.lowSpeed ? flight.enginePower > .95 : flight.boosting;
    const target = fidelity ? reheatLevel(flight.engineSpool, fullPower)
      : flight.dynamics?.active ? (flight.boosting ? Math.max(.65, speedPower) : 0)
      : cinema && flight.boosting ? Math.max(.65, speedPower) : speedPower;
    const u = exhaust.uniforms;
    u.uExhaustCinema.value = cinema ? 1 : 0;
    u.uExhaustPower.value += (target - u.uExhaustPower.value) * (1 - Math.exp(-Math.min(dt, .1) * 10));
    u.uExhaustTime.value += Math.min(dt, .1);
    exhaust.mesh.visible = u.uExhaustPower.value > .015 && (fidelity || !flight.operations?.grounded);
  });
  return <primitive object={exhaust.mesh} dispose={null} />;
}

/** Phase-2 primitive plane — loading fallback only. */
function PrimitivePlane() {
  const prop = useRef();
  useFrame((_, delta) => {
    if(useFlyStore.getState().cameraMode==='photo')return;
    if (prop.current) prop.current.rotation.z += delta * 45;
  });

  return (
    <group scale={2.2}>
      {/* fuselage */}
      <mesh rotation-x={Math.PI / 2}>
        <capsuleGeometry args={[1.1, 7, 6, 12]} />
        <meshStandardMaterial color="#e63946" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0, -4.6]} rotation-x={-Math.PI / 2}>
        <coneGeometry args={[1.08, 1.6, 12]} />
        <meshStandardMaterial color="#2b2d42" roughness={0.35} />
      </mesh>
      <group ref={prop} position={[0, 0, -5.5]}>
        <mesh>
          <boxGeometry args={[7.5, 0.55, 0.12]} />
          <meshStandardMaterial color="#1d1d27" roughness={0.6} />
        </mesh>
        <mesh rotation-z={Math.PI / 2}>
          <boxGeometry args={[7.5, 0.55, 0.12]} />
          <meshStandardMaterial color="#1d1d27" roughness={0.6} />
        </mesh>
      </group>
      <mesh position={[0, 0.35, -0.6]}>
        <boxGeometry args={[13, 0.28, 2.6]} />
        <meshStandardMaterial color="#f1faee" roughness={0.5} />
      </mesh>
      <mesh position={[-6.6, 0.55, -0.6]}>
        <boxGeometry args={[0.35, 0.7, 2.6]} />
        <meshStandardMaterial color="#e63946" roughness={0.5} />
      </mesh>
      <mesh position={[6.6, 0.55, -0.6]}>
        <boxGeometry args={[0.35, 0.7, 2.6]} />
        <meshStandardMaterial color="#e63946" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.15, 4.1]}>
        <boxGeometry args={[5, 0.22, 1.5]} />
        <meshStandardMaterial color="#f1faee" roughness={0.5} />
      </mesh>
      <mesh position={[0, 1.15, 4.3]}>
        <boxGeometry args={[0.22, 2.2, 1.6]} />
        <meshStandardMaterial color="#e63946" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.95, -1.6]}>
        <sphereGeometry args={[0.85, 12, 10]} />
        <meshStandardMaterial color="#74c0e3" roughness={0.15} metalness={0.2} />
      </mesh>
    </group>
  );
}
