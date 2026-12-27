'use client';
import { withRunwayGeometry } from '@/lib/fly/runway-worker';
/* eslint-disable react-hooks/immutability -- runtime is the shared imperative simulation bus, not React display state. */
import { useEffect, useRef } from 'react';
import { useAfterFrame } from '@/components/fly/finish/pace/use-after';
import { wrap } from 'comlink';
import { EarthSurfaceEngine, mappedGround, mappedWater, mappedWaterWithin, publishEarthSurface, removeEarthSurface } from '@/lib/fly/earth-surface-engine';
import { EarthScenery } from '@/lib/fly/earth-scenery';
import { LivingForest } from '@/lib/fly/living-forest';
import { LivingAirports } from '@/lib/fly/living-airports';
import { FINISH_AIRPORTS_ON } from '@/lib/fly/finish-line';
import { noPavement } from '@/lib/fly/finish/airports/seams';
import { CityContinuity } from '@/lib/fly/city-continuity';
import { CITY_CONTINUITY_ON } from '@/lib/fly/world-clarity';
import { WILD_CITY_ON } from '@/lib/fly/wild-earth';
import { useFlyStore } from '@/stores/fly-store';
import { beginGroundBatch, endGroundBatch } from '@/lib/fly/terrain-ground-query';
import { frameLeanOn, FRAME_LEAN_ACTIVE } from '@/lib/fly/frame-lean';
import { leanEmptyInstances } from '@/lib/fly/frame-loop-lean';
import { WATER_DYNAMICS_ON } from '@/lib/fly/scenic-flags';

// Third round (FLY_HORIZON_FILL.md "Third round", stream G):
// - FRAME_LEAN.idle.batch: the scenery's and the forest's ground queries in
//   one ground-query batch (the same answers; the terrain query's matrix
//   chain brought up to date once). Neither touches the terrain tree.
// - FRAME_LEAN loop (stream R's leanEmptyInstances): the scrub and the stones
//   instanced meshes are not submitted while they have nothing to draw.
const IDLE_BATCH = frameLeanOn('engines') && FRAME_LEAN_ACTIVE.idle?.batch !== false;
const LEAN_LOOP = frameLeanOn('loop');

/**
 * The scenery's two instanced meshes through leanEmptyInstances. The stones
 * are a CHILD of the scrub mesh, so the scrub is offered only while the stones
 * are empty too (hiding a parent hides its children), and the scenery writes
 * the scrub's `visible` itself every frame (its height fade): a scrub it showed
 * again is no longer the lean's to restore.
 */
function leanScenery(scenery, state) {
  const m = scenery.mesh, st = scenery.stones;
  if (m.userData.__leanHidden && m.visible) m.userData.__leanHidden = false;
  const list = state.list;
  list.length = 0;
  if (st) list.push(st);
  if (!st || st.count === 0) list.push(m);
  else if (m.userData.__leanHidden) { m.visible = true; m.userData.__leanHidden = false; }
  leanEmptyInstances(list, state);
}

export function EarthSurfaceLayer({ runtime }) {
  const ref=useRef(null);
  const group=useRef(null);
  const leanState=useRef({ list: [] });
  useEffect(()=>{
    const worker=new Worker(new URL('../../lib/fly/toy-world/vector-tile.worker.js',import.meta.url),{type:'module'});
    const api=withRunwayGeometry(wrap(worker)),engine=new EarthSurfaceEngine(api);
    if(CITY_CONTINUITY_ON || WILD_CITY_ON) {
      engine.cityContinuity=new CityContinuity(engine.appearanceAtlas);
      runtime.cityContinuity=engine.cityContinuity.stats;
    }
    engine.scenery=new EarthScenery();
    engine.forest=new LivingForest();
    engine.airports=FINISH_AIRPORTS_ON?noPavement():new LivingAirports();group.current?.add(engine.airports.group);
    group.current?.add(engine.forest.group);
    group.current?.add(engine.scenery.mesh);
    ref.current=engine;
    runtime.waterAt = (x,z) => mappedWater(engine.bands[2],x,z);
    runtime.landAt = (x,z) => mappedGround(engine.bands,x,z);
    runtime.waterBands = () => engine.bands; // finish/city/far-water.js
    runtime.waterWithin = (x0,z0,x1,z1) => mappedWaterWithin(engine.bands,x0,z0,x1,z1);
    if (WATER_DYNAMICS_ON) {
      runtime.waterSurfaceAt = (x,z,out) => engine.sampleWater(x,z,out);
      runtime.waterWake = engine.wake;
    }
    runtime.retryEarthSurface=()=>{for(const band of engine.bands)for(const slot of band.slots)if(['error','no-data'].includes(slot.state)){slot.state='error';slot.retryAt=0;}engine.lastUpdate=-Infinity;};
    api.init().catch(()=>{engine.stats.failed++;});
    return()=>{ref.current=null;delete runtime.waterAt;delete runtime.landAt;delete runtime.waterBands;delete runtime.waterWithin;delete runtime.retryEarthSurface;removeEarthSurface(runtime,engine.stats);
      delete runtime.waterSurfaceAt;
      delete runtime.waterWake;
      engine.cityContinuity?.dispose();
      if(runtime.cityContinuity===engine.cityContinuity?.stats) delete runtime.cityContinuity;
      engine.airports.dispose();engine.forest.dispose();engine.scenery.dispose();engine.dispose();worker.terminate();};
  },[runtime]);
  useAfterFrame(({gl},delta)=>{
    const engine=ref.current;
    if(!engine)return;
    const state=useFlyStore.getState();
    engine.update(runtime,performance.now()/1000,state.screen==='flight',state,delta);
    engine.flushAtlases(gl);
    // FlyScene's cleanup nulls runtime.flight while this layer can still tick
    // (a remount, a dev hot reload); scenery, forest and airports read it unguarded.
    if(!runtime.flight?.pos)return;
    if(engine.cityContinuity) {
      engine.cityContinuity.update(engine,runtime,gl,performance.now()/1000,useFlyStore.getState().qualityTier);
      if(typeof window!=='undefined'&&window.__flyStats)window.__flyStats.cityContinuity=engine.cityContinuity.stats;
    }
    if(IDLE_BATCH)beginGroundBatch();
    try{
      engine.scenery.update(engine,runtime,performance.now()/1000);
      engine.forest.update(engine,runtime,performance.now()/1000);
    }finally{
      if(IDLE_BATCH)endGroundBatch();
    }
    if(LEAN_LOOP)leanScenery(engine.scenery,leanState.current);
    engine.airports.update(engine,runtime);
    engine.stats.airports=engine.airports.stats;
    engine.stats.forest=engine.forest.stats;
    engine.stats.scenery=engine.scenery.stats;
    publishEarthSurface(runtime,engine.stats);
    if(typeof window!=='undefined'&&window.__flyStats)window.__flyStats.earthSurface=engine.stats;
  },-44,'earthSurface');
  return <group ref={group} />;
}
