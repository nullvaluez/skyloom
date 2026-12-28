'use client';
/* eslint-disable react-hooks/immutability -- R3F meshes and the runtime are an imperative simulation bus; frame updates intentionally mutate GPU objects without React renders. */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  CanvasTexture,
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Vector2,
  Vector3,
} from 'three';
import { GLOBE, SKY, SKY_OVERLAYS, TOY, TRAFFIC, TRAFFIC_HORIZON, WORLD } from '@/lib/fly/fly-constants';
import { buildArchetypeGeometries } from '@/lib/fly/traffic-geometries';
import { loadTrafficGeometries } from '@/lib/fly/model-loader';
import { MODEL_SURFACE_ROLES } from '@/lib/fly/assets';
import { satelliteVisualsOn } from '@/lib/fly/satellite-visuals';
import { applyBendAirAnchor, applyOverlayCloudGate, horizonFade, setNavTime } from '@/lib/fly/toy-world/world-bend';
import { createTrafficNavMaterial } from '@/lib/fly/world-material-factories';
import { useFlyStore } from '@/stores/fly-store';
import { DetailedTraffic } from '@/lib/fly/detailed-traffic';
import { createInspectModel, quickInspectOn } from '@/lib/fly/inspect-model';
import { projectModelMatrix } from '@/lib/fly/render-scale';
import { faceCameraInto, getTrueScaleK } from '@/lib/fly/true-scale';
import { registerSkyOverlay } from '@/lib/fly/sky-overlay-pass';
import { cinemaOn } from '@/lib/fly/cinema-policy';
import { AircraftLights } from '@/lib/fly/aircraft-lights';
import { FINISH_EFFECTS_ON } from '@/lib/fly/finish-line';
import { fleetGlow, withLamps } from '@/lib/fly/finish/effects/lamps';
import { TouchdownSmoke } from '@/lib/fly/fleet-smoke';
import { FLEET_VIEW } from '@/lib/fly/observation-config';
import { getR25Sky } from '@/lib/fly/r25-sky';
import { worldToSite } from '@/lib/fly/lounge-site';
import { createTrafficOperatorPaint, attachTrafficOperatorPaint, detachTrafficOperatorPaint, bindTrafficOperatorGeometry, writeTrafficOperatorPaint } from '@/lib/fly/traffic-operator-paint';
import { frameLeanOn } from '@/lib/fly/frame-lean';
import { leanEmptyInstances } from '@/lib/fly/frame-loop-lean';
import { asPicture } from '@/lib/fly/finish/pace/when-linked';

// FRAME LEAN (stream R): resolved once. Off = the frame loop at HEAD, untouched.
const LEAN_LOOP = frameLeanOn('loop');

// Upload only the instances that will be drawn. A full-capacity upload of
// every pool every frame was ~0.5 MB of buffer traffic for a handful of
// aircraft. A zero-length range would mean "to the end", so an empty pool
// uploads nothing (nothing past `count` is drawn).
function uploadPrefix(attribute, used) {
  if (!attribute || used <= 0) return;
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, used * attribute.itemSize);
  attribute.needsUpdate = true;
}

const _dummy = new Object3D();
const _bufferSize = new Vector2();
const _geoProbe = new Vector3();
const _siteProbe = { x: 0, z: 0 };
const _selected = new Set();
const _wind = { x: 0, z: 0 };
const _color = new Color();
const _colors = new Map(); // a dozen class colours: their text is read once, not for every contact in every picture
const colorOf = (text) => { let c = _colors.get(text); if (c === undefined) _colors.set(text, (c = new Color(text))); return c; };
const _fog = new Color(SKY.fogColor);
const _dotFog = new Color();
// Satellite far-LOD dots recede toward the LIVE haze with TRUE range (see the loop).
const FAR_DOT = { startM: 30000, endM: 110000, floor: 0.35 };
const smooth01 = (v) => {
  const t = v < 0 ? 0 : v > 1 ? 1 : v;
  return t * t * (3 - 2 * t);
};

// Stale traffic fades toward the style's haze, not always daylight blue
const FOG_BY_STYLE = { satellite: SKY.fogColor, toy: TOY.fogColor };

