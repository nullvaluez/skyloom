'use client';
import { FINISH_CITY_ON, FINISH_LAND_ON } from '@/lib/fly/finish-line';
import { createCinematicLandmarkMaterial } from '@/lib/fly/world-material-factories';
import { satelliteVisualsOn } from '@/lib/fly/satellite-visuals';
import { MONUMENT_MANIFEST } from '@/lib/fly/monument-models';

import { useEffect, useMemo, useRef } from 'react';
import { collectPlaced, placedBuilding, registerBuildingLayer } from '@/lib/fly/building-contact';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  CanvasTexture,
  CircleGeometry,
  DataTexture,
  DynamicDrawUsage,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshToonMaterial,
  NearestFilter,
  Object3D,
  RedFormat,
  SphereGeometry,
} from 'three';
import { buildPoiList } from '@/lib/fly/poi-data';
import { LAMBERT_ENV, LANDMARKS_3D, ONE_SUN, TOY_WORLD } from '@/lib/fly/fly-constants';
import { PALETTE } from '@/lib/fly/toy-world/toy-palette';
import { applyBendAnchor } from '@/lib/fly/toy-world/world-bend';
import { isMonumentSuppressed, monumentSuppressionEpoch } from '@/lib/fly/monument-models';
import {
  LANDMARK_ARCHETYPES,
  buildLandmarkGeometries,
  monumentScale,
} from '@/lib/fly/landmarks-3d';
import { trueHorizontalK } from '@/lib/fly/true-scale';

const _dummy = new Object3D();

/** Round 13 P5: soft radial-gradient alpha for the toy hero-halo ground pool
 *  (replaces the crude flat hemisphere "puddle" — a soft glow that tapers out). */
function makeHaloTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.5)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

const ARCH_COUNT = LANDMARK_ARCHETYPES.length;
const HALO_POOL = ARCH_COUNT * LANDMARKS_3D.poolPerArchetype;
/** Old models that still stand where CITY builds what the map knows: a waypoint the player asked for, two fairy-tale castles that are ones. A castle of four cones on Angkor Wat, the Pentagon or the White House is none. St. Peter's keeps its old dome until its own form is built: without it the map's parts read as an office tower. */
const STAY = new Set(['Information Entropy', 'Walt Disney World', 'Disneyland', 'Stonehenge', "St. Peter's Basilica"]);

/**
 * Round 8 (P5): procedural landmark monuments — the TownGlow recipe applied
 * to the landmark POI DB: one InstancedMesh per archetype (9 pools since the
 * round-8.5 'church'), plus ONE shared additive hero-halo dome under each
 * placed monument (medium/high tiers). Materials ride 'world-bend-anchor-r8'
 * via applyBendAnchor — rigid instanced ground objects must never ride the
 * per-vertex bend (round-6 lesson 2). Placement runs on a 2s cadence (never
 * per frame); a floating-origin rebase forces an immediate re-place.
 * +10 draws total (9 archetypes + halo).
 *
 * Round 11: mounts in SATELLITE too (was toy-only — the Day default had zero
 * landmarks). Style split, mirroring CloudField's isToy pattern:
 * - ground: toy stands on drawn ground (elev × exaggeration + lift);
 *   satellite stands on RAW DEM elevation
 * - material: toy keeps the neon vertex-colored toon ramp; satellite gets a
 *   sun-lit Lambert daylight tint (LANDMARKS_3D.satStyle) — the day sun/hemi
 *   light it, so monuments read as stone, not glow
 * - halo: satellite drops to satStyle.haloOpacity (0 skips the draw)
 * FlyScene keys this component by mapStyle, so a style switch is a clean
 * remount — materials never hot-swap mid-life.
 */
