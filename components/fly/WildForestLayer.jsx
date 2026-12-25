'use client';
/* eslint-disable react-hooks/immutability -- runtime and the shared uniforms are the scene's imperative bus. */
/**
 * WILD EARTH B (FOREST): the forest, mounted by SatVegLayer in place of
 * WpCanopyLayer while WILD_FOREST is on (FLY_WILD_EARTH.md).
 *
 *   forest-engine.js   which tiles are resident; rows and photo colours, uploaded once
 *   forest-ground.js   height maps of the drawn terrain
 *   forest-bake.js     impostors baked from forest-models.js
 *   forest-material.js the shaders: ground, thinning, form and colour, per tree
 *   forest-draw.js     per block: culling, prefix lengths, draw lists
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { wrap } from 'comlink';
import { DataTexture, MathUtils, NearestFilter, NoColorSpace, RedFormat, SRGBColorSpace, TextureLoader, UnsignedByteType, Vector3 } from 'three';
import { useFlyStore } from '@/stores/fly-store';
import { cinemaProfile } from '@/lib/fly/cinema-policy';
import { mercatorScale } from '@/lib/fly/coords';
import { groundArrivalHeld } from '@/lib/fly/ground-arrival';
import { SAT_SHADOWS } from '@/lib/fly/fly-constants';
import { canopyColorReference } from '@/lib/fly/r25-ground';
import { withRunwayGeometry } from '@/lib/fly/runway-worker';
import { getBend } from '@/lib/fly/toy-world/world-bend';
import { WILD_UNIFORMS, wildWeight } from '@/lib/fly/wild-earth';
import { ForestBake } from '@/lib/fly/wild/forest-bake';
import { FOREST, forestTier } from '@/lib/fly/wild/forest-config';
import { ForestDraw } from '@/lib/fly/wild/forest-draw';
import { ForestEngine, ringZoom } from '@/lib/fly/wild/forest-engine';
import { ForestGround } from '@/lib/fly/wild/forest-ground';
import { createForestUniforms } from '@/lib/fly/wild/forest-material';
import { FOLIAGE } from '@/lib/fly/wild/forest-scrub';

const { smoothstep } = MathUtils;
const WORLD = 2 * Math.PI * 6378137, COVER = 32, TABLE = 64; // the table: rows 0..31 which z14 tiles have their own trees, from texel 2048 on the tile slot of each texture line

function createForest(runtime) {
  const tier = forestTier(useFlyStore.getState().qualityPreset), uniforms = Object.assign(createForestUniforms(), FOLIAGE);
  const ground = new ForestGround(tier.ground, tier.groundSize, FOREST.groundEaseSec), engine = new ForestEngine({
    cfg: FOREST, tier, lines: tier.lines, ground,
    photoSource: () => runtime.engine?.imagerySource, reference: canopyColorReference,
  });
  Object.assign(uniforms, ground.uniforms);
  const cover = new DataTexture(new Uint8Array(TABLE * TABLE), TABLE, TABLE, RedFormat, UnsignedByteType); cover.minFilter = cover.magFilter = NearestFilter; cover.unpackAlignment = 1; cover.needsUpdate = true;
  uniforms.uWfRows.value = engine.rows; uniforms.uWfPhoto.value = engine.photo; uniforms.uWfCover.value = cover;
  uniforms.uWfModel.value.set(...tier.model, ...tier.modelNear); uniforms.uWfThin.value.set(tier.dense, tier.thin, tier.standDense, tier.standThin); uniforms.uWfHand.value.set(...tier.hand, ...tier.edge);
  uniforms.uWfSlope.value.set(...FOREST.slope); uniforms.uWfCast.value.set(...tier.cast); uniforms.uWfTone.value.set(...FOREST.tone);
  const shadows = SAT_SHADOWS.enabled && globalThis.window?.__flySatShadowOverride !== 0;
  const draw = new ForestDraw(uniforms, shadows);
  return { tier, uniforms, engine, ground, cover, draw, bake: null, textures: null, weight: 0, there: 0, x0: 0, z0: 0, coverSig: null, vel: new Vector3(), last: null };
}

export function WildForestLayer({ runtime, flight }) {
  const gl = useThree((s) => s.gl), forest = useMemo(() => createForest(runtime), [runtime]), statAt = useRef(0);

  useEffect(() => {
    const make = () => new Worker(new URL('../../lib/fly/toy-world/vector-tile.worker.js', import.meta.url), { type: 'module' });
    const workers = [make(), make()], api = workers.map((w) => withRunwayGeometry(wrap(w))); for (const a of api) a.init().catch(() => {});
    forest.engine.setWorkers(api[0], api[1]);
    let live = true; const loader = new TextureLoader();
    let retry = null; const load = (name, space) => loader.loadAsync(`/materials/wild-forest-v1/${name}.webp`).then((t) => { t.colorSpace = space; t.anisotropy = 4; return t; });
    const foliage = (tries = 0) => Promise.all([load('leaves-color', SRGBColorSpace), load('leaves-mask', NoColorSpace)]).then(([color, mask]) => {
      if (!live) { color.dispose(); mask.dispose(); return; }
      forest.error = null;
      forest.textures = { color, mask }; FOLIAGE.uWfColor.value = color; FOLIAGE.uWfMask.value = mask;
      forest.bake = new ForestBake(forest.textures); forest.uniforms.uWfAtlas.value = forest.bake.target.texture;
    }).catch((error) => { forest.error = String(error?.message ?? error); if (live) retry = setTimeout(foliage, tries ? 15000 : 5000, tries + 1); });
    foliage();
    const restored = () => { forest.engine.reset(); forest.ground.reset(); forest.bake?.dispose(); if (forest.textures) { forest.bake = new ForestBake(forest.textures); forest.uniforms.uWfAtlas.value = forest.bake.target.texture; } };
    gl.domElement.addEventListener('webglcontextrestored', restored);
    if (globalThis.window) window.__wildForest = forest;
    return () => {
      live = false; clearTimeout(retry); FOLIAGE.uWfColor.value = FOLIAGE.uWfMask.value = null; gl.domElement.removeEventListener('webglcontextrestored', restored); for (const w of workers) w.terminate();
      forest.engine.dispose(); forest.ground.dispose(); forest.bake?.dispose(); forest.textures?.color.dispose(); forest.textures?.mask.dispose(); forest.cover.dispose(); forest.draw.dispose();
      WILD_UNIFORMS.uWildCanopy.value.set(0, 1, 0, 0); if (window.__wildForest === forest) delete window.__wildForest;
    };
  }, [forest, gl]);

  // Streaming, with the other ground layers.
  useFrame(({ clock }, dt) => {
    const f = forest, k = mercatorScale(flight.latDeg ?? 0), p = flight.pos, last = f.last;
    if (last && dt > 1e-4) { const dx = (p.x - last.x) / dt, dz = (p.z - last.z) / dt, jump = Math.hypot(dx, dz) > 4000 * k, a = Math.min(1, dt / .4); if (jump) f.vel.set(0, 0, 0); else { f.vel.x += (dx - f.vel.x) * a; f.vel.z += (dz - f.vel.z) * a; } }
    f.last = { x: p.x, z: p.z };
    const agl = p.y - (flight.groundElev ?? 0);
    f.engine.update(clock.elapsedTime, p.x, p.z, f.vel.x, f.vel.z, k, { held: groundArrivalHeld(runtime, clock.elapsedTime), off: agl > f.tier.edge[1] * 1.05 });
  }, -45);

  // Everything the eye decides, after every camera rig and before the shadow maps.
  useFrame(({ clock, camera }, dt) => {
    const f = forest, terrain = runtime.engine, root = terrain?.object?.parent, anchor = runtime.origin?.anchor; if (!root || !anchor || !terrain.map) return;
    const t = clock.elapsedTime, k = mercatorScale(flight.latDeg ?? 0), U = f.uniforms, store = useFlyStore.getState();
    // One heavy thing a frame: a slice of the impostor bake, or a model, or an upload.
    if (f.bake && !f.bake.done) f.bake.step(gl, runtime.worldLoading ? 6 : 2);
    else if (f.bake && !f.warm) f.warm = f.draw.warm();
    f.engine.upload(gl, runtime.worldLoading);
    camera.updateMatrixWorld();
    f.ground.update({ renderer: gl, map: terrain.map, root, eye: camera.position, vel: f.vel, k, now: t, dt: Math.min(.1, dt), epoch: store.warpEpoch });
    runtime.groundMaps = f.ground; // heights of the drawn ground, for whoever stands on it (finish/land)
    // A governor step below High thins the forest; it never clears it.
    const want = f.bake?.done && f.ground.ready ? .4 + .6 * wildWeight(cinemaProfile()) : 0; f.weight += Math.sign(want - f.weight) * Math.min(Math.abs(want - f.weight), dt / .6);
    U.uWfEye.value.copy(camera.position); U.uWfTime.value = t % 3600; U.uWfWeight.value = f.weight;
    const span = WORLD / 2 ** ringZoom.near, tx = Math.floor((camera.position.x + anchor.x) / span + 2 ** 13) - COVER / 2, tz = Math.floor((camera.position.z + anchor.z) / span + 2 ** 13) - COVER / 2;
    f.x0 = tx; f.z0 = tz; U.uWfCoverAt.value.set((tx - 2 ** 13) * span - anchor.x, (tz - 2 ** 13) * span - anchor.z, 1 / span, 0);
    const data = f.cover.image.data; let sig = tx * 73 + tz * 7919 + f.engine.linesVersion * 65537; data.fill(0, 0, 2048); data.set(f.engine.lineSlot, 2048);
    for (const s of U.uWfTile.value) s.w = 0;
    for (const q of f.engine.tiles.values()) {
      const share = q.state === 'empty' && q.known ? 1 : q.slot >= 0 && q.state === 'live' ? q.birth : 0;
      if (q.ring === 'near' && share > 0) { const x = q.x - tx, y = q.y - tz; if (x >= 0 && y >= 0 && x < COVER && y < COVER) { const at = y * TABLE + x; data[at] = Math.max(data[at], Math.round(share * 255)); sig = (Math.imul(sig, 31) + at * 256 + data[at]) | 0; } }
      if (q.slot >= 0 && q.state === 'live') { U.uWfTile.value[q.slot].set(q.cx - q.span / 2 - anchor.x, q.cz - q.span / 2 - anchor.z, q.span, q.birth); U.uWfTileB.value[q.slot].set(q.leaf ?? 1, 0, q.k, 0); }
    }
    if (sig !== f.coverSig) { f.coverSig = sig; f.cover.needsUpdate = true; }
    // The rows are relative to the floating origin, so the group cancels its parent's shift.
    f.draw.group.position.set(anchor.x, 0, anchor.z);
    f.draw.update(f.engine, {
      camera, ax: anchor.x, az: anchor.z, eye: camera.position, k, bend: getBend(), tier: f.tier, weight: f.weight,
      covered: (q, b) => { const B = q.B, per = 4 / B, x = q.x * 4 - tx + Math.floor((b % B) * per), y = q.y * 4 - tz + Math.floor(Math.floor(b / B) * per); return x >= 0 && y >= 0 && x < COVER && y < COVER && data[y * TABLE + x] === 255; },
      nearCell: (q, cell) => f.engine.nearCell(q, cell),
    });
    // The painted canopy gives way as the ring grows in; an edge tile still loading does not bring it back.
    f.there += (smoothstep(f.engine.stood(), .2, .85) - f.there) * (1 - Math.exp(-dt));
    WILD_UNIFORMS.uWildCanopy.value.set(f.tier.edge[0], f.tier.edge[1], f.weight * f.there, 0);
    if (t - statAt.current > .5 && window.__flyStats) { statAt.current = t; (window.__flyStats.wild ??= {}).forest = { ...f.engine.stats(), ...f.draw.stats, weight: +f.weight.toFixed(2), bakeMs: Math.round(f.bake?.ms ?? -1), ground: { ...f.ground.stats }, ...(f.error ? { error: f.error } : null) }; }
  }, -.85);

  return <primitive object={forest.draw.group} />;
}
