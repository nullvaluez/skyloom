'use client';
/* eslint-disable react-hooks/immutability -- runtime and the shared uniforms are the scene's imperative bus. */
/**
 * NATURE: the forest, in place of WildForestLayer while FINISH_NATURE is on.
 *
 *   wild/forest-engine.js   which tiles are resident; rows and photo colours, uploaded once
 *   wild/forest-ground.js   height maps of the drawn terrain
 *   nature/plant.js         where trees stand and which (vector worker)
 *   nature/trees.js         the models; tree-bake.js their impostors
 *   nature/tree-table.js    what each tree knows of its place; canopy-map.js what the ground knows of them
 *   nature/tree-material.js the shaders, bare-crowns.js those of winter; tree-draw.js the draw lists
 *   nature/season.js        what the calendar makes of them
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useAfterFrame } from '@/components/fly/finish/pace/use-after';
import { wrap } from 'comlink';
import { DataTexture, MathUtils, NearestFilter, RedFormat, UnsignedByteType, Vector3 } from 'three';
import { useFlyStore } from '@/stores/fly-store';
import { cinemaProfile } from '@/lib/fly/cinema-policy';
import { mercatorScale } from '@/lib/fly/coords';
import { groundArrivalHeld } from '@/lib/fly/ground-arrival';
import { SAT_SHADOWS } from '@/lib/fly/fly-constants';
import { canopyColorReference } from '@/lib/fly/r25-ground';
import { withRunwayGeometry } from '@/lib/fly/runway-worker';
import { getBend } from '@/lib/fly/toy-world/world-bend';
import { WILD_UNIFORMS, wildWeight } from '@/lib/fly/wild-earth';
import { ForestEngine, ringZoom } from '@/lib/fly/wild/forest-engine';
import { ForestGround } from '@/lib/fly/wild/forest-ground';
import { FINISH_LAND_ON } from '@/lib/fly/finish-line';
import { frameData } from '@/lib/fly/finish/image/frame-block';
import { openTexturePack } from '@/lib/fly/finish/texture-pack';
import { FOREST_CFG, forestTier } from '@/lib/fly/finish/nature/forest-config';
import { FAR_UNIFORMS } from '@/lib/fly/finish/nature/bare-crowns';
import { CanopyMap } from '@/lib/fly/finish/nature/canopy-map';
import { SUN_MAPS_ON } from '@/lib/fly/finish/light/gate';
import { TreeShade } from '@/lib/fly/finish/light/tree-shade';
import { FORM, encodeTrees } from '@/lib/fly/finish/nature/guests';
import { SEASON_UNIFORMS, leafyShare, seasonAt } from '@/lib/fly/finish/nature/season';
import { BARE_BOOK, TreeBake } from '@/lib/fly/finish/nature/tree-bake';
import { TreeDraw } from '@/lib/fly/finish/nature/tree-draw';
import { TreeTable } from '@/lib/fly/finish/nature/tree-table';
import { TURF_TOP, Turf } from '@/lib/fly/finish/nature/turf';
import { createForestUniforms } from '@/lib/fly/finish/nature/tree-material';
import { loadTrees } from '@/lib/fly/finish/nature/trees';
import { turns } from '@/lib/fly/finish/pace/turns';

const { smoothstep } = MathUtils;
const EARTH_R = 6378137, WORLD = 2 * Math.PI * EARTH_R, DEG = 180 / Math.PI, COVER = 32, TABLE = 64, PATCHES = 1024 * 384; // the table: rows 0..31 which z14 tiles have their own trees, from texel 2048 on the tile slot of each texture line

function createForest(runtime) {
  const tier = forestTier(useFlyStore.getState().qualityPreset), uniforms = createForestUniforms();
  const ground = new ForestGround(tier.ground, tier.groundSize, FOREST_CFG.groundEaseSec), engine = new ForestEngine({
    cfg: FOREST_CFG, tier, lines: tier.lines, ground,
    photoSource: () => runtime.engine?.imagerySource, reference: canopyColorReference,
  });
  Object.assign(uniforms, ground.uniforms);
  const cover = new DataTexture(new Uint8Array(TABLE * TABLE), TABLE, TABLE, RedFormat, UnsignedByteType); cover.minFilter = cover.magFilter = NearestFilter; cover.unpackAlignment = 1; cover.needsUpdate = true;
  uniforms.uWfRows.value = engine.rows; uniforms.uWfPhoto.value = engine.photo; uniforms.uWfCover.value = cover;
  uniforms.uWfThin.value.set(tier.dense, tier.thin, tier.standDense, tier.standThin); uniforms.uWfHand.value.set(...tier.hand, ...tier.edge);
  uniforms.uWfSlope.value.set(...FOREST_CFG.slope); uniforms.uWfCast.value.set(...tier.cast); tier.lod.forEach((b, i) => uniforms.uNatLod.value[i].set(...b)); uniforms.uNatCast.value.set(...tier.castLod); uniforms.uNatBare.value.set(...tier.bare);
  return { tier, uniforms, engine, ground, cover, far: FAR_UNIFORMS, table: new TreeTable(uniforms, tier.lines), canopy: new CanopyMap(uniforms), shade: SUN_MAPS_ON ? new TreeShade(uniforms) : null, epoch: null, draw: null, bake: null, trees: null, turf: null, weight: 0, there: 0, coverSig: null, vel: new Vector3(), last: null, bare: new Float32Array(2) };
}

/** The two books of pictures, drawn one after the other. */
function books(f) {
  const leafy = new TreeBake(f.trees, f.leaves), bare = new TreeBake(f.trees, f.leaves, BARE_BOOK);
  f.uniforms.uWfAtlas.value = leafy.target.texture; f.uniforms.uWfBook.value = bare.target.texture;
  f.bake = { get done() { return leafy.done && bare.done; }, get ms() { return leafy.ms + bare.ms; }, step: (gl, ms) => (leafy.done ? bare : leafy).step(gl, ms), dispose() { leafy.dispose(); bare.dispose(); } };
}