function setTrafficSurface(meshes, cinematic) {
  if (meshes.__cinematicSurface === cinematic) return;
  const surface = cinematic ? MODEL_SURFACE_ROLES.paintedAircraft :
    { roughness: 0.35, metalness: 0.5, envMapIntensity: 1 };
  for (const mesh of meshes) {
    mesh.material.roughness = surface.roughness;
    mesh.material.metalness = surface.metalness;
    mesh.material.envMapIntensity = surface.envMapIntensity;
  }
  // Uniform-only style transition: retain geometry, materials and program keys.
  meshes.__cinematicSurface = cinematic;
}

/**
 * Round 13 Phase 2: procedural far-LOD billboard sprite — a soft radial glow
 * with a faint wing/fuselage cross, generated to a CanvasTexture at startup (no
 * asset, no network). Set as the billboard material MAP so far traffic reads as
 * a distant aircraft glint on the SAME instanced draw, not a colored square.
 */
function makeBillboardSprite() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  // Faint silhouette hint: wings + fuselage cross (additive over the glow)
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(8, 30, 48, 4); // wings
  ctx.fillRect(30, 12, 4, 40); // fuselage
  const tex = new CanvasTexture(c);
  tex.anisotropy = 2;
  return tex;
}

/**
 * Live traffic rendering: one raw InstancedMesh per archetype (NOT drei
 * <Instances> — its per-frame declarative update overhead is documented) +
 * one shared camera-facing billboard pool beyond modelLodDistanceM. All
 * matrices are written in the REBASED frame (instanceMatrix is float32 on
 * the GPU — absolute mercator coords would jitter). Stale ladder shows up
 * as color dim toward the fog color and a shrink-out on removal.
 * useFrame priority -45: after flight (-50), before plane pose (-30).
 */
