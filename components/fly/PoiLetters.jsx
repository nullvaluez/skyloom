'use client';
import { satelliteVisualsOn } from '@/lib/fly/satellite-visuals';
import { loungeGalleryOn } from '@/lib/fly/lounge-fidelity';


import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import { buildPoiList } from '@/lib/fly/poi-data';
import { LABEL_DECLUTTER, LETTERS, SKY, TOY_WORLD } from '@/lib/fly/fly-constants';
import { letterLiftM } from '@/lib/fly/landmarks-3d';
import { bendDrop, getBend } from '@/lib/fly/toy-world/world-bend';
import { useFlyStore } from '@/stores/fly-store';
// R24 B (GROUND_VIS, recon A6/T8) — AGL fade bands read the DAMPED ground.
import { eyeAglVis } from '@/lib/fly/ground-vis';
import { getTrueScaleK } from '@/lib/fly/true-scale';
// SHIP PASS RL-9: POI heights through the bucketed ground query (no three-tile assert flood).
import { refreshPoiElevation } from '@/lib/fly/poi-ground';
import { FINISH_NATURE_ON } from '@/lib/fly/finish-line';

const FONT = '/fonts/ArchivoBlack-Regular.ttf'; // OFL, self-hosted

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
// Round 10 "area feel": the per-kind quotas grew (city 6, airport 4, military 3,
// landmark/hotspot 2 = 17), so a metro can populate around you. Slots are the
// capacity ceiling; the separation declutter + horizon cull keep the skyline
// from actually filling all of them at once.
const SLOTS = 20;

const TREETOP_M = 24;

