import { LIVING_EARTH } from './living-earth';
import { noDataCountsReady } from './load-guard';
import { criticalTerrainReady } from './critical-terrain-prewarm.mjs';
import { viewOf } from './finish/pace/arrivals.js';
const WORLD=40075016.68557849;

// The hold reads the tile under the camera. A stationary title eye can sit
// kilometres behind the aircraft, outside both the ground ring and frustum.
// Extend the arrival circle just far enough to contain both, in absolute metres.
export function includeTitleEye(focus, eye, anchor) {
  const dx = eye.x + anchor.x - focus.x;
  const dz = eye.z + anchor.z - focus.z;
  const distance = Math.hypot(dx, dz);
  // Reject the previous region's camera on the first frame of a stage warp.
  if (distance <= focus.radius || distance > 5 * focus.radius) return;
  const extend = (distance - focus.radius) / 2;
  focus.x += dx * extend / distance;
  focus.z += dz * extend / distance;
  focus.radius += extend + 1;
}
// Scenery streams independently of the flight surface. Requiring every local
// tree/pavement support to finish can deadlock against frustum-driven DEM LOD.
// Keep the real terrain, surface materials, aircraft and shaders mandatory;
// give surrounding scenery a bounded head start, then finish it during flight.
export const SCENERY_HOLD_MS=12000;
// The orbit has no ground interaction. Let roads stream behind it once the
// rest of the scene can be presented. Flights and staging keep the full hold.
const TITLE_ROAD_HOLD_MS=6000;
const STREAMING_PARTS=new Set(['buildings','roads','forest','airports']);
// From the lounge one looks over an apron: the field, the room, the land and the sky must stand (finish/airports). What grows and
// stands beyond the fence comes in with its own fade; near Columbus the trees alone would hold the curtain to its limit of 15 s.
const LOUNGE_HOLD_MS=5000,BEYOND_THE_FENCE=new Set(['trees','forest','homes','skyline','streets','roads','buildings','facades','landmarks','wet streets','traffic','effects','roofs','farPhotos','births']);
/** Whoever sits in a lounge no longer waits for this one, a part below or a term of one-reveal-gate.js. */
export const beyondTheFence=(rt,name,elapsedMs)=>!!rt?.airfields&&rt.airportWatch?.active===true&&elapsedMs>=LOUNGE_HOLD_MS&&BEYOND_THE_FENCE.has(name);
/** Test only the local content set, not a global queue which can never be empty
 * while the world streams. Successful empty tiles are complete; errors aren't. */