export function TrafficLayer({ runtime, flight, origin }) {
  const camera = useThree((s) => s.camera);
  const renderer = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const detailedRef=useRef(null),detailedMount=useRef(null);
  const leanList=useRef([]),leanState=useRef({ frame: -1, hidden: 0 });
  // Aircraft lights and touchdown smoke: sky overlays (drawn after the cloud
  // composite, depth-tested), one draw each.
  const lights = useMemo(() => (FINISH_EFFECTS_ON ? withLamps(new AircraftLights()) : new AircraftLights()), []);
  const smoke = useMemo(() => new TouchdownSmoke(), []);
  useEffect(() => lights.glow.overlay(), [lights]);
  useEffect(() => registerSkyOverlay(smoke.mesh), [smoke]);
  useEffect(() => () => { lights.dispose(); smoke.dispose(); }, [lights, smoke]);
  useEffect(()=>{
    const detailed=new DetailedTraffic();detailedRef.current=detailed;detailedMount.current?.add(detailed.group);
    return()=>{detailedRef.current=null;detailed.dispose();runtime.liveFleetReady=false;delete runtime.retryLiveFleet;};
  },[runtime]);

  const meshes = useMemo(
    () =>
      buildArchetypeGeometries().map((geometry) => {
        // Round 15: primitives ship BAKED LIVERIES (a per-part vertex `color`
        // attribute + userData.bakedColors). Those hulls are tinted white by
        // the frame loop exactly like a GLB — otherwise the per-instance
        // CLASSIFICATION color paints them (warbirds fly private N-numbers →
        // `private` → #a78bfa, the round-14 "purple warbird" bug). The
        // `unknown` blob deliberately carries no baked color and stays
        // classification-tinted.
        const painted = geometry.userData?.bakedColors === true;
        // Round 8: glossier hull (0.35/0.5) — the moonlit night reads specular
        // Altitude-aware bend, evaluated at the INSTANCE anchor: grounded
        // traffic hugs the drawn terrain, airborne traffic caps its drop so
        // it never sinks below eye level — and the whole model translates
        // rigidly (per-vertex air-drop sheared rim objects vertically).
        // Round 8: baked nav-light emissive (aEmissive from the GLB bake;
        // primitive boot geometries lack it → reads 0 → dark, safe)
        const material = createTrafficNavMaterial(painted);
        const mesh = new InstancedMesh(geometry, material, TRAFFIC.maxPerArchetype);
        mesh.instanceMatrix.setUsage(DynamicDrawUsage);
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh._painted = painted; // white instance tint — see the frame loop
        return mesh;
      }),
    []
  );
  useEffect(() => {
    const paint = createTrafficOperatorPaint();
    if (!paint) return;
    meshes.forEach((mesh, archetype) => attachTrafficOperatorPaint(mesh, archetype, paint, TRAFFIC.maxPerArchetype));
    return () => {
      meshes.forEach(detachTrafficOperatorPaint);
      paint.dispose();
    };
  }, [meshes]);

  useEffect(() => {
    if (!quickInspectOn()) return;
    const model = createInspectModel(renderer, scene, detailedRef.current, meshes);
    runtime.inspectModel = model;
    return () => {
      if (runtime.inspectModel === model) delete runtime.inspectModel;
      model.dispose();
    };
  }, [runtime, renderer, scene, meshes]);

  const billboards = useMemo(() => {
    const material = new MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      // Round 13 Phase 2: soft-glow sprite (white rgb / shaped alpha) — the
      // per-instance tint still colors it, the same instanced draw now reads
      // as a distant glint. map is disposed with the mesh below.
      map: TRAFFIC.billboardSprite ? makeBillboardSprite() : null,
    });
    // Far-LOD dots: anchor-evaluated air bend. These quads GROW with
    // distance — per-vertex drop stretched ones straddling the AGL blend
    // band into giant vertical bars at the rim ("vertical contrails").
    applyBendAirAnchor(material, GLOBE.trafficBend);
    // Drawn after the cloud composite: a cloud IN FRONT still dims the dot
    // (floored — a light glowing through cloud), identity outside that pass.
    if (SKY_OVERLAYS.cloudGate.enabled && SKY_OVERLAYS.cloudGate.billboards)
      applyOverlayCloudGate(material, { floor: SKY_OVERLAYS.cloudGate.markFloor });
    const mesh = new InstancedMesh(new PlaneGeometry(1, 1), material, TRAFFIC.maxBillboards);
    const presence=new InstancedBufferAttribute(new Float32Array(TRAFFIC.maxBillboards).fill(1),1).setUsage(DynamicDrawUsage);
    mesh.geometry.setAttribute('aTrafficPresence',presence);
    const before=material.onBeforeCompile,key=material.customProgramCacheKey();
    material.onBeforeCompile=(shader,renderer)=>{
      before?.(shader,renderer);
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float aTrafficPresence; varying float vTrafficPresence;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvTrafficPresence=aTrafficPresence;');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vTrafficPresence;')
        .replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=vTrafficPresence;');
    };
    material.customProgramCacheKey=()=>`${key}|quiet-traffic-v1`;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    // instanceColor exists from birth: SkyOverlayPass compiles each overlay
    // once, at first sight — before any traffic arrives — and a colour buffer
    // created later would change the program mid-flight.
    mesh.setColorAt(0, _color.set(0xffffff));
    mesh.instanceColor.setUsage(DynamicDrawUsage);
    mesh.count = 0;
    mesh.frustumCulled = false;
    return mesh;
  }, []);
  // The far-LOD glints are THE distance cue past the hull LOD and sit against
  // the sky by construction (farLiftBoost): draw them after the cloud
  // composite so the daytime sky replacement cannot erase them.
  useEffect(() => registerSkyOverlay(billboards), [billboards]);

  // GLB asset pass: primitives render instantly; each archetype's merged
  // vertex-colored geometry swaps in when its model resolves (per-model
  // failure keeps the primitive — which now has its own baked livery). Vertex
  // colors need a white instance tint as the base — the frame loop checks
  // mesh._painted, which a swap sets alongside _isModel.
  useEffect(() => {
    let cancelled = false;
    // R22 SANCTIONED BUGFIX (B SETTLE, determinism — unflagged, the R21
    // beacon-latch precedent). This effect depends on [meshes, runtime], and
    // `runtime` is re-created for ordinary reasons — so on a re-run it
    // re-entered a fleet that had ALREADY swapped: every archetype's GLB was
    // re-fetched, re-merged and re-oriented (a multi-model CPU burst that
    // lands wherever the remount lands), the live geometry was disposed and
    // replaced with an identical copy, and `runtime.modelsReady` was driven
    // false→true a second time — which is a BOOT GATE input. The latch is the
    // mesh array's own (`meshes` is memoized per component instance, so a
    // genuinely new fleet gets a fresh one and still loads).
    if (meshes.__glbSwapped) {
      runtime.modelsReady = true;
      return undefined;
    }
    loadTrafficGeometries().then((geos) => {
      if (cancelled) return;
      meshes.__glbSwapped = true;
      geos.forEach((geo, i) => {
        const mesh = meshes[i];
        if (!geo || !mesh) return;
        mesh.geometry.dispose();
        mesh.geometry = geo;
        bindTrafficOperatorGeometry(mesh);
        mesh.material.vertexColors = true;
        mesh.material.needsUpdate = true;
        mesh._isModel = true;
        mesh._painted = true;
      });
      // R9-1 boot gate (b): the fleet pass settled (per-model failures
      // degrade to primitives inside the loader — this still counts done).
      runtime.modelsReady = true;
    });
    return () => {
      cancelled = true;
    };
  }, [meshes, runtime]);

  useEffect(() => {
    return () => {
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        mesh.material.dispose();
        mesh.dispose();
      }
      billboards.geometry.dispose();
      billboards.material.map?.dispose();
      billboards.material.dispose();
      billboards.dispose();
    };
  }, [meshes, billboards]);

  useFrame((frameState, delta) => {
    const detailed=detailedRef.current;
    const traffic = runtime.traffic;
    if (!traffic||!detailed) return;

    // Nav-light strobe/beacon clock — ONE uniform write for the whole fleet
    setNavTime(runtime.explorerVisualTime??performance.now()/1000);

    const items = useFlyStore.getState().cameraMode==='photo'||traffic.frameSec?traffic.items:traffic.update(performance.now() / 1000, flight.pos); // frameSec: FlyScene has them where they are in this picture
    const mapStyleNow = useFlyStore.getState().mapStyle;
    // Geometry builds one mesh per frame (far silhouettes, family mids, the
    // common heroes, then any hero a contact asks for).
    if (mapStyleNow === 'satellite' && detailed.prepare() && !detailed.stats.ready && !detailed.compiling) {
      detailed.compiling=true;
      runtime.inspectModel?.warm();
      // As it will be drawn: into the picture, not onto the canvas, or three makes other programs than the ones that are drawn.
      const target=renderer.getRenderTarget();renderer.setRenderTarget(asPicture());
      try{renderer.compileAsync(detailed.group,camera,scene).then(()=>{if(!detailed.disposed){detailed.stats.ready=true;runtime.liveFleetReady=true;}}).catch(()=>{detailed.stats.compileFailed=true;});}
      finally{renderer.setRenderTarget(target);}
    }
    const ax = origin.anchor.x;
    const az = origin.anchor.z;
    const liveState=useFlyStore.getState();
    const quietTraffic=cinemaOn(liveState)&&!liveState.spotting&&!runtime.airportWatch?.active;
    const focusedHex=liveState.inspectHex??runtime.targeting?.lockedHex??runtime.hoverHex;
    // Observation lounge: every contact within FLEET_VIEW.modelRangeM of the
    // seat is a real model, LOD follows the projected size (binoculars), and
    // the observer's selection earns hero detail.
    const watch = runtime.airportWatch;
    const observing = !!watch?.active && mapStyleNow === 'satellite';
    const glass = runtime.foot?.glasses?.mag > 1.2 && mapStyleNow === 'satellite' ? runtime.foot.glasses : null; // FOOT: what is seen through binoculars is a model, as from the lounge
    const modelRangeM = observing || glass ? FLEET_VIEW.modelRangeM : TRAFFIC.modelLodDistanceM;
    _selected.clear();
    for (const hex of [watch?.active ? watch.selected : null, glass?.hex ?? null, liveState.inspectHex, runtime.targeting?.lockedHex]) if (hex) _selected.add(hex);
    const env = runtime.cinemaEnvironment;
    const night = env ? env.night : Math.min(1, Math.max(0, 1 - (runtime.sun?.frac ?? 1) / 0.35));
    const frameNow = performance.now() / 1000;
    renderer.getDrawingBufferSize(_bufferSize);
    const wx = runtime.weather?.wx;
    _wind.x = (wx?.windX ?? 0) * 0.5; _wind.z = (wx?.windZ ?? 0) * 0.5;
    lights.begin(night);
    if (FINISH_EFFECTS_ON) fleetGlow(detailed.shared.uFleetNight.value, night, runtime.sun?.sinEl); // FINISH LINE (EFFECTS)
    else detailed.shared.uFleetNight.value.set(night * 2.4, night * 1.6, 0.4 + night * 3, 0);
    // The surface drawn under a point: the lounge's airport set (apron and
    // pier) inside its footprint while observing, else the refined terrain.
    const set = observing && runtime.airportSet?.site === watch.site ? runtime.airportSet : null;
    const groundUnder = (x, z) => {
      if (set) {
        const l = worldToSite(set.site, x, z, _siteProbe), L = set.layout;
        if (l.x > L.apron.x0 && l.x < L.apron.x1 && l.z > L.apron.z0 && l.z < L.terminal.z1) return set.apronY() + set.groundAt(l.x, l.z);
      }
      _geoProbe.set(x, 0, z);
      const g = runtime.engine.worldToGeo(_geoProbe), sample = runtime.engine.getGroundAt?.(g.x, g.y);
      return sample && Number.isFinite(sample.elev) ? sample.elev : null;
    };
    detailed.update(runtime.others?.stand(items,camera,Math.min(delta||0,.1))??items,flight,origin,liveState.qualityTier, // FINISH LINE (SCREENS): who is looked at stands nearer
      liveState.inspectHex??runtime.targeting?.lockedHex,mapStyleNow==='satellite',runtime.explorerVisualTime??performance.now()/1000,{
      runtime, renderer, scene, camera, heightPx: _bufferSize.y || 1080, observing, glass: !!glass, selectedSet: _selected, modelRangeM,
      groundAt: runtime.engine ? groundUnder : null,
      airportY: observing ? watch.site?.groundY ?? null : null,
      dt: Math.min(delta || 0, 0.25), now: frameNow, lights: mapStyleNow === 'satellite' ? lights : null,
      smoke: mapStyleNow === 'satellite' ? smoke : null, origin, wind: _wind,
      // Parked scenery (observation/ParkedFleet.jsx) shares the fleet budget.
      reserve: observing ? runtime.parkedFleet ?? null : null,
    });
    runtime.liveFleet=detailed.stats;runtime.liveCasters=detailed.shadows;runtime.liveNear=detailed.near;runtime.liveCompany=detailed.company;
    runtime.retryLiveFleet=()=>{if(detailed.stats.compileFailed){detailed.stats.compileFailed=false;detailed.compiling=false;}};
    setTrafficSurface(meshes, mapStyleNow === 'satellite' && satelliteVisualsOn('models'));
    _fog.set(FOG_BY_STYLE[mapStyleNow] ?? SKY.fogColor);
    // Satellite far dots recede into the haze the scene is ACTUALLY using —
    // FlyScene drives scene.fog from the time-of-day rim, so a night dot
    // sinks into the dark instead of turning pale blue-white.
    _dotFog.copy(mapStyleNow === 'satellite' && scene.fog ? scene.fog.color : _fog);
    // Round 13 Phase 2: hull PRESENCE floor over dark ground — over-drive the
    // per-instance tint so lit hulls × dim moonlight never read as black cutouts.
    // Toy is always dark; satellite ramps the lift in only as the sun sets, so
    // bright daylight imagery keeps gain 1 (byte-identical certified day look).
    const hp = TRAFFIC.hullPresence;
    let hullGain = 1;
    if (mapStyleNow === 'toy') {
      hullGain = hp.toy;
    } else if (mapStyleNow === 'satellite') {
      const nightT = Math.min(1, Math.max(0, 1 - (runtime.sun?.frac ?? 1) / hp.satDayFrac));
      hullGain = 1 + (hp.satelliteNight - 1) * nightT;
    }

    for (const mesh of meshes) mesh._used = 0;
    let billboardsUsed = 0;
    let horizonFaded = 0;
    // TRUE_SCALE: billboards take the camera's own (anisotropic) world basis,
    // which must be this frame's. Nothing to do at k0 = 1.
    const trueScaleView = getTrueScaleK() !== 1;
    if (trueScaleView) camera.updateMatrixWorld();

    for (const it of items) {
      const x = it.rx - ax;
      const y = it.ryd; // drawn-frame render Y (round 8.5 H1; = ry in satellite)
      const z = it.rz - az;

      // Round 11 horizon fade: computed ONCE here (priority -45, after
      // setBendEye at -50 wrote this frame's uEyeY/uBendK), stashed on the
      // shared track item so tracers (-44) and the LabelCanvas RAF read the
      // same value. Distance MUST be world-XZ hypot to match the GPU's bendD
      // and the sqrt(alt/k) horizon — it.distM is mercator-corrected true
      // meters (~35% off at NYC latitudes) and would shift the fade radius.
      const dW = Math.hypot(it.rx - flight.pos.x, it.rz - flight.pos.z);
      it.horizonFade = horizonFade(dW, y, TRAFFIC_HORIZON);
      if (it.horizonFade <= 0.02) {
        // Fully past the horizon: no instance at all (overdraw win). The
        // minimap intentionally still shows it — it's radar, not eyes.
        horizonFaded += 1;
        continue;
      }
      if (it.livingDetailed) continue;

      if (it.distM < modelRangeM) {
        // R14: out-of-range archetype falls back to the UNKNOWN blob (index 8).
        // It is no longer the last mesh — warbird-prop/jet/heavy/classic-transport
        // occupy 9–12, so meshes.length-1 would wrongly resolve to classic-transport.
        const mesh = meshes[it.archetype] ?? meshes[8];
        if (mesh._used >= TRAFFIC.maxPerArchetype) continue;
        // Anything carrying its own vertex colors — a swapped-in GLB or a
        // round-15 baked-livery primitive — tints WHITE so classification can
        // never repaint a hull. Only the `unknown` blob stays class-colored.
        _color.copy(colorOf(mesh._painted ? '#ffffff' : it.meta?.color || '#9ca3af'));
        // Round 13 Phase 2: lift the hull out of black over dark ground, BEFORE
        // the stale fog-lerp (so ghosting still dims relative to the lifted base)
        if (hullGain !== 1) _color.multiplyScalar(hullGain);
        const eff = it.opacity * it.horizonFade;
        if (eff < 1) _color.lerp(_fog, 1 - eff);
        const fix = it.fix1;
        const speed = Math.hypot(fix.vE, fix.vN);
        const pitch = speed > 20 ? Math.atan2(fix.vUp, speed) : 0;
        _dummy.position.set(x, y, z);
        _dummy.rotation.order = 'YXZ';
        _dummy.rotation.set(pitch, -it.yaw, -it.bank);
        const s = it.scaleK;
        _dummy.scale.set(s, s, s);
        _dummy.updateMatrix();
        projectModelMatrix(_dummy.matrix,1/Math.cos(it.fix1.latRad));
        mesh.setMatrixAt(mesh._used, _dummy.matrix);
        mesh.setColorAt(mesh._used, _color);
        writeTrafficOperatorPaint(mesh, it, mesh._used, mapStyleNow === 'satellite');
        mesh._used += 1;
        // GLB / primitive archetypes: their shader carries the navigation
        // lights (applyNavLights); add the anti-collision beacon and strobes.
        if (mapStyleNow === 'satellite') lights.addPoint(x, y, z, it.yaw, 0, it, { strobe: !(it.flags & 1), eff });
      } else {
        if (billboardsUsed >= TRAFFIC.maxBillboards) continue;
        const quiet=quietTraffic&&it.hex!==focusedHex;
        _color.copy(colorOf(quiet?'#d7e0e6':it.meta?.color || '#9ca3af'));
        // Satellite: far dots recede into the haze with range (drawn after the
        // cloud composite they no longer vanish against the day sky, and a
        // sky full of equal dots reads as a starfield — user, live review).
        // The spot trails' own glint carries traffic within reach.
        const recede = mapStyleNow === 'satellite' ? 1 - (1 - FAR_DOT.floor) * smooth01((it.distM - FAR_DOT.startM) / (FAR_DOT.endM - FAR_DOT.startM)) : 1;
        const eff = it.opacity * it.horizonFade * recede;
        if (eff < 1) _color.lerp(_dotFog, 1 - eff);
        _dummy.position.set(x, y, z);
        _dummy.quaternion.copy(camera.quaternion); // camera-facing
        // Grow with distance so far traffic stays a visible speck
        const s =
          TRAFFIC.billboardSizeM *
          WORLD.trafficDisplayScale *
          Math.max(1, it.distM / TRAFFIC.modelLodDistanceM) *
          it.scaleK * (quiet ? .62 : 1) / (glass ? glass.mag : 1);
        _dummy.scale.set(s, s, s);
        // TRUE_SCALE: the camera QUATERNION shears under S; its world basis
        // renders the quad square and screen-aligned.
        if (!(trueScaleView && faceCameraInto(_dummy.matrix, camera, _dummy.position, s))) _dummy.updateMatrix();
        billboards.setMatrixAt(billboardsUsed, _dummy.matrix);
        billboards.setColorAt(billboardsUsed, _color);
        billboards.geometry.attributes.aTrafficPresence.setX(billboardsUsed,quiet ? .22 : 1);
        billboardsUsed += 1;
        // Far contacts at night, seen from the lounge: their beacons and
        // strobes are what you see (flight mode keeps its far dots as they were).
        if (observing && night > 0.05 && it.distM < FLEET_VIEW.lights.billboardRangeM) lights.addPoint(x, y, z, it.yaw, 0, it, { eff: eff * night });
      }
    }

    for (const mesh of meshes) {
      mesh.count = mesh._used;
      uploadPrefix(mesh.instanceMatrix, mesh._used);
      if (mesh.instanceColor) uploadPrefix(mesh.instanceColor, mesh._used);
      uploadPrefix(mesh.userData.operatorAttribute, mesh._used);
    }
    const exposure = getR25Sky().exposure || 1;
    // GATE TO GATE: the player's own lights and tyre smoke join the shared
    // GlowPoints and smoke pools here (PLAYER_GLOW_LIGHTS / OPS_FX, W2 E).
    runtime.playerFeed?.(lights, smoke, origin, frameNow, mapStyleNow === 'satellite' ? exposure : 0);
    lights.end(camera, _bufferSize.y || 1080, runtime.explorerVisualTime ?? frameNow, mapStyleNow === 'satellite' ? exposure : 0, 0);
    if (mapStyleNow === 'satellite') {
      // Smoke lit like the scene: sunlit tops, sky-lit undersides.
      const key = env?.keyColor ?? [1, 1, 1], fill = env?.fillColor ?? [0.5, 0.6, 0.8], sun = Math.min(4, env?.sun ?? 3);
      const lit = [0, 1, 2].map((k) => (fill[k] * 0.35 + key[k] * sun * 0.16) * exposure);
      const shade = [0, 1, 2].map((k) => fill[k] * 0.32 * exposure);
      smoke.update(origin, frameNow, Math.min(delta || 0, 0.1), lit, shade);
    } else smoke.update(origin, frameNow, 0, null, null);
    runtime.fleetLights = lights.stats;
    runtime.fleetSmoke = { puffs: smoke.puffs.length, emitting: smoke.emitters.size };
    billboards.count = billboardsUsed;
    uploadPrefix(billboards.instanceMatrix, billboardsUsed);
    if (billboards.instanceColor) uploadPrefix(billboards.instanceColor, billboardsUsed);
    uploadPrefix(billboards.geometry.attributes.aTrafficPresence, billboardsUsed);

    // FRAME LEAN (stream R): an instanced mesh with nothing to draw is not
    // submitted (three would still bind its program and upload its uniforms in
    // every pass). The live fleet's families join once its programs are warm.
    if (LEAN_LOOP) {
      const list = leanList.current;
      list.length = 0;
      for (const mesh of meshes) list.push(mesh);
      list.push(billboards);
      if (detailed.stats.ready) for (const child of detailed.group.children) if (child.isInstancedMesh) list.push(child);
      leanEmptyInstances(list, leanState.current);
      runtime.trafficLean = leanState.current;
    }

    if (process.env.NODE_ENV === 'development' && window.__flyStats) {
      window.__flyStats.horizonFaded = horizonFaded;
    }
  }, -45);

  return (
    // Round 19 (probe determinism, Fable ruling 2): a dev-only handle on the
    // layer ROOT, in the established __flyClouds/__flyCirrus idiom. A pixel
    // probe that must still the live sky needs ONE object it can park —
    // verify-sat-night's foreground hide walks InstancedMeshes carrying
    // _isModel/_painted, which the BILLBOARD pool below carries neither of, so
    // ~80-140 far-LOD traffic sprites drifted through every "hidden traffic"
    // A/B in the (E) block. Parking the root is also future-proof: anything
    // this layer grows later is inside it by construction. Dev-only assignment,
    // zero product behaviour.
    <group
      ref={(el) => {
        if (process.env.NODE_ENV === 'development')
          window.__flyTraffic = el ?? null; // harness A/B park (root)
      }}
    >
      {meshes.map((mesh, i) => (
        <primitive key={i} object={mesh} />
      ))}
      <primitive object={billboards} />
      <primitive object={lights.mesh} />
      <primitive object={smoke.mesh} />
      <group ref={detailedMount} />
    </group>
  );
}
