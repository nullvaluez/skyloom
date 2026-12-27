'use client';
/**
 * WORLD PASS E (GROUND), M2 `ground.bridges`: a real deck for every mapped
 * bridge that is not one of the six landmark models (desktop High and Ultra,
 * latched; FLY_WORLD_PASS.md). Mounted by SatRoadLayer while WORLD_GROUND is
 * on; the chains come from the road engine's 'sat-roads' chunks
 * (worker/ground-bridges.js decides width, clearance target and landings).
 *
 * The deck, per chain, on the main thread because only here is the DRAWN
 * terrain mesh (rule 4, runtime.engine.getGroundAt):
 *   - every station (<= 20 m apart) samples the drawn ground;
 *   - the deck runs on the straight line between its two landing grounds plus
 *     the clearance target, eased in over a ramp of clearance / 6 % at each
 *     LANDING end (an open end, cut at the tile edge, stays at clearance), and
 *     never closer than 0.15 m above the ground under it;
 *   - geometry: deck top (asphalt or ballast, centre dashes and edge lines),
 *     two sides carried 1 m up as parapets, a soffit, and a pier every 50 m
 *     (90 m on high decks) where the deck stands more than 4 m above the
 *     ground.
 * Landing heights along the deck, clearance and piers at a fixed spacing
 * after FableFlight src/roads.rs lines 580 to 640 (MIT); which ends are
 * landings is decided in the worker (worker/ground-bridges.js).
 *
 * NIGHT (round 2). The deck carries the flat road's own night ribbon: the same
 * road material (SatRoadEngine.material, the same program and uniforms, so
 * the same glow, lamp dots and traffic as the road it continues), one ribbon
 * per deck that has one on the ground, 0.3 m above the deck top. The flat
 * ribbon of a bridge way stays on the ground unless a drawn deck carries it:
 * the worker records each bridge way's index range in the road chunk
 * (`wpBridges.ribbon`), and after each rebuild the ranges under a drawn deck
 * are blanked in that chunk's index buffer (and restored when the deck goes).
 * A bridge beyond the deck range or over the vertex ceiling keeps its glow.
 *
 * Two merged meshes, two draws (+ the deck's shadow into cascade 0 only).
 * Rebuilt when the set of resident bridge chunks changes, and every few
 * seconds while the terrain under them is still refining. With FINISH_PACE
 * every road tile keeps its own pair instead (lib/fly/finish/pace/decks.js).
 *
 * The shape itself is made in lib/fly/bridge-decks.js.
 */