// smoothstep(a,b,x) → 0..1 with eased ends (distance-scale ramp).
function smoothstep(a, b, x) {
  if (b <= a) return x >= b ? 1 : 0;
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Per-kind declutter radius (LETTERS.separationM may be a number or a per-kind
// map — tolerate both so a future single-value tune still works).
function sepFor(kind) {
  const s = LETTERS.separationM;
  return typeof s === 'number' ? s : (s[kind] ?? 4000);
}
// Bigger kinds pick first; a smaller name that would stand inside a bigger
// one's footprint is dropped (MANHATTAN over TIMES SQUARE).
const KIND_ORDER = ['city', 'airport', 'military', 'landmark', 'hotspot'];

// easeOutBack — the letter pop-in spring (slight overshoot, settles at 1)
function popScale(u) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const t = u - 1;
  return 1 + c3 * t * t * t + c1 * t * t;
}

/**
 * Clean airloom-style POI names (FLY_GLOBE_REWORK §1.3): big white bold
 * letters standing ON the terrain — no outline, no pegs, no sparkles. Every
 * map style gets them (the DOM waypoint chips are gone). Y-billboards toward
 * the camera; follows the mini-planet bend CPU-side via the live uniform
 * (troika text can't ride the vertex patch). Selection re-sorts at 0.5Hz
 * (React state, discrete); positioning is per-frame via refs. Also publishes
 * runtime.nearestPoi for the HUD "where am I" line.
 */
export function PoiLetters({ runtime, flight, origin }) {
  const pois = useMemo(() => buildPoiList(), []);
  const mapStyle = useFlyStore((s) => s.mapStyle);
  const [picked, setPicked] = useState([]);
  const groupRefs = useRef([]);
  const pickedRef = useRef([]);
  const styleRef = useRef(mapStyle);
  // SHIP PASS RL-9: mirror state into the refs after commit (no ref writes
  // during render — the two react-hooks errors), before the next rAF reads
  // them (layout effects run before the browser's next frame).
  useLayoutEffect(() => {
    pickedRef.current = picked;
  }, [picked]);
  useLayoutEffect(() => {
    styleRef.current = mapStyle;
  }, [mapStyle]);

  // 0.5Hz selection: nearest per kind, in range. Round 6 stability pass
  // (user: "POI letters are very intermittent — they should always be
  // visible"): three flicker sources fixed —
  //   1. slots are STABLE: a poi keeps its slot index while selected, so a
  //      membership change no longer shifts every later name to a new slot
  //      (which restarted their pop-in at scale 0 and re-shaped the troika
  //      text — the visible blink);
  //   2. hysteresis: a shown poi keeps its letter to rangeM×1.25 (entry at
  //      rangeM) and down to minDistM×0.55 (entry at minDistM), so the 2s
  //      tick can't flip a boundary poi in and out;
  //   3. sticky sort: shown pois compete with a 0.8× effective distance, so
  //      two near-equal candidates stop alternating for the last quota slot.
  useEffect(() => {
    const id = setInterval(() => {
      if (!flight) return;
      const px = flight.pos.x;
      const pz = flight.pos.z;
      const current = pickedRef.current; // slot-indexed, may hold nulls
      const shown = new Set();
      for (const p of current) if (p) shown.add(p.name);
      const byKind = { airport: [], city: [], landmark: [], military: [], hotspot: [] };
      let nearest = null;
      // Round 10: the same visible-rim distance the render loop culls at. A
      // letter that has sunk past it is HIDDEN, so its slot-holding bonuses
      // (sticky sort + 20s minimum hold) must NOT apply — otherwise a big
      // Atlas warp leaves the previous area's now-off-screen names squatting
      // the quota for 20s while the new area's towns wait, unseen. Held
      // in-view letters behave exactly as before (stability preserved).
      const { k } = getBend();
      const altM = Math.max(0, flight.pos.y);
      const horizonD = k > 1e-9 ? Math.sqrt(altM / k) : Infinity;
      const cullD = Math.max(LETTERS.minVisM, horizonD * LETTERS.horizonFrac);
      for (const poi of pois) {
        const style = LETTERS[poi.kind];
        if (!style) continue;
        const d = Math.hypot(poi.wx - px, poi.wz - pz);
        const isShown = shown.has(poi.name);
        const heldVisible = isShown && d <= cullD; // shown AND still on-screen
        const maxD = isShown ? style.rangeM * 1.25 : style.rangeM;
        // Round 8 fix round: a monument-bearing landmark's letter rides high
        // above its monument — let it survive a much closer approach (the
        // flat floor suppressed STATUE OF LIBERTY at the 1.7km framing).
        // Round 11: monuments mount in BOTH styles now, so the gate is
        // simply "has a monument", no style check.
        const nearK =
          poi.kind === 'landmark' && poi.lm ? LETTERS.monumentMinDistK : 1;
        const minD = (isShown ? LETTERS.minDistM * 0.55 : LETTERS.minDistM) * nearK;
        if (d > maxD || d < minD) continue;
        poi._dist = d;
        // Sticky sort: a shown letter competes at a fraction of its true
        // distance so it keeps its slot against a marginally-nearer challenger.
        // Round 10 strengthened 0.8→stickyK: the denser letter field crosses
        // 3-way distance boundaries (e.g. the STATUE/VERRAZZANO/CONEY reshuffle
        // south of Manhattan) that a 0.8 damp let jitter into a gone-and-back.
        poi._sortD = heldVisible ? d * LETTERS.stickyK : d;
        // Minimum hold: a letter shown < 20s ago outranks any newcomer for
        // its kind's quota — a name must never pop in and vanish seconds
        // later just because a slightly closer candidate crossed the ring.
        // Only while it is actually on-screen (heldVisible), else it releases
        // its slot to a nearer, visible town.
        poi._prio = heldVisible && Date.now() - (poi._shownAt ?? 0) < 20000 ? 0 : 1;
        byKind[poi.kind].push(poi);
        if (poi.kind !== 'landmark' && (!nearest || d < nearest._dist)) nearest = poi;
      }
      const ideal = [];
      for (const kind of KIND_ORDER) {
        byKind[kind].sort((a, b) => a._prio - b._prio || a._sortD - b._sortD);
        let taken = 0;
        for (const poi of byKind[kind]) {
          if (taken >= LETTERS[kind].max) break;
          // Round 8 fix round: in toy, a monument-bearing landmark's letter
          // floats ABOVE its monument (letterLiftM), so a city/airport name
          // standing on the ground can't visually collide with it — yet the
          // flat separation check let JERSEY CITY (3.2km away) suppress the
          // STATUE OF LIBERTY letter forever (verify-monuments). Such
          // landmarks now only declutter against OTHER landmarks; every
          // grounded letter keeps the round-6 rule (and slot stability /
          // hysteresis are untouched — this only widens candidacy).
          // (round 11: monuments exist in both styles — no style check)
          const sepExempt = poi.kind === 'landmark' && !!poi.lm;
          if (
            ideal.some(
              (p) =>
                (!sepExempt || p.kind === 'landmark') &&
                Math.hypot(p.wx - poi.wx, p.wz - poi.wz) <
                  Math.max(sepFor(poi.kind), sepFor(p.kind))
            )
          )
            continue;
          // Round 11: re-sample on EVERY selection tick (≤ ~17 lookups / 2s
          // — trivial), keeping the last known value on a null. The old
          // resolve-once cache froze whatever the DEM answered first: a
          // mountain letter selected before its DEM streamed in stood at
          // ~0m forever while its monument (which re-samples, same cadence)
          // healed to the summit — caught by verify-monuments-sat at
          // Corcovado (letter 64m vs monument top 741m).
          // SHIP PASS RL-9: the bucketed ground query with its coverage
          // check (lib/fly/poi-ground.js) — no raycast, so no three-tile
          // assert — keeping the finest tile's answer per POI.
          if (runtime.engine) refreshPoiElevation(runtime.engine, poi);
          ideal.push(poi);
          taken += 1;
        }
      }
      // --- Round 19 (E SLIPSTREAM, P11): altitude-keyed label budget --------
      // The quotas (city 6 / airport 4 / military 3 / landmark 2 / hotspot 2 =
      // 17) were tuned for a low pass over a metro, where the horizon cull and
      // the separation radii thin them out for free. At altitude neither does:
      // GLOBE.altFlatten widens the visible rim faster than the separation
      // radii grow on screen, so the whole 17 land at once and cruise reads as
      // a wall of names. Above aglOnM the field is trimmed to topN.
      //
      // Trimmed AFTER selection, deliberately: the per-kind quota, the
      // separation declutter, the sticky sort and the 20 s minimum hold all
      // still run exactly as before and pick the same `ideal` list — this only
      // takes its head. So a kept letter is a letter that was already stable,
      // and the ORDER is the existing KIND_ORDER precedence (cities first,
      // hotspots last) with distance breaking ties inside a kind, which is the
      // same priority the quotas encode. Below aglOnM the branch never runs
      // and behaviour is byte-identical (verify-poi's continuity contract).
      let selected = ideal;
      if (LABEL_DECLUTTER.enabled && ideal.length > LABEL_DECLUTTER.topN) {
        const eyeAgl = eyeAglVis(runtime, flight); // R24 B (GROUND_VIS)
        if (eyeAgl >= LABEL_DECLUTTER.aglOnM) {
          // ROUND-ROBIN across kinds, not a straight rank sort: cities alone
          // can fill the whole budget (quota 6 = topN 6), and an altitude pass
          // that shows six town names and no JFK, no Statue of Liberty, is a
          // worse map than the clutter it replaced. One of each kind first, in
          // KIND_ORDER precedence, then seconds.
          // Inside a kind, letters the render loop can actually DRAW sort
          // first — `cullD` is that loop's own horizon rim, and spending a
          // scarce slot on a name that is about to be hidden past it is how a
          // budget turns into blank sky.
          const bySel = KIND_ORDER.map((kind) =>
            ideal
              .filter((p) => p.kind === kind)
              .sort(
                (a, b) =>
                  (a._dist <= cullD ? 0 : 1) - (b._dist <= cullD ? 0 : 1) ||
                  a._dist - b._dist
              )
          );
          const out = [];
          for (let pass = 0; out.length < LABEL_DECLUTTER.topN; pass++) {
            let added = 0;
            for (const bucket of bySel) {
              if (bucket.length <= pass) continue;
              out.push(bucket[pass]);
              added += 1;
              if (out.length >= LABEL_DECLUTTER.topN) break;
            }
            if (added === 0) break;
          }
          selected = out;
        }
      }
      if (nearest) {
        const brg = Math.atan2(nearest.wx - px, -(nearest.wz - pz));
        const dir = COMPASS[Math.round((((brg * 180) / Math.PI + 360) % 360) / 45) % 8];
        const nm = nearest._dist / 1852;
        runtime.nearestPoi = `${nearest.name.toUpperCase()} · ${
          nm < 10 ? nm.toFixed(1) : Math.round(nm)
        }nm ${dir}`;
      }
      // Reconcile into stable slots: keep survivors where they are, then
      // fill empty slots with the newcomers in selection order.
      const nextSlots = new Array(SLOTS).fill(null);
      const pending = [...selected];
      for (let i = 0; i < SLOTS; i++) {
        const p = current[i];
        if (!p) continue;
        const j = pending.findIndex((q) => q.name === p.name);
        if (j >= 0) {
          nextSlots[i] = pending[j];
          pending.splice(j, 1);
        }
      }
      for (const q of pending) {
        const i = nextSlots.indexOf(null);
        if (i < 0) break;
        nextSlots[i] = q;
        if (!shown.has(q.name)) q._shownAt = Date.now();
      }
      // Snapshot for the DOM hover tooltip (LabelCanvas hit-tests these on
      // its existing rAF; positions re-project there with the live bend)
      runtime.poiSlots = nextSlots
        .filter(Boolean)
        .map((p) => ({
          name: p.name,
          kind: p.kind,
          wx: p.wx,
          wz: p.wz,
          elev: p.elev ?? 0,
          blurb: p.blurb ?? null,
        }));
      setPicked((prev) => {
        const same =
          prev.length === nextSlots.length &&
          prev.every((p, i) => (p?.name ?? null) === (nextSlots[i]?.name ?? null));
        return same ? prev : nextSlots;
      });
    }, 2000);
    return () => clearInterval(id);
  }, [pois, flight, runtime]);

  // Per-frame: rebased position, Y-billboard, mini-planet drop, pop-in
  useFrame(({ camera }) => {
    const { k } = getBend(); // the live uniform FlyScene writes at -50
    const toy = styleRef.current === 'toy';
    const now = performance.now() / 1000;
    const list = pickedRef.current;
    // Round 10 horizon cull: only draw letters out to the visible rim. horizonD
    // = sqrt(altM / k) is where the (altitude-flattened) bent ground drops to
    // eye level; past it a grounded letter floats in the void. The world
    // flattens as you climb, so this distance GROWS with altitude — the area's
    // town set widens the higher you fly, with no per-altitude tuning.
    const altM = Math.max(0, flight.pos.y);
    const horizonD = k > 1e-9 ? Math.sqrt(altM / k) : Infinity;
    const cullD = Math.max(LETTERS.minVisM, horizonD * LETTERS.horizonFrac);
    // Keep town names off the physical skyline and out of photographs.
    // The slots stay warm for the flight the player returns to.
    const inGallery = runtime.finishFlight?.film.clean || runtime.run?.state === 'finished' || (runtime.airportWatch?.active && loungeGalleryOn()) || (runtime.operations?.runway && runtime.operations?.lowSpeed);
    // The title and the hall say the name themselves; the letters spring up when the flight begins.
    const onStage = runtime.stage?.mode === 'title' || runtime.stage?.mode === 'hall';
    const FSc = LETTERS.farScale;
    for (let i = 0; i < SLOTS; i++) {
      const g = groupRefs.current[i];
      if (!g) continue;
      const poi = list[i];
      if (!poi || onStage) {
        g.visible = false;
        g.userData.name = null;
        continue;
      }
      const rx = poi.wx - origin.anchor.x;
      const rz = poi.wz - origin.anchor.z;
      const d = Math.hypot(poi.wx - flight.pos.x, poi.wz - flight.pos.z);
      // Sunk past the rim → hide (keep the name so re-showing doesn't re-pop).
      // Selection / runtime.poiSlots are untouched: this is purely visual, so
      // letter stability (verify-poi) is preserved.
      if (inGallery || d > cullD) {
        g.visible = false;
        g.userData.name = poi.name;
        continue;
      }
      g.visible = true;
      // Pop-in spring whenever the slot's name changes
      if (g.userData.name !== poi.name) {
        g.userData.name = poi.name;
        g.userData.popT = now;
      }
      const u = Math.min(1, (now - (g.userData.popT ?? 0)) / LETTERS.popInSec);
      // Distance up-scale keeps far letters legible (near-constant screen size)
      const fm = FSc ? 1 + (FSc.mul - 1) * smoothstep(FSc.startM, FSc.endM, d) : 1;
      const s = popScale(u) * fm;
      const labelScale = useFlyStore.getState().mapStyle === 'satellite' && satelliteVisualsOn('presentation') ? 0.16 : 1;
      // TRUE_SCALE: a yaw-only billboard renders k0× taller under S; the
      // vertical scale gives it back (exactly 1 at k0 = 1).
      g.scale.set(s * labelScale, (s * labelScale) / getTrueScaleK(), s * labelScale);

      // Round 13 (P4): satellite atmosphere fade — recede far letters into the
      // aerial haze (SKY.haze veil) and dissolve them softly toward the horizon
      // cull, so they stop punching through the atmosphere like UI stickers.
      // Toy keeps op = 1 (certified full-contrast letters; verify-poi untouched).
      let op = 1;
      if (!toy) {
        const hz = SKY.haze;
        const hazeCover = hz.max * smoothstep(hz.startM, hz.endM, d);
        const horizonRamp =
          1 - smoothstep(cullD * LETTERS.satAtmoFade.horizonFadeFrac, cullD, d);
        op = Math.max(0, (1 - hazeCover) * horizonRamp);
      }
      const tm = g.children[0];
      if (tm) tm.fillOpacity = op; // troika syncs fillOpacity → uniform on render

      // Toy terrain is exaggerated + lifted; satellite/night stand on true DEM
      const groundY = toy
        ? (poi.elev ?? 0) * TOY_WORLD.terrainExaggeration + TOY_WORLD.groundLift
        : (poi.elev ?? 0);
      // Round 8 (P5): landmark letters float ABOVE their monument; naturals
      // return 0 and stay grounded. Round 11: monuments mount in satellite
      // too (standing on raw DEM), so the lift applies in every style.
      // FINISH_NATURE: the woods stand as high as the letters; a name rests on the crowns.
      const lift = letterLiftM(poi) || (FINISH_NATURE_ON && !toy ? TREETOP_M : 0);
      g.position.set(rx, groundY + lift - bendDrop(d, k), rz);
      g.rotation.y = Math.atan2(camera.position.x - rx, camera.position.z - rz);
    }
  });

  return (
    <>
      {Array.from({ length: SLOTS }, (_, i) => {
        const poi = picked[i];
        const kind = LETTERS[poi?.kind] ?? LETTERS.city;
        return (
          <group
            key={i}
            ref={(el) => {
              groupRefs.current[i] = el;
            }}
            visible={false}
          >
            {poi && (
              <Text
                font={FONT}
                fontSize={kind.sizeM}
                anchorX="center"
                anchorY="bottom"
                color="#ffffff"
                letterSpacing={0.02}
              >
                {poi.name.toUpperCase()}
              </Text>
            )}
          </group>
        );
      })}
    </>
  );
}