export function localRingReadiness(engine,flight,radiusM=LIVING_EARTH.readinessRadiusM,zoom=14){
  if(!engine?.chunks||!flight)return{ready:false,total:0,done:0,unavailable:0};
  // LOAD_GUARD: a provider-empty tile is final; never hold the player for it.
  const noDataDone=noDataCountsReady();
  const k=1/Math.max(.1,Math.cos(flight.latDeg*Math.PI/180));let total=0,done=0,unavailable=0;
  const span=WORLD/2**zoom,radius=radiusM*k,n=2**zoom;
  // WORLD PASS B (readiness): with WORLD_ARRIVAL on (latched by the engine),
  // a tile counts when it is near or in front of the camera. Off: every tile.
  const A=engine._arr?.readiness?engine._arr.cfg:null,view=A&&Number.isFinite(flight.heading)?[Math.sin(flight.heading),-Math.cos(flight.heading)]:null;
  const coneCos=view?Math.cos(A.readyConeDeg*Math.PI/180):0;
  const x0=Math.floor((flight.pos.x-radius+WORLD/2)/span),x1=Math.floor((flight.pos.x+radius+WORLD/2)/span);
  const y0=Math.max(0,Math.floor((flight.pos.z-radius+WORLD/2)/span)),y1=Math.min(n-1,Math.floor((flight.pos.z+radius+WORLD/2)/span));
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){
    const minX=x*span-WORLD/2,minZ=y*span-WORLD/2;
    const d=Math.hypot(Math.max(minX-flight.pos.x,0,flight.pos.x-minX-span),Math.max(minZ-flight.pos.z,0,flight.pos.z-minZ-span))/k;
    if(!Number.isFinite(d)||d>radiusM)continue;
    if(view&&d>A.readyNearM){const tx=minX+span/2-flight.pos.x,tz=minZ+span/2-flight.pos.z,l=Math.hypot(tx,tz);if(l>0&&(tx*view[0]+tz*view[1])/l<coneCos)continue;}
    total++;
    const c=engine.chunks.get(`${zoom}/${((x%n)+n)%n}/${y}`);
    if(c?.state==='ready'||c?.state==='empty'&&c.reason==='zero'||noDataDone&&c?.reason==='no-data')done++;
    else if(c?.state==='error'||c?.reason==='no-data')unavailable++;
  }
  return{ready:total>0&&done===total,total,done,unavailable};
}
export function worldReadiness(runtime,elapsedMs=0,titlePreview=false){
  const rt=runtime??{},earth=rt.earthSurface;
  // A stationary observer needs the validated local viewpoint and its surface
  // ring. Distant downloads can stay busy indefinitely at a low runway view;
  // they must not strand observation behind two flight loading overlays.
  // Keep the normal flight gate unchanged. Joining independently checks the
  // entire airborne placement corridor immediately before handing off.
  const observerTerrain=rt.airportWatch?.active&&rt.airportWatch.validated&&elapsedMs>=SCENERY_HOLD_MS&&rt.terraStats?.camTileZ>=Math.min(15,rt.terraStats.targetZ-1);
  const buildings=localRingReadiness(rt.satBuildings,rt.flight),roads=localRingReadiness(rt.satRoads,rt.flight,1000,13);
  const agl=(rt.flight?.pos.y??0)-(rt.groundElevVis??rt.flight?.groundElev??0);
  // Local terrain can already be complete while the horizon is downloading.
  // The old `sharp` term also demanded a globally quiet queue, which a title
  // orbit or a busy provider can keep resetting indefinitely.
  const localTerrain=rt.terraStats?.camTileZ>0&&rt.terraStats.camTileZ>=Math.min(15,rt.terraStats.targetZ-1);
  const parts={
    terrain:!!observerTerrain||localTerrain||(rt.terraStats?.sharp===true&&agl>2800),
    surfaces:earth?.near?.ready===true,
    materials:earth?.materials?.state==='ready',
    buildings:agl>2800||buildings.ready,
    roads:agl>5000||roads.ready,
    // The geography ring above is complete in every direction. DEM-gated
    // scenery waits for the visible arrival area; behind-camera terrain is
    // intentionally not refined by three-tile. Hidden pending stays reported.
    forest:earth?.forest!=null&&earth.forest.nearPending===0&&earth.forest.sourceCommit===earth.commits,
    airports:earth?.airports!=null&&earth.airports.nearPending===0,
    fleet:rt.modelsReady===true&&rt.liveFleetReady===true,
    shaders:rt.prewarm?.done===true&&criticalTerrainReady(rt.criticalTerrain)&&criticalTerrainReady(rt.cloudWarm)&&criticalTerrainReady(rt.physSky?.programWarm)&&criticalTerrainReady(rt.cinemaIBL?.programWarm)&&criticalTerrainReady(rt.loungeRoom?.programWarm)&&criticalTerrainReady(rt.prewarm?.worldProfiles),
  };
  if (rt.operations?.runway && rt.operations?.lowSpeed && !rt.airportWatch?.active && !rt.airfields && elapsedMs < SCENERY_HOLD_MS) // with FINISH_AIRPORTS rt.arrivals answers for the airport
    parts.airfield=rt.runwayField?.state==='ready' && rt.runwayField.flightAirport===rt.operations.airport;
  // FINISH LINE: whoever brings a part of the first picture has registered it (finish/pace/arrivals.js).
  const absent=rt.arrivals?.missing(viewOf(rt),elapsedMs)??[];
  for(const name of rt.arrivals?.list.keys()??[])parts[name]=!absent.includes(name);
  const missing=Object.keys(parts).filter(k=>!parts[k]);
  const fence=missing.filter(k=>beyondTheFence(rt,k,elapsedMs));
  const deferred=fence.length||elapsedMs>=SCENERY_HOLD_MS ? missing.filter(k=>fence.includes(k)||elapsedMs>=SCENERY_HOLD_MS&&STREAMING_PARTS.has(k))
    : titlePreview && elapsedMs>=TITLE_ROAD_HOLD_MS && !parts.roads ? ['roads'] : [];
  const blocking=missing.filter(k=>!deferred.includes(k));
  return{ready:blocking.length===0,detailReady:missing.length===0,missing,deferred,blocking,parts,buildings,roads,progress:(Object.keys(parts).length-blocking.length)/Object.keys(parts).length};
}

// A timeout may waive decoration, never an absent airframe or surface.
export function flightSurfaceReady(rt) {
  if (!rt?.flight?.playerRig || !rt.framesRendered || !Number.isFinite(rt.flight.pos?.y)) return false;
  if (rt.terraStats) return rt.terraStats.camTileZ > 0;
  // Legacy terrain disables the statistics sampler.
  return !!rt.geo && rt.engine?.getGroundAt?.(rt.geo.x,rt.geo.y) != null;
}

// Sample the drawn terrain once per HUD tick. A pending texture, missing
// vector coverage or an offscreen ancestor is not an imagery outage.
export function imageryUnavailable(engine, retry = false) {
  let visible = 0, failed = 0;
  engine?.forEachLoadedTile?.(tile => {
    if (!tile.model.visible || tile.model.parent !== tile) return;
    visible++;
    if (!tile.model.material.some(m => m?.userData?.flyError)) return;
    failed++;
    if (retry && !tile._rasterRetryActive) {
      tile._rasterRetryAttempts = 0;
      tile._rasterRetryAt = 0;
    }
  });
  return failed > 0 && failed * 3 >= visible;
}

/** Re-arm provider errors without clearing successful world evidence or caches. */
export function retryWorldContent(runtime){
  imageryUnavailable(runtime.engine, true);
  runtime.terrainPrewarm?.retry();
  runtime.retryCloudWarm?.();
  runtime.loungeRoom?.retryWarm?.();
  runtime.prewarm?.retryWorldProfiles?.();
  for(const engine of [runtime.satBuildings,runtime.satRoads,runtime.satVeg]){
    for(const chunk of engine?.chunks?.values?.()??[])if(chunk.state==='error'||chunk.reason==='no-data'){
      chunk.retryAt=0;chunk.nextTryAt=0;chunk.attempts=0;
    }
  }
  runtime.retryEarthSurface?.();runtime.retryLiveFleet?.();
}