import { useEffect, useMemo, useRef } from 'react';
import { BufferGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { applyBendFade } from '@/lib/fly/toy-world/world-bend';
import { installCascadeZeroShadow } from './WpCanopyLayer';
import { groundArrivalHeld } from '@/lib/fly/ground-arrival';
import { worldPassRequest } from '@/lib/fly/world-pass';
import { BRIDGE_DRAW, applyRibbonHide, buildDecks, groundMoved, toLat, toLon } from '@/lib/fly/bridge-decks';
import { satelliteVisualsOn } from '@/lib/fly/satellite-visuals';
import { FINISH_LAND_ON, FINISH_PACE_ON } from '@/lib/fly/finish-line';
import { deckRoad } from '@/lib/fly/finish/land/deck-road';
import { DeckTiles } from '@/lib/fly/finish/pace/decks';
import { groundChanges } from '@/lib/fly/terrain-ground-query';
import { useAfterFrame } from './finish/pace/use-after';

/** The drawn ground, and how many metres of the map one metre is, at a place of the map. */
const groundOf = (runtime) => (x, z) => runtime.engine?.getGroundAt(toLon(x), toLat(z));
const kOf = (z) => 1 / Math.cos((toLat(z) * Math.PI) / 180);
const mostVerts = () => (worldPassRequest().tier === 'high' ? BRIDGE_DRAW.maxVertsHigh : BRIDGE_DRAW.maxVerts);

function createDeckMaterial() {
  const m = new MeshStandardMaterial({ roughness: 0.88, metalness: 0, envMapIntensity: 0.5 });
  applyBendFade(m);
  const uniforms = {};
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aDeck;\nvarying vec3 vDeck;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDeck = aDeck;');
    // aDeck = (u across 0..1, arc metres, surface: 0 side, 1 road top, 2 rail top, 3 soffit and piers)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDeck;')
      .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb *= vDeck.z < 0.5 ? vec3(0.42, 0.41, 0.39) : vDeck.z < 1.5 ? vec3(0.17, 0.17, 0.18) : vDeck.z < 2.5 ? vec3(0.2, 0.18, 0.16) : vec3(0.28, 0.28, 0.27);
if (vDeck.z > 0.5 && vDeck.z < 1.5) {
  float u = vDeck.x, a = vDeck.y;
  float aa = fwidth(a) + 1e-3;
  float edge = step(u, 0.035) + step(0.965, u);
  float dash = (1.0 - smoothstep(0.012, 0.012 + fwidth(u), abs(u - 0.5))) * step(fract(a / 12.0), 0.5);
  float paint = clamp(edge + dash, 0.0, 1.0) * (1.0 - smoothstep(0.5, 3.0, aa));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.61, 0.57), paint * 0.75);
}`);
  };
  m.customProgramCacheKey = () => `${key}-wp-bridge-deck-v2`;
  if (FINISH_LAND_ON) deckRoad(m);
  return { material: m, uniforms };
}

/** One frame: (once a second) a rebuild if the chunk set changed, and the flat ribbons kept in step. */
function tickBridges(t, deck, s, engine, runtime, flight) {
    if (s.job) {
      // a rebuild in progress: at most frameMs of this frame
      const j = s.job, t0 = performance.now();
      let r;
      do r = j.it.next(); while (!r.done && performance.now() - t0 < BRIDGE_DRAW.frameMs);
      j.ms += performance.now() - t0;
      j.frames++;
      if (!r.done) return;
      s.job = null;
      const v = r.value;
      const old = deck.mesh.geometry, oldGlow = deck.glow.geometry;
      deck.mesh.geometry = v.geometry ?? new BufferGeometry();
      deck.glow.geometry = v.glow ?? new BufferGeometry();
      old.dispose();
      oldGlow.dispose();
      deck.mesh.position.set(j.ox, 0, j.oz);
      deck.glow.position.set(j.ox, 0, j.oz);
      deck.mesh.visible = !!v.geometry;
      deck.glow.visible = !!v.glow;
      // the drawn stations, hashed for the flat-ribbon test
      const cell = 40 * j.k0, hash = new Map(), reach = BRIDGE_DRAW.hideNearM * j.k0;
      for (let i = 0; i < v.drawn.length; i += 3) {
        const key = Math.floor(v.drawn[i] / cell) * 73856093 + Math.floor(v.drawn[i + 1] / cell) * 19349663;
        let list = hash.get(key);
        if (!list) hash.set(key, (list = []));
        list.push(v.drawn[i], v.drawn[i + 1], v.drawn[i + 2] + reach);
      }
      s.hide = { hash: v.drawn.length ? hash : null, cell };
      const rh = applyRibbonHide(engine, s.hide.hash, cell);
      s.stats = { chains: v.built, held: v.held, piers: v.piers, chunks: j.chunks, heights: v.heights, triangles: v.geometry ? v.geometry.index.count / 3 : 0, minZ: v.minZ, maxZ: v.maxZ, buildMs: +j.ms.toFixed(1), buildFrames: j.frames, arrivalHeld: false, vertices: v.geometry ? v.geometry.attributes.position.count : 0, glowChains: v.glowChains, glowTriangles: v.glow ? v.glow.index.count / 3 : 0, glowVertices: v.glow ? v.glow.attributes.position.count : 0, ribbonsHidden: rh.hidden, ribbonsShown: rh.shown };
      return;
    }
    if (t - s.t < 1) return;
    s.t = t;
    // A road chunk rebuilt since the last rebuild carries a pristine index:
    // keep its flat ribbons in step with the decks drawn now.
    if (s.hide) for (const ch of engine.chunks.values()) if (ch.bridges?.ribbon && ch.mesh && ch._wpRibMesh !== ch.mesh) { applyRibbonHide(engine, s.hide.hash, s.hide.cell); break; }
    // The arrival hold (lib/fly/ground-arrival.js): decks wait for the buildings.
    if (groundArrivalHeld(runtime, t)) { s.stats.arrivalHeld = true; return; }
    const px = flight.pos.x, pz = flight.pos.z;
    const k0 = 1 / Math.cos(((flight.latDeg ?? 0) * Math.PI) / 180);
    const ready = [];
    for (const [key, ch] of engine.chunks) {
      if (ch.state !== 'ready' || !ch.bridges) continue;
      if (Math.hypot(ch.cx - px, ch.cz - pz) > (BRIDGE_DRAW.maxDistM + 2500) * k0) continue;
      ready.push(ch);
      void key;
    }
    const sig = ready.map((c) => `${c.cx},${c.cz}`).sort().join('|');
    // nearest chunk first, so the vertex ceiling cuts the far decks
    ready.sort((a, b) => (a.cx - px) ** 2 + (a.cz - pz) ** 2 - ((b.cx - px) ** 2 + (b.cz - pz) ** 2));
    // New tiles: build now, and again 4, 12 and 36 seconds later if finer ground has arrived under them.
    const fresh = sig !== s.sig;
    if (fresh) { s.since = t; s.again = 4; } else if (t - s.since < s.again) return; else s.again *= 3;
    if (!fresh && (s.again > 200 || !groundMoved(ready, s.epoch))) return;
    s.epoch = groundChanges.epoch();
    s.sig = sig;
    const ox = Math.round(px / 1000) * 1000, oz = Math.round(pz / 1000) * 1000;
    s.job = { it: buildDecks(ready, groundOf(runtime), ox, oz, kOf, px, pz, mostVerts(), !!engine.r23), ox, oz, k0, chunks: ready.length, ms: 0, frames: 0 };
}

/** A mesh for decks and one for their lights at night. culled: it is one road tile, and out of sight more often than not. */
function deckPair(engine, material, culled) {
  const mesh = new Mesh(new BufferGeometry(), material);
  mesh.name = 'wp-bridge-decks';
  mesh.visible = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = culled;
  installCascadeZeroShadow(mesh);
  // the deck's night ribbon: the road engine's own shared material (no new program)
  const glow = new Mesh(new BufferGeometry(), engine.material);
  glow.name = 'wp-bridge-glow';
  glow.visible = false;
  glow.frustumCulled = culled;
  glow.renderOrder = satelliteVisualsOn('lighting') ? -4 : 3;
  return { mesh, glow };
}

export function WpBridgeLayer({ engine, runtime, flight }) {
  const deck = useMemo(() => {
    const { material, uniforms } = createDeckMaterial();
    const object = new Group(), add = ({ mesh, glow }) => { object.add(mesh, glow); return [mesh, glow]; };
    if (FINISH_PACE_ON) return { object, tiles: new DeckTiles(engine, () => deckPair(engine, material, true), add), material, uniforms };
    const one = deckPair(engine, material, false); add(one);
    return { ...one, object, material, uniforms };
  }, [engine]);
  useEffect(() => () => { deck.tiles?.dispose(); deck.mesh?.geometry.dispose(); deck.glow?.geometry.dispose(); deck.material.dispose(); }, [deck]);
  const st = useRef({ t: -Infinity, sig: '', job: null, since: 0, again: 4, epoch: 0, stats: { chains: 0, held: 0, piers: 0, chunks: 0, heights: [], triangles: 0, minZ: 0, maxZ: 0 } });
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development' || typeof window === 'undefined') return undefined;
    const handle = { mesh: deck.mesh, glow: deck.glow, tiles: deck.tiles, get stats() { return { ...(deck.tiles ?? st.current).stats }; } };
    window.__wpBridges = handle;
    return () => { if (window.__wpBridges === handle) delete window.__wpBridges; };
  }, [deck]);
  useAfterFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (deck.tiles) deck.tiles.turn(t, { px: flight.pos.x, pz: flight.pos.z, maxVerts: mostVerts(), side: !!engine.r23, sample: groundOf(runtime), kOf, held: () => groundArrivalHeld(runtime, t) });
    else tickBridges(t, deck, st.current, engine, runtime, flight);
  }, -46, 'bridges');
  return <primitive object={deck.object} />;
}