export function LandmarkMonuments({ flight, origin, engine, qualityTier, mapStyle, runtime }) {
  const buildings = useRef([]);
  useEffect(() => registerBuildingLayer(runtime, (columns, x, z, r, bottom) =>
    collectPlaced(columns, buildings.current, x, z, r, bottom)), [runtime]);
  const cinematic = mapStyle === 'satellite' && satelliteVisualsOn('models');
  const isToy = mapStyle !== 'satellite';
  const haloOpacity = isToy
    ? LANDMARKS_3D.haloOpacity
    : LANDMARKS_3D.satStyle.haloOpacity;
  // Over ground these glows never showed: transparent terrain was drawn over them. LAND's is opaque.
  const halosOn = qualityTier !== 'low' && haloOpacity > 0 && !FINISH_LAND_ON;
  const sites = useMemo(() => {
    const byArch = new Map(LANDMARK_ARCHETYPES.map((a) => [a, []]));
    for (const p of buildPoiList()) {
      if (p.kind === 'landmark' && p.lm && byArch.has(p.lm)) byArch.get(p.lm).push(p);
    }
    return byArch;
  }, []);
  const meshRefs = useRef({});
  const haloRef = useRef();
  const lastRef = useRef({ t: -Infinity, ax: NaN, az: NaN, sup: 0 });

  // Round 18 (A2): satellite builds the 'sat' VARIANT geometry — the same
  // archetypes plus setback ledges / cornice steps / a chamfered tower shaft /
  // buttress hints / a drum step, painted with value-only grey vertex colours.
  // The toy variant is the pre-R18 buffer byte-for-byte (its part list and
  // painter are literally unchanged), which is what keeps verify-monuments'
  // pixel gate honest. isToy is stable per-mount (keyed by mapStyle in
  // FlyScene), so this memo never rebuilds mid-life.
  const geometries = useMemo(() => buildLandmarkGeometries(isToy ? 'toy' : 'sat'), [isToy]);
  const haloGeometry = useMemo(() => {
    // Round 13 P5: toy hero-halo is a flat radial-gradient ground POOL (a disc
    // in the XZ plane, softened by the alphaMap) — replaces the crude flat
    // hemisphere "puddle". Satellite keeps the squashed hemisphere (P4).
    if (isToy) {
      const g = new CircleGeometry(1, 40);
      g.rotateX(-Math.PI / 2); // XZ plane, facing up
      return g;
    }
    return new SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  }, [isToy]);
  const material = useMemo(() => {
    if (cinematic) {
      return createCinematicLandmarkMaterial();
    }
    if (!isToy) {
      // Round 13 (P4) satStyle v2: a two-tone STONE toon ramp (was a flat
      // Lambert tint that read as near-invisible clay). The day sun/hemi shade
      // it; the 3-step grey gradient bands sunlit vs shaded faces so the
      // monument's form reads as daylight stone — no neon (vertexColors off).
      const ramp = new DataTexture(
        new Uint8Array(LANDMARKS_3D.satStyle.ramp),
        LANDMARKS_3D.satStyle.ramp.length,
        1,
        RedFormat
      );
      ramp.minFilter = NearestFilter;
      ramp.magFilter = NearestFilter;
      ramp.needsUpdate = true;
      // Round 18 (A2): vertexColors ON. The 'sat' geometry variant carries
      // VALUE-ONLY greys (r == g == b), so this multiplies the one stone tint
      // by a role/height modulation — base grime, sky bounce, light-catching
      // cornices — without introducing a single hue. The toy material below
      // keeps its own neon vertex palette, untouched.
      // R24 C (ONE_SUN, recon L3 fix 2): satellite monuments become
      // MeshLambert. Same draw count, same vertex-colour value palette, same
      // stone tint — but MeshToon is one of the materials three r185 gives NO
      // environment map to (WebGLPrograms.js:60-63 lists Standard/Lambert/Phong
      // only), so a Toon monument was lit by the single directional and nothing
      // else while every building beside it took the HDRI. That is the "stepped
      // clay on a photograph" read AND the R20 §5b.4 Taj night residual (+25.0
      // blue-minus-red vs a +18.4 baseline: at night the cool key WAS its whole
      // light). Lambert takes the same IBL the buildings take, so the monument
      // and its neighbours finally agree about where the light is.
      // The gradient ramp is dropped WITH the material class (a Lambert has no
      // gradientMap) — the banding it provided came from the toon ramp, and the
      // vertex-colour value modulation R18 added carries the form instead.
      if (ONE_SUN.enabled && ONE_SUN.monumentsLambert) {
        ramp.dispose();
        const ml = new MeshLambertMaterial({
          color: LANDMARKS_3D.satStyle.color,
          vertexColors: true,
        });
        // Coupled to LAMBERT_ENV (recon WB-7): three's Lambert defaults are
        // combine=MultiplyOperation / reflectivity=1, i.e. a mirror-reflection
        // lookup of the environment at full strength. Left at the default a
        // monument would take a view-dependent sky tint the buildings around it
        // are about to stop taking. Same knob, same block, one contract.
        if (LAMBERT_ENV.enabled) ml.reflectivity = LAMBERT_ENV.reflectivity;
        applyBendAnchor(ml);
        return ml;
      }
      const m = new MeshToonMaterial({
        color: LANDMARKS_3D.satStyle.color,
        gradientMap: ramp,
        vertexColors: true,
      });
      m.userData.__ramp = ramp; // disposed with the material below
      applyBendAnchor(m); // rigid ground objects anchor-bend in EVERY style
      return m;
    }
    // Same 3-step toon ramp as toy-world-engine — the monuments must shade
    // like the city they stand in (the stepped bands ARE the toy look).
    const ramp = new DataTexture(new Uint8Array([110, 190, 255]), 3, 1, RedFormat);
    ramp.minFilter = NearestFilter;
    ramp.magFilter = NearestFilter;
    ramp.needsUpdate = true;
    const m = new MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
    m.userData.__ramp = ramp; // disposed with the material below
    applyBendAnchor(m);
    return m;
  }, [isToy, cinematic]);
  const haloMaterial = useMemo(() => {
    const m = new MeshBasicMaterial({
      // Round 13 (P4): satellite gets a warm daylight rim-glow (soft white/gold)
      // instead of the toy's blue monumentHalo — reads as sunlit presence, not
      // neon. isToy is stable per-mount (the component is keyed by mapStyle).
      color: isToy ? PALETTE.monumentHalo : LANDMARKS_3D.satStyle.haloColor,
      transparent: true,
      // Round 13 P5: toy disc uses its own opacity + a soft radial alpha pool.
      opacity: isToy ? LANDMARKS_3D.toyHalo.opacity : haloOpacity,
      alphaMap: isToy ? makeHaloTexture() : null,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    applyBendAnchor(m);
    return m;
    // haloOpacity is style-derived and the component is keyed by mapStyle —
    // this memo never sees it change mid-life.
  }, [haloOpacity, isToy]);
  useEffect(
    () => () => {
      for (const g of Object.values(geometries)) g.dispose();
      haloGeometry.dispose();
      material.userData.__ramp?.dispose();
      material.dispose();
      haloMaterial.alphaMap?.dispose();
      haloMaterial.dispose();
    },
    [geometries, haloGeometry, material, haloMaterial]
  );

  useFrame(({ clock }) => {
    if (!flight) return;
    const t = clock.elapsedTime;
    const last = lastRef.current;
    const rebased = origin.anchor.x !== last.ax || origin.anchor.z !== last.az;
    // Round 20 (C): the ONE marquee hook. A change in the suppression set is
    // treated exactly like a rebase — re-place NOW rather than at the next 2s
    // tick, so a monument whose real model just placed is never drawn twice.
    // With MONUMENT_MODELS.enabled false the epoch is frozen at 0 forever and
    // this whole path is the pre-R20 code.
    const supEpoch = monumentSuppressionEpoch();
    if (!rebased && supEpoch === last.sup && t - last.t < LANDMARKS_3D.refreshSec) return;
    const mhk = trueHorizontalK();
    // Round 21 (C, S7) — the double-draw instrument. MonumentModels stamps
    // `bumpT` with the frame clock it bumped the epoch on; this stamps the
    // frame clock it CONSUMED it on. Equal ⇒ same frame ⇒ the archetype is
    // parked in the very frame its real model appears. A positive lag is the
    // R20 behaviour: one frame of both. Dev only, and only on the rare frame
    // where the epoch actually moved.
    if (process.env.NODE_ENV !== 'production' && supEpoch !== last.sup) {
      const stats = (window.__flyStats ??= {});
      const mon = (stats.monuments ??= {});
      mon.consumeT = +t.toFixed(4);
      // Clearing suppression during a style unmount has no replacement actor.
      // Its epoch must not be timed against the previous style's old model birth.
      const replacement = mon.bumpEpoch === supEpoch;
      mon.lagSec = replacement && mon.bumpT != null ? +(t - mon.bumpT).toFixed(4) : 0;
      mon.releaseConsumes = (mon.releaseConsumes ?? 0) + (replacement ? 0 : 1);
      mon.lateConsumes = (mon.lateConsumes ?? 0) + (mon.lagSec > 1e-6 ? 1 : 0);
      mon.consumes = (mon.consumes ?? 0) + 1;
    }
    last.t = t;
    last.ax = origin.anchor.x;
    last.az = origin.anchor.z;
    last.sup = supEpoch;

    const px = flight.pos.x;
    const pz = flight.pos.z;
    const halo = haloRef.current;
    buildings.current.length = 0;
    let h = 0;
    for (const arch of LANDMARK_ARCHETYPES) {
      const mesh = meshRefs.current[arch];
      if (!mesh) continue;
      let n = 0;
      for (const poi of sites.get(arch)) {
        if (n >= LANDMARKS_3D.poolPerArchetype) break;
        const d = Math.hypot(poi.wx - px, poi.wz - pz);
        if (d > LANDMARKS_3D.maxRangeM) continue;
        if (cinematic && FINISH_CITY_ON && !STAY.has(poi.name) && !MONUMENT_MANIFEST.some((m) => m.poi === poi.name)) continue;
        // A mapped architectural footprint is a better representation than a generic
        // marker tower. Real model fallbacks keep their existing suppression contract.
        if (cinematic && ['spire','crownTower','tower'].includes(poi.lm) && !MONUMENT_MANIFEST.some(m => m.poi === poi.name)) {
          if (FINISH_CITY_ON) continue; // the town itself stands there at its true height; in the open middle of Times Square stood a dark slab
          if (runtime?.satSkyline?.hasMappedTower?.(poi,d)) continue;
          const mapped = runtime?.satBuildings?.queryColumns(poi.wx, poi.wz, 30) ?? [];
          if (mapped.some(c => Math.hypot(c.x-poi.wx,c.z-poi.wz) < Math.min(c.r,45))) continue;
        }
        const s = engine?.getGroundAt?.(poi.lon, poi.lat);
        // Toy stands on the DRAWN ground (exaggeration + lift); satellite
        // stands on raw DEM — the same isToy split CloudField uses.
        const groundY = s
          ? isToy
            ? s.elev * TOY_WORLD.terrainExaggeration + TOY_WORLD.groundLift
            : s.elev
          : 0;
        const { sx, sy, sz, yaw } = monumentScale(poi);
        _dummy.position.set(poi.wx - origin.anchor.x, groundY, poi.wz - origin.anchor.z);
        // Round 20 (C): THE marquee hook, and the whole of it in this file. A
        // POI whose REAL model is currently placed skips its ARCHETYPE instance
        // — the tail loop below then parks that slot at scale 0. The cinematic
        // model owns its lighting; other styles retain their ground halo below.
        // With MONUMENT_MODELS.enabled false nothing is ever suppressed,
        // so this branch is the pre-R20 code path unconditionally.
        const modelPlaced = isMonumentSuppressed(poi.name);
        if (!modelPlaced) {
          // TRUE_SCALE: metre-authored archetypes widen by k under S (exactly
          // 1 at k0 = 1); a uniform horizontal factor commutes with the yaw.
          _dummy.scale.set(sx * mhk, sy, sz * mhk);
          _dummy.rotation.set(0, yaw, 0);
          _dummy.updateMatrix();
          mesh.setMatrixAt(n, _dummy.matrix);
          buildings.current.push(placedBuilding(mesh.geometry, _dummy.matrix, origin.anchor.x, origin.anchor.z));
          n += 1;
        }
        // hero halo under the monument (shared pool, medium/high only)
        // Cinematic models already carry architectural illumination. Their old
        // additive hemisphere covered whole plazas with a hard pale night patch.
        // Keep it for procedural fallbacks, Neon, and the review baseline only.
        const baseline = process.env.NODE_ENV !== 'production' && window.__flyLandmarkBaseline;
        if (halo && halosOn && h < HALO_POOL && (!cinematic || !modelPlaced || baseline)) {
          const r = sy * 0.55;
          if (isToy) {
            // Round 13 P5: flat radial ground pool (lifted a hair off the plane
            // so the additive disc doesn't z-fight the terrain — depthWrite off).
            const R = r * LANDMARKS_3D.toyHalo.radiusFrac;
            _dummy.position.y = groundY + 3;
            _dummy.scale.set(R, 1, R);
          } else {
            _dummy.scale.set(r * mhk, r * 0.22, r * mhk);
          }
          _dummy.rotation.set(0, 0, 0);
          _dummy.updateMatrix();
          halo.setMatrixAt(h, _dummy.matrix);
          h += 1;
        }
      }
      // park the unused pool at zero scale
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      for (let i = n; i < LANDMARKS_3D.poolPerArchetype; i++) mesh.setMatrixAt(i, _dummy.matrix);
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (halo) {
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      for (let i = h; i < HALO_POOL; i++) halo.setMatrixAt(i, _dummy.matrix);
      halo.instanceMatrix.needsUpdate = true;
    }
  });

  const arm = (m) => {
    if (m) {
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.frustumCulled = false;
      // a freshly (re)mounted mesh holds identity matrices — force the next
      // frame's placement pass instead of waiting out the 2s cadence
      lastRef.current.t = -Infinity;
    }
  };

  return (
    <>
      {LANDMARK_ARCHETYPES.map((arch) => (
        <instancedMesh
          key={arch}
          name={`landmark-${arch}`}
          ref={(m) => {
            meshRefs.current[arch] = m;
            arm(m);
          }}
          args={[geometries[arch], material, LANDMARKS_3D.poolPerArchetype]}
        />
      ))}
      {halosOn && (
        <instancedMesh
          name="landmark-halo"
          ref={(m) => {
            haloRef.current = m;
            arm(m);
          }}
          args={[haloGeometry, haloMaterial, HALO_POOL]}
        />
      )}
    </>
  );
}