export function ForestLayer({ runtime, flight }) {
  const gl = useThree((s) => s.gl), forest = useMemo(() => createForest(runtime), [runtime]), root = useRef(null), statAt = useRef(0), choice = turns.of('trees');

  useEffect(() => {
    const make = () => new Worker(new URL('../../../../lib/fly/toy-world/vector-tile.worker.js', import.meta.url), { type: 'module' });
    const workers = [make(), make()], api = workers.map((w) => withRunwayGeometry(wrap(w))); for (const a of api) a.init().catch(() => {});
    forest.engine.setWorkers(api[0], api[1]);
    let live = true, retry = null;
    const art = (tries = 0) => Promise.all([loadTrees(), openTexturePack('/finish/nature/leaves/pack.json', gl).then((p) => p.request().then(() => p))]).then(([trees, pack]) => {
      if (!live) { trees.dispose(); return; }
      const leaves = { colour: pack.maps.colour[0], data: pack.maps.data[0] }, shadows = SAT_SHADOWS.enabled && window.__flySatShadowOverride !== 0;
      forest.error = null; forest.trees = trees; forest.uniforms.uNatLeafColour.value = leaves.colour; forest.uniforms.uNatLeafData.value = leaves.data;
      forest.leaves = leaves; books(forest);
      forest.draw = new TreeDraw(forest.uniforms, shadows, trees); root.current?.add(forest.draw.group);
      if (FINISH_LAND_ON) forest.draw.group.add((forest.turf = new Turf(forest.uniforms)).mesh);
    }).catch((error) => { forest.error = String(error?.message ?? error); if (live) retry = setTimeout(art, tries ? 15000 : 5000, tries + 1); });
    art();
    const arrived = runtime.arrivals?.expect('trees', (view) => !!forest.error || !view || !!forest.warm && forest.engine.arrived(view), { waitMs: 20000 });
    const restored = () => { forest.engine.reset(); forest.ground.reset(); if (forest.bake) { forest.bake.dispose(); books(forest); } };
    gl.domElement.addEventListener('webglcontextrestored', restored);
    window.__wildForest = forest;
    // For gardens, streets and greens: trees that somebody else places (lib/fly/finish/nature/guests.js).
    runtime.forest = { FORM, tiles: forest.engine.tiles, hand: forest.tier.hand, get weight() { return forest.draw ? forest.weight : 0; }, plant: (key, tile, list) => forest.engine.setGuest(key, tile, list.rows ? list : encodeTrees(list, FOREST_CFG.worker.blocks)), remove: (key) => forest.engine.setGuest(key) };
    runtime.groundMaps = forest.ground; // heights of the drawn terrain, for whoever stands things on it
    return () => {
      delete runtime.forest; arrived?.();
      live = false; clearTimeout(retry); gl.domElement.removeEventListener('webglcontextrestored', restored); for (const w of workers) w.terminate();
      forest.engine.dispose(); forest.ground.dispose(); forest.table.dispose(); forest.canopy.dispose(); forest.shade?.dispose(); forest.bake?.dispose(); forest.trees?.dispose(); forest.cover.dispose(); forest.draw?.dispose(); forest.turf?.dispose(); forest.draw = forest.turf = null;
      WILD_UNIFORMS.uWildCanopy.value.set(0, 1, 0, 0); if (window.__wildForest === forest) delete window.__wildForest; if (runtime.groundMaps === forest.ground) delete runtime.groundMaps;
    };
  }, [forest, gl, runtime]);

  // Streaming, with the other ground layers.
  useAfterFrame(({ clock }, dt) => {
    const f = forest, k = mercatorScale(flight.latDeg ?? 0), p = flight.pos, last = f.last;
    if (last && dt > 1e-4) { const dx = (p.x - last.x) / dt, dz = (p.z - last.z) / dt, jump = Math.hypot(dx, dz) > 4000 * k, a = Math.min(1, dt / 0.4); if (jump) f.vel.set(0, 0, 0); else { f.vel.x += (dx - f.vel.x) * a; f.vel.z += (dz - f.vel.z) * a; } }
    f.last = { x: p.x, z: p.z };
    const agl = p.y - (flight.groundElev ?? 0);
    f.engine.update(clock.elapsedTime, p.x, p.z, f.vel.x, f.vel.z, k, { held: groundArrivalHeld(runtime, clock.elapsedTime), off: agl > f.tier.edge[1] * 1.05 });
  }, -45, 'forest');

  // Everything the eye decides, after every camera rig and before the shadow maps.
  useFrame(({ clock, camera }, dt) => {
    const f = forest, terrain = runtime.engine, base = terrain?.object?.parent, anchor = runtime.origin?.anchor; if (!base || !anchor || !terrain.map) return;
    const heightAt = (x, z) => terrain.getElevationAt(x / EARTH_R * DEG, Math.atan(Math.sinh(-z / EARTH_R)) * DEG) ?? NaN; // of the drawn ground, absolute scene metres
    const t = clock.elapsedTime, k = mercatorScale(flight.latDeg ?? 0), U = f.uniforms, store = useFlyStore.getState();
    // One heavy thing a frame: a slice of the impostor bake, or a model, or an upload.
    if (f.bake && !f.bake.done) f.bake.step(gl, runtime.worldLoading ? 6 : 2);
    else if (f.bake && !f.warm) f.warm = f.draw.warm();
    f.engine.upload(gl, runtime.worldLoading);
    camera.updateMatrixWorld();
    f.ground.update({ renderer: gl, map: terrain.map, root: base, eye: camera.position, vel: f.vel, k, now: t, dt: Math.min(0.1, dt), epoch: store.warpEpoch });
    runtime.groundMaps = f.ground; // heights of the drawn ground, for whoever stands on it or mirrors it (finish/land)
    // A governor step below High thins the forest; it never clears it.
    const want = f.bake?.done && f.ground.ready && f.table.ready ? 0.4 + 0.6 * wildWeight(cinemaProfile()) : 0; f.weight += Math.sign(want - f.weight) * Math.min(Math.abs(want - f.weight), dt / 0.6);
    U.uWfEye.value.copy(camera.position); U.uWfTime.value = t % 3600; U.uWfWeight.value = f.weight; U.uWfPhase.value.set(MathUtils.euclideanModulo(anchor.x, PATCHES), MathUtils.euclideanModulo(anchor.z, PATCHES));
    const span = WORLD / 2 ** ringZoom.near, tx = Math.floor((camera.position.x + anchor.x) / span + 2 ** 13) - COVER / 2, tz = Math.floor((camera.position.z + anchor.z) / span + 2 ** 13) - COVER / 2;
    U.uWfCoverAt.value.set((tx - 2 ** 13) * span - anchor.x, (tz - 2 ** 13) * span - anchor.z, 1 / span, 0);
    const data = f.cover.image.data; let sig = tx * 73 + tz * 7919 + f.engine.linesVersion * 65537; data.fill(0, 0, 2048); data.set(f.engine.lineSlot, 2048);
    for (const s of U.uWfTile.value) s.w = 0;
    for (const q of f.engine.tiles.values()) {
      const share = q.state === 'empty' && q.known ? 1 : q.slot >= 0 && q.state === 'live' ? q.birth : 0;
      if (q.ring === 'near' && !q.guest && share > 0) { const x = q.x - tx, y = q.y - tz; if (x >= 0 && y >= 0 && x < COVER && y < COVER) { const at = y * TABLE + x; data[at] = Math.max(data[at], Math.round(share * 255)); sig = (Math.imul(sig, 31) + at * 256 + data[at]) | 0; } }
      if (q.slot >= 0 && q.state === 'live') { U.uWfTile.value[q.slot].set(q.cx - q.span / 2 - anchor.x, q.cz - q.span / 2 - anchor.z, q.span, q.birth); U.uWfTileB.value[q.slot].set(1, 0, q.k, q.guest ? 1 : 0); }
    }
    const leafy = leafyShare(f.engine.tiles.values()), woods = SEASON_UNIFORMS.uNatLeafy; if (leafy !== null) woods.value += (leafy - woods.value) * (runtime.worldLoading ? 1 : 1 - Math.exp(-dt / 2));
    if (sig !== f.coverSig) { f.coverSig = sig; f.cover.needsUpdate = true; }
    let used = 0; for (const q of f.engine.tiles.values()) if (q.slot >= 0) used = Math.max(used, q.line + q.nLines);
    const known = f.table.render(gl, used, f.ground.settled);
    if (store.warpEpoch !== f.epoch) { f.epoch = store.warpEpoch; f.canopy.reset(); f.shade?.reset(); }
    if (known) f.canopy.update(gl, f.engine.tiles, camera.position, anchor.x, anchor.z, k, t, dt, f.weight);
    if (known) f.shade?.update(gl, { tiles: f.engine.tiles, eye: camera.position, ax: anchor.x, az: anchor.z, k, way: [Math.sin(flight.heading), -Math.cos(flight.heading)], ground: flight.groundElev ?? 0, weight: f.weight, hurry: runtime.worldLoading, now: t, dt, cast: f.tier.cast });
    if (f.draw) {
      const season = runtime.season?.of; f.leafKey = season ? Math.round((season.now + season.turn + season.drop * 7 + Math.round(season.fall * 8) * 12) * 5) : null;
      // The rows are relative to the floating origin, so the group cancels its parent's shift.
      f.draw.group.position.set(anchor.x, 0, anchor.z);
      if (choice.due(camera, f.engine.version * 4096 + f.engine.linesVersion + (f.leafKey ?? 0) / 512)) f.draw.update(f.engine, {
        camera: choice.eye, loose: choice.m, ax: anchor.x, az: anchor.z, eye: camera.position, k, bend: getBend(), tier: f.tier, weight: f.weight, now: t,
        covered: (q, b) => { const B = q.B, per = 4 / B, x = q.x * 4 - tx + Math.floor((b % B) * per), y = q.y * 4 - tz + Math.floor(Math.floor(b / B) * per); return x >= 0 && y >= 0 && x < COVER && y < COVER && data[y * TABLE + x] === 255; },
        nearCell: (q, cell) => f.engine.nearCell(q, cell),
        height: heightAt,
        season: f.leafKey, // another number when the leaves have changed
        // Between these heights: 0 no tree is bare, 1 all are, else some.
        bare: (lo, hi) => { if (!season) return 0; const a = seasonAt(season, lo).leaf, b = seasonAt(season, hi).leaf; return Math.min(a, b) > 0.95 ? 0 : Math.max(a, b) < 0.05 ? 1 : 0.5; },
      });
    }
    if (f.turf && !runtime.worldLoading && f.warm) {
      const sky = runtime.sky, near = flight.agl < TURF_TOP + 20 ? camera.position.y - (heightAt(camera.position.x + anchor.x, camera.position.z + anchor.z) || 0) : Infinity;
      f.turf.update({ camera, eye: camera.position, agl: near, ax: anchor.x, az: anchor.z, k, dt, lines: frameData.res[1] || gl.domElement.height, wind: runtime.foot?.wind ?? [sky?.windX ?? 4, sky?.windZ ?? 0], landAt: runtime.landAt ?? (() => 0), fields: runtime.airfields?.fields });
    }
    // The painted canopy gives way as the ring grows in; an edge tile still loading does not bring it back.
    f.there += (smoothstep(f.engine.stood(), 0.2, 0.85) - f.there) * (1 - Math.exp(-dt));
    WILD_UNIFORMS.uWildCanopy.value.set(f.tier.edge[0], f.tier.edge[1], f.weight * f.there, 0);
    if (t - statAt.current > 0.5 && window.__flyStats) { statAt.current = t; (window.__flyStats.wild ??= {}).forest = { ...f.engine.stats(), ...f.draw?.stats, weight: +f.weight.toFixed(2), bakeMs: Math.round(f.bake?.ms ?? -1), ground: { ...f.ground.stats }, ...(f.error ? { error: f.error } : null) }; }
  }, -0.85);

  return <group ref={root} />;
}
