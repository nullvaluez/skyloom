import { Box2, Color, DataTexture, Vector2 } from 'three';
import { FLIGHT_IMMERSION_ON, WATER_DYNAMICS_ON, WATER_WAKE_ON } from './scenic-flags.js';
import { WaterWake } from './water-wake.js';
import { renderView } from './render-view.js';
import { WASH_SAMPLES } from './water-wake-shader.js';
import { GRID_SIZE, WaterGrid } from './water-grid.js';
import { bindSwell, seaExposure } from './ocean-swell.js';
import { sampleOcean, waterShelter } from './ocean-waves.js';
import { lookTierAllowed } from './look-tier.js';
import { arrivalCovered } from './cloud-arrival.js';
import { noDataCountsReady } from './load-guard';
import { EARTH_PALETTE, EARTH_SURFACE, STYLIZED_EARTH, earthPatternPhase } from './stylized-earth';
import { EARTH_UNIFORMS, EARTH_CLASS_LAYOUT, EARTH_APPEARANCE_LAYOUT, WATER_GRID_TOP, clearEarthUniforms, makeEarthAtlas, makeEarthClassAtlas } from './earth-surface-material';
import { acquireCinematicMaterials, releaseCinematicMaterials, updateCinematicMaterials, cinematicMaterialStats, CINEMATIC_MATERIAL_UNIFORMS } from './cinematic-materials';
import { advanceMaterialFrame } from './cinematic-material-frame';
import { DETAIL_SURFACE, surfaceWindowStart } from './world-detail.js';
import { WorldDetailStream } from './world-detail-stream.js';
import { fetchRasterBlob } from './raster-cache';
import { painterlyOn } from './painterly-flight';
import { FEATHER_RADIUS, painterlyMaskBlend } from './painterly-mask';
import { ultraActive, ultraLive } from './ultra-cpu.js';
import { writeUltraMask } from './ultra-mask.js';
import { cinemaOn } from './cinema-policy';
import { cinemaEnvironment } from './cinema-frame';
import { advanceSea, COASTAL_WATER_UNIFORMS, updateSeaState } from './coastal-water';
import { showcaseEarthOn } from './premium-earth';
import { worldPassRequest, worldPassMatch } from './world-pass'; // WORLD PASS W0
import { coverRequest, warmAhead } from './wild/cover.js';
import { FINISH_LAND_ON } from './finish-line.js';
import { SHOWCASE_REGIONS, showcaseRegionAt } from './showcase-policy';
import { showcaseElevationStats } from './showcase-elevation';

const graniteMasks=SHOWCASE_REGIONS.find(r=>r.id==='yosemite-v1').mineralMasks.map(m=>{
 const k=1/Math.cos(m.lat*Math.PI/180);
 return {x:m.lon*Math.PI/180*6378137,z:-6378137*Math.log(Math.tan(Math.PI/4+m.lat*Math.PI/360)),rx:m.radiusXM*k,rz:m.radiusZM*k};
});

const WORLD = 40075016.68557849, mod = (n,d) => ((n%d)+d)%d;

// Sub-rectangle uploads for the packed surface atlases. A slot commit used to
// flag the whole 1024x1536 RGBA + R8 pair (~7.5 MiB) for re-upload, several
// times per band crossing in flight. Each change is now one texSubImage2D of
// its own 128/256 px slot, uploaded from the same CPU array (identical texels).
// Until the renderer has a GPU copy of an atlas, the full upload stands.
const _region = new Box2(), _at = new Vector2();
function markAtlasRect(engine, atlas, x, y, w, h) {
  const dirty = engine._atlasDirty?.get(atlas);
  if (!dirty) { atlas.needsUpdate = true; return; }
  dirty.push(x, y, w, h);
}
function stagingFor(atlas) {
  // Shares the atlas array and is never rendered, so three copies its CPU data
  // (WebGLRenderer.copyTextureToTexture's texSubImage2D branch).
  const image = atlas.image;
  const staging = new DataTexture(image.data, image.width, image.height, atlas.format, atlas.type);
  staging.name = `${atlas.name}-staging`;
  return staging;
}
const colors = EARTH_PALETTE.map(hex => { const c = new Color(hex); return [c.r,c.g,c.b].map(v=>Math.round(v*255)); });
// Write all four appearance bytes as one native word. The byte view defines
// the memory order and uses the same linear palette and rounding as the atlas.
const ink = colors.map((rgb,cls)=>{
  const words=new Uint32Array(256), bytes=new Uint8Array(words.buffer);
  const maxAlpha=cls===EARTH_SURFACE.wetland||cls===EARTH_SURFACE.tidal?90:128;
  for(let v=0;v<256;v++){
    const alpha=cls===EARTH_SURFACE.water?255:64+Math.round((maxAlpha-64)*v/255);
    const weight=Math.min(1,(alpha-64)/64);
    for(let c=0;c<3;c++)bytes[v*4+c]=Math.round(rgb[c]*weight);
    bytes[v*4+3]=alpha;
  }
  return words;
});
// A far cell that is water only in part says so in the same byte, so that smoothstep(.68, .99) in the shaders gives back its share.
const partWet=FINISH_LAND_ON?Uint32Array.from({length:256},(_,v)=>(Math.round(255*(.68+.31*(.5-Math.sin(Math.asin(1-2*v/255)/3))))<<24)>>>0):null;
const surfaceIds=new WeakMap();
let nextSurfaceId=0;
function surfaceId(mask){
  if(!mask)return 0;
  if(!surfaceIds.has(mask))surfaceIds.set(mask,++nextSurfaceId);
  return surfaceIds.get(mask);
}

// Atlas slots wrap in memory, geography does not. At the residency boundary
// the opposite slot can contain a tile three columns away, not a neighbour.
export function adjacentSurfaceSlot(b,index,dx,dy) {
  const key=b.slots[index].key;
  if(!key)return null;
  const [z,x,y]=key.split('/').map(Number);
  const next=mod(Math.floor(index/4)+dy,4)*4+mod(index%4+dx,4);
  return b.slots[next].key===`${z}/${x+dx}/${y+dy}` ? next : null;
}

// Read the same toroidal mask texel as the fine terrain band. Never infer
// an ocean from a missing tile, a zero elevation, or its neighbour.
export function mappedWater(band, x, z) {
  const u = (x + WORLD / 2) / band.span, v = (z + WORLD / 2) / band.span;
  const tx = Math.floor(u), ty = Math.floor(v);
  const slot = band.slots[mod(ty, 4) * 4 + mod(tx, 4)];
  if (slot?.state !== 'ready' || !slot.mask || slot.tx !== tx || slot.ty !== ty) return null;
  const i = Math.floor((v - ty) * band.size) * band.size + Math.floor((u - tx) * band.size);
  return slot.mask.classes[i] === EARTH_SURFACE.water;
}

/** Is there a cell of water within this square of the map (absolute scene units)? A slot remembers which sixteenths of it hold any. */
export function mappedWaterWithin(bands, x0, z0, x1, z1) {
  for (const b of bands) {
    if (b.minX === Infinity) continue;
    const u0 = (x0 + WORLD / 2) / b.span, v0 = (z0 + WORLD / 2) / b.span, u1 = (x1 + WORLD / 2) / b.span, v1 = (z1 + WORLD / 2) / b.span;
    for (const { state, mask, tx, ty } of b.slots) {
      if (state !== 'ready' || !mask?.waterCells || tx > u1 || ty > v1 || tx + 1 < u0 || ty + 1 < v0) continue;
      if (!mask.wet) { mask.wet = new Uint8Array(256); for (let i = 0; i < mask.classes.length; i++) if (mask.classes[i] === EARTH_SURFACE.water) mask.wet[Math.floor((i / b.size) * 16 / b.size) * 16 + Math.floor((i % b.size) * 16 / b.size)] = 1; }
      const i0 = Math.max(0, Math.floor((u0 - tx) * 16 - 0.1)), i1 = Math.min(15, Math.floor((u1 - tx) * 16 + 0.1)), j1 = Math.min(15, Math.floor((v1 - ty) * 16 + 0.1));
      for (let j = Math.max(0, Math.floor((v0 - ty) * 16 - 0.1)); j <= j1; j++) for (let i = i0; i <= i1; i++) if (mask.wet[j * 16 + i]) return true;
    }
  }
  return false;
}

/**
 * What the map has under an absolute scene point: an EARTH_SURFACE id from the
 * finest band that names one, `developed` for a building or a road on land with
 * no class, 0 for land the map has no word for, -1 while a tile there is still
 * on its way, -2 beyond the map.
 */
export function mappedGround(bands, x, z) {
  let coming = false, reached = false;
  for (let i = bands.length - 1; i >= 0; i--) {
    const b = bands[i], u = (x + WORLD / 2) / b.span, v = (z + WORLD / 2) / b.span, tx = Math.floor(u), ty = Math.floor(v);
    if (b.minX === Infinity) return -1;
    if (tx < b.minX || ty < b.minY || tx > b.minX + 3 || ty > b.minY + 3) continue;
    reached = true;
    const { state, mask } = b.slots[mod(ty, 4) * 4 + mod(tx, 4)];
    if (state !== 'ready') { coming ||= state !== 'no-data'; continue; }
    const j = Math.floor((v - ty) * b.size) * b.size + Math.floor((u - tx) * b.size);
    if (mask.classes[j]) return mask.classes[j];
    if (mask.exclusion[j] === 255) return EARTH_SURFACE.developed;
  }
  return coming ? -1 : reached ? 0 : -2;
}

export function publishEarthSurface(runtime, stats) { runtime.earthSurface = stats; }
export function removeEarthSurface(runtime, stats) { if (runtime.earthSurface === stats) runtime.earthSurface = null; }

/** Three independently streamed, toroidal mask bands: 48 slots / 6 MiB / zero draws. */
export class EarthSurfaceEngine {
  constructor(api) {
    if (WATER_WAKE_ON) this.wake = new WaterWake(COASTAL_WATER_UNIFORMS,WASH_SAMPLES);
    if (WATER_GRID_TOP && this.wake) this.waterGrid = new WaterGrid();
    this.api=api;this.disposed=false;this.inFlight=0;this.queue=[];this.pending=[];this.lastUpdate=-Infinity;
    this.materialFrame=null;this.materialAt=0;acquireCinematicMaterials();
    this.paint=false;this.repaint=new Set();
    this.classAtlas=makeEarthClassAtlas(EARTH_CLASS_LAYOUT.width,EARTH_CLASS_LAYOUT.height);
    this.appearanceAtlas=makeEarthAtlas(EARTH_APPEARANCE_LAYOUT.width,EARTH_APPEARANCE_LAYOUT.height);
    EARTH_UNIFORMS.uEarthAppearance.value=this.appearanceAtlas;
    EARTH_UNIFORMS.uEarthClasses.value=this.classAtlas;
    this._atlasDirty=new Map([[this.classAtlas,[]],[this.appearanceAtlas,[]]]);
    this._atlasStaging=new Map([[this.classAtlas,stagingFor(this.classAtlas)],[this.appearanceAtlas,stagingFor(this.appearanceAtlas)]]);
    this.bands=STYLIZED_EARTH.bands.map((b,i)=>({ ...b, i, span:WORLD/2**b.z, texture:makeEarthAtlas(b.size*4), classTexture:makeEarthClassAtlas(b.size*4),
      minX:Infinity,minY:Infinity,slots:Array.from({length:16},()=>({key:null,generation:0,state:'empty',retryAt:0})), born:new Float32Array(16).fill(-100) }));
    this.stats={revision:STYLIZED_EARTH.surfaceRevision,ready:0,pending:0,failed:0,noData:0,staleDropped:0,commits:0,waterCells:0,maskBytes:this.bands.reduce((n,b)=>n+b.texture.image.data.byteLength,0),draws:0};
    this.stats.identityBytes=this.bands.reduce((n,b)=>n+b.classTexture.image.data.byteLength,0);this.stats.materials=cinematicMaterialStats;
    this.stats.showcase={region:null,elevation:showcaseElevationStats};
    if (WATER_DYNAMICS_ON) {
      this.shelter=0;
      this.exposure=0;
      this.nextShelterSample=0;
      // Coarser bands can estimate wind fetch, never aircraft contact.
      this.fetchWater=(x,z)=>mappedWater(this.bands[2],x,z) ??
        mappedWater(this.bands[1],x,z) ?? mappedWater(this.bands[0],x,z);
      COASTAL_WATER_UNIFORMS.uWaterFetch.value.z=0;
      if (WATER_GRID_TOP) this.fetchMap=new Uint8Array(32*32);
      COASTAL_WATER_UNIFORMS.uWaveBands.value.z=0;
      bindSwell(null);
      if (WATER_GRID_TOP && cinemaOn()) this.loadWaveFields();
    }
    if (DETAIL_SURFACE) {
      this.detailPacked=cinemaOn();
      this.detail = new WorldDetailStream(api,fetchRasterBlob,(x,y,size,bytes)=>{
        const {data,width}=this.appearanceAtlas.image;
        for(let j=0;j<size;j++) data.set(bytes.subarray(j*size*4,(j+1)*size*4),((y+j)*width+x)*4);
        markAtlasRect(this,this.appearanceAtlas,x,y,size,size);
      });
      this.stats.detail=this.detail.stats;
    }
    for(const b of this.bands){EARTH_UNIFORMS[`uEarthMap${b.i}`].value=b.texture;EARTH_UNIFORMS[`uEarthClass${b.i}`].value=b.classTexture;EARTH_UNIFORMS[`uEarthBorn${b.i}`].value=b.born;}
  }

  async loadWaveFields() {
    // The same atlas holds the live grid on the left and both static
    // wave fields on its right. Keep procedural bands on failed loads.
    const width=256, height=66, stride=4*width;
    this.stats.waveFields='loading';
    try {
      const response=await fetch('/materials/water/wave-fields-v1.rgba');
      if (!response.ok) throw Error('Wave fields unavailable');
      const bytes=new Uint8Array(await response.arrayBuffer());
      if (bytes.length!==height*stride) throw Error('Incomplete wave fields');
      if (this.disposed || EARTH_UNIFORMS.uEarthAppearance.value!==this.appearanceAtlas) return;
      const image=this.appearanceAtlas.image;
      for(let row=0;row<height;row++) {
        image.data.set(bytes.subarray(row*stride,(row+1)*stride),4*((WATER_GRID_TOP+row)*image.width+GRID_SIZE));
      }
      markAtlasRect(this,this.appearanceAtlas,GRID_SIZE,WATER_GRID_TOP,width,height);
      bindSwell(bytes);
      COASTAL_WATER_UNIFORMS.uWaveBands.value.z=1;
      this.stats.waveFields='ready';
    } catch {
      this.stats.waveFields='procedural';
    }
  }

  // A slowly evolving lee behind headlands. Sample upwind on an 8 km
  // grid and preserve overlap when its origin moves. Unknown cells carry
  // no new shelter. This map affects roughness only, never water coverage.
  updateFetch(pos,k,wind) {
    const map=this.fetchMap, image=this.appearanceAtlas.image;
    const step=this.fetchScale ?? (this.fetchScale=256*k);
    const x=Math.floor(pos.x/step)-16, z=Math.floor(pos.z/step)-16;
    const dx=x-this.fetchX, dz=z-this.fetchZ;
    const first=this.fetchX===undefined;
    this.fetchX=x; this.fetchZ=z;
    const col=GRID_SIZE+256;
    for(let j=0;j<32;j++)for(let i=0;i<32;i++){
      const wx=(x+i+.5)*step,wz=(z+j+.5)*step;
      const valid=!first && i+dx>=0 && i+dx<32 && j+dz>=0 && j+dz<32;
      const old=valid?map[(j+dz)*32+i+dx]:0;
      let target=0;
      for(let r=1;r<=16;r*=2){
        const wet=this.fetchWater(wx-wind.x*r*step,wz-wind.y*r*step);
        if(wet===false){target=255/(1+r*.25);break;}
        if(wet===null){target=old;break;}
      }
      image.data[4*((WATER_GRID_TOP+j)*image.width+col+i)]=Math.round(old+(target-old)*.22);
    }
    for(let j=0;j<32;j++)for(let i=0;i<32;i++)
      map[j*32+i]=image.data[4*((WATER_GRID_TOP+j)*image.width+col+i)];
    markAtlasRect(this,this.appearanceAtlas,col,WATER_GRID_TOP,32,32);
  }

  update(runtime, now, inFlight=true, state, delta=0) {
    if(this.disposed||!runtime?.flight?.pos)return;
    const f=runtime.flight,anchor=runtime.origin?.anchor??{x:0,z:0};
    const u=EARTH_UNIFORMS;
    u.uEarthOn.value=1;u.uEarthTime.value=now;
    const k=1/Math.max(.09,Math.cos((f.latDeg??0)*Math.PI/180));
    this.materialFrame=advanceMaterialFrame(this.materialFrame,anchor,k,f.pos);
    CINEMATIC_MATERIAL_UNIFORMS.uCinematicMetres.value=1/k;
    u.uEarthMaterialPhase.value.set(this.materialFrame.x,this.materialFrame.z);
    const regional=showcaseEarthOn()?showcaseRegionAt(f.pos.x/6378137*180/Math.PI,f.latDeg):null;
    u.uShowcaseGranite.value=regional?.id==='yosemite-v1'?1:0;
    if(u.uShowcaseGranite.value)for(let i=0;i<4;i++){
      const m=graniteMasks[i];u.uShowcaseCliffs.value[i].set(m.x-anchor.x,m.z-anchor.z,m.rx,m.rz);
    }
    this.stats.showcase.region=regional?.id??null;
    updateCinematicMaterials(now-this.materialAt);this.materialAt=now;
    // Enhanced takes its pigment from the photograph. Reuse its otherwise
    // unread red channel for categorical IDs. Restore RGB on a style switch.
    if(this.detail && this.detailPacked!==cinemaOn()){
      this.detailPacked=cinemaOn();
      for(const band of this.bands) for(let i=0;i<16;i++) this._packClassSlot(band,i);
    }
    const paint=painterlyOn();
    if(paint!==this.paint){
      this.paint=paint;
      for(const b of this.bands)for(let i=0;i<16;i++)if(b.slots[i].mask)this.repaint.add(b.i*16+i);
    }
    u.uEarthPattern.value.set(earthPatternPhase(anchor.x),earthPatternPhase(anchor.z),k);
    const s=Math.max(-1,Math.min(1,runtime.sun?.sinEl??1)),az=runtime.sun?.az??0,c=Math.sqrt(1-s*s);
    u.uEarthSun.value.set(-Math.sin(az)*c,s,Math.cos(az)*c);
    const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
    u.uEarthLight.value.set(smooth(-.1,.3,s),1-smooth(-.2,-.02,s),runtime.weather?.wx?.overcastT??0,k);
    if(cinemaOn()){u.uEarthLight.value.set(cinemaEnvironment.day,cinemaEnvironment.night,cinemaEnvironment.overcast,k);u.uEarthSun.value.fromArray(cinemaEnvironment.sunDir);}
    updateSeaState(runtime.weather?.wx);
    if (WATER_DYNAMICS_ON) {
      const step=Math.min(.05,runtime.waterDelta ?? delta);
      if (step>0 && now>=this.nextShelterSample && runtime.waterAt) {
        this.nextShelterSample=now+.35;
        const wind=COASTAL_WATER_UNIFORMS.uSeaState.value;
        this.shelter=waterShelter(f.pos.x,f.pos.z,k,wind,this.fetchWater,this.shelter);
        if(this.fetchMap && this.stats.nearWaterCells>0){
          this.exposure=seaExposure(f.pos.x,f.pos.z,k,this.fetchWater,this.exposure);
          if(f.agl<3500)this.updateFetch(f.pos,k,wind);
        }
      }
      const region=COASTAL_WATER_UNIFORMS.uWaterFetch.value;
      if(this.fetchScale)region.set(this.fetchX*this.fetchScale-anchor.x,this.fetchZ*this.fetchScale-anchor.z,1/this.fetchScale,0);
      advanceSea(step,COASTAL_WATER_UNIFORMS,this.shelter,this.exposure);
    }
    // Land-cover and hydrography follow the aircraft even when the street
    // streamer is suspended, looking behind us or switching resolution.
    if(this.detailPacked)this.detail.u.uSurfaceFocus.value.set(f.pos.x-anchor.x,f.pos.z-anchor.z);
    for(const b of this.bands){
      const x=this.detailPacked?surfaceWindowStart(f.pos.x,b.span):Math.floor((f.pos.x+WORLD/2)/b.span)-1;
      const y=this.detailPacked?surfaceWindowStart(f.pos.z,b.span):Math.floor((f.pos.z+WORLD/2)/b.span)-1;
      if(x!==b.minX||y!==b.minY){b.minX=x;b.minY=y;this.lastUpdate=-Infinity;}
      u[`uEarthBounds${b.i}`].value.set(x*b.span-WORLD/2-anchor.x,y*b.span-WORLD/2-anchor.z,b.span,b.size);
      u[`uEarthSlots${b.i}`].value.set(mod(x,4),mod(y,4));
    }
    if(now-this.lastUpdate>.25){this.lastUpdate=now;this._select(now);warmAhead(f.pos,k,now);}
    // One bounded atlas slot commit per frame; parsing/rasterization stays in the worker.
    const job=this.pending.shift();
    if(job)this._commit(job,now);
    else if(this.repaint.size){
      const key=this.repaint.values().next().value;this.repaint.delete(key);
      const b=this.bands[Math.floor(key/16)],index=key%16;
      if(b.slots[index].mask)this._writeSlot(b,index,b.slots[index].mask);
    }
    this._pump();
    if (this.detail) {
      if (inFlight && cinemaOn() && !arrivalCovered(runtime)) this.detail.update(runtime,now,k,!job);
      else this.detail.suspend();
    }
    let ready=0;for(const b of this.bands)for(const slot of b.slots)if(slot.state==='ready')ready++;
    this.stats.ready=ready;
    this.stats.pending=this.queue.length+this.pending.length+this.inFlight;
    const near={total:0,done:0,unavailable:0,ready:false};
    // LOAD_GUARD: OpenFreeMap 404s open ocean; such a slot can never become
    // 'ready', so it counts as done instead of holding the arrival forever.
    const noDataDone=noDataCountsReady();
    const fine=this.bands[2];
    if (FLIGHT_IMMERSION_ON) {
      const wet = inFlight && f.agl < 250 && !f.operations?.grounded && (WATER_WAKE_ON || !f.operations?.lowSpeed)
        ? mappedWater(fine, f.pos.x, f.pos.z) : null;
      f.overWater = f.operations?.lowSpeed ? null : wet;
      if (this.wake) {
        // Audio and collision read the sim position. The drawn wing can be
        // up to one tick behind it, on the opposite side of a riverbank.
        const pos = renderView(f).pos;
        const underWing = pos !== f.pos && inFlight && f.agl < 70 ? mappedWater(fine,pos.x,pos.z) : wet;
        this.stats.wakeActive = this.wake.update(runtime,state,underWing,k);
        if (this.waterGrid) {
          const grid=this.waterGrid, region=COASTAL_WATER_UNIFORMS.uWaveGrid.value;
          if (grid.update(runtime,this.wake,k,lookTierAllowed(runtime.cinemaProfile))) {
            grid.pack(this.appearanceAtlas.image,WATER_GRID_TOP);
            markAtlasRect(this,this.appearanceAtlas,0,WATER_GRID_TOP,GRID_SIZE,GRID_SIZE);
          }
          if (grid.active) region.set(grid.x-anchor.x,grid.z-anchor.z,1/grid.scale,grid.gain);
          else region.z=0;
          this.stats.waterGridActive=grid.active;
        }
      } else {
        const strength = wet ? Math.min(1, f.speed / 170) * (1 - smooth(8, 54, f.agl)) : 0;
        u.uSkim.value.set(f.pos.x - anchor.x, f.pos.z - anchor.z, f.heading, strength);
        u.uSkimSpan.value = Math.max(4, Math.min(18, f.cfg.lengthM * .42));
      }
    }
    this.stats.nearWaterCells=fine.slots.reduce((n,s)=>n+(s.state==='ready'?(s.mask?.waterCells??0):0),0);
    for(const slot of fine.slots){
      if(!slot.key)continue;
      const x=slot.tx*fine.span-WORLD/2,z=slot.ty*fine.span-WORLD/2;
      const d=Math.hypot(Math.max(x-f.pos.x,0,f.pos.x-x-fine.span),Math.max(z-f.pos.z,0,f.pos.z-z-fine.span))/k;
      if(d>1000)continue;
      near.total++;if(slot.state==='ready'||noDataDone&&slot.state==='no-data')near.done++;if(slot.state==='error'||slot.state==='no-data')near.unavailable++;
    }
    near.ready=near.total>0&&near.done===near.total;this.stats.near=near;
    this.stats.worldCoverTiles=0;this.stats.worldCoverCells=0;
    for(const b of this.bands)for(const slot of b.slots)if(slot.state==='ready'&&slot.mask?.worldCover?.available){
      this.stats.worldCoverTiles++;this.stats.worldCoverCells+=slot.mask.worldCover.added;
    }
  }

  sampleWater(x,z,out) {
    const frame=this.materialFrame;
    if (!frame || mappedWater(this.bands[2],x,z)!==true) return null;
    sampleOcean((x-frame.ax)/frame.k+frame.x,(z-frame.az)/frame.k+frame.z,out);
    this.waterGrid?.sample(x,z,out);
    return out;
  }

  _select(now) {
    const queue=[];
    for(const b of this.bands)for(let dy=0;dy<4;dy++)for(let dx=0;dx<4;dx++){
      const x=b.minX+dx,y=b.minY+dy,index=mod(y,4)*4+mod(x,4),slot=b.slots[index];
      const key=`${b.z}/${x}/${y}`;
      if(slot.key!==key){
        // The ocean horizon samples all zoom levels, including tiles
        // outside the fine band used for contact and near-scene stats.
        slot.tx=x;slot.ty=y;
        slot.key=key;slot.generation++;slot.state='empty';slot.retryAt=0;slot.mask=null;
        this._clearSlot(b,index);b.born[index]=now;
      }
      if(slot.state==='empty'||(slot.state==='error'&&now>=slot.retryAt))
        queue.push({b,index,key,x,y,generation:slot.generation,priority:(2-b.i)*8+Math.hypot(dx-1.5,dy-1.5)});
    }
    this.queue=queue.sort((a,b)=>a.priority-b.priority);
  }

  _clearSlot(b,index) {
    b.slots[index].writtenMask=null;
    const data=b.texture.image.data,width=b.size*4,sx=(index%4)*b.size,sy=Math.floor(index/4)*b.size;
    for(let y=0;y<b.size;y++)data.fill(0,((sy+y)*width+sx)*4,((sy+y)*width+sx+b.size)*4);
    for(let y=0;y<b.size;y++)b.classTexture.image.data.fill(0,(sy+y)*width+sx,(sy+y)*width+sx+b.size);
    b.classTexture.needsUpdate=true;
    this._packClassSlot(b,index);
    b.texture.needsUpdate=true;
  }

  _pump() {
    while(!this.disposed&&this.inFlight<STYLIZED_EARTH.maxRequests&&this.queue.length){
      const job=this.queue.shift(),{b,index,x,y}=job,slot=b.slots[index];
      if(slot.key!==job.key||slot.generation!==job.generation||slot.state==='loading'||slot.state==='ready'||slot.state==='no-data')continue;
      if(y<0||y>=2**b.z){slot.state='no-data';continue;}
      slot.state='loading';this.inFlight++;
      this.api.buildTile(b.z,mod(x,2**b.z),y,'earth-surface',{size:b.size,worldPass:worldPassRequest(),...coverRequest()}).then(result=>{
        if(this.disposed)return;
        if(result.v!==STYLIZED_EARTH.protocol)throw new Error(`Surface worker protocol ${result.v}`);
        if(!worldPassMatch(result))throw new Error('Surface worker built for another World Pass arm'); // WORLD PASS W0
        if(result.surface && result.surface.revision!==STYLIZED_EARTH.surfaceRevision)throw new Error(`Surface mask revision ${result.surface.revision}`);
        this.pending.push({...job,result});
      }).catch(error=>{
        if(!this.disposed&&slot.key===job.key&&slot.generation===job.generation){slot.state='error';slot.retryAt=performance.now()/1000+10;this.stats.failed++;this.stats.lastError={key:job.key,message:String(error?.message??error)};}
      }).finally(()=>{this.inFlight--;});
    }
  }

  _packClassSlot(b,index,x0=0,y0=0,w=b.size,h=b.size){
    const [ox,oy]=EARTH_CLASS_LAYOUT.bands[b.i],sx=(index%4)*b.size,sy=Math.floor(index/4)*b.size;
    const source=b.classTexture.image.data,target=this.classAtlas.image.data;
    for(let y=y0;y<y0+h;y++)target.set(source.subarray((sy+y)*b.size*4+sx+x0,(sy+y)*b.size*4+sx+x0+w),(oy+sy+y)*EARTH_CLASS_LAYOUT.width+ox+sx+x0);
    markAtlasRect(this,this.classAtlas,ox+sx+x0,oy+sy+y0,w,h);
    const rgba=b.texture.image.data,packed=this.appearanceAtlas.image.data;
    for(let y=y0;y<y0+h;y++){
      const src=(sy+y)*b.size*4+sx+x0, dst=((oy+sy+y)*this.appearanceAtlas.image.width+ox+sx+x0)*4;
      packed.set(rgba.subarray(src*4,(src+w)*4),dst);
      if (this.detailPacked) for(let x=0;x<w;x++) packed[dst+x*4]=source[src+x];
    }
    markAtlasRect(this,this.appearanceAtlas,ox+sx+x0,oy+sy+y0,w,h);
  }

  /** Upload this frame's dirty atlas slots (call before the frame renders). */
  flushAtlases(renderer) {
    if(!this._atlasDirty)return;
    for(const [atlas,dirty] of this._atlasDirty){
      if(!dirty.length)continue;
      if(!renderer?.copyTextureToTexture||!renderer.properties?.has(atlas)||atlas.version===0){
        atlas.needsUpdate=true;dirty.length=0;continue;
      }
      const staging=this._atlasStaging.get(atlas);
      for(let i=0;i<dirty.length;i+=4){
        _region.min.set(dirty[i],dirty[i+1]);_region.max.set(dirty[i]+dirty[i+2],dirty[i+1]+dirty[i+3]);
        renderer.copyTextureToTexture(staging,atlas,_region,_at.set(dirty[i],dirty[i+1]));
      }
      dirty.length=0;
    }
  }

  _commit(job,now) {
    const {b,index,result}=job,slot=b.slots[index];
    if(slot.key!==job.key||slot.generation!==job.generation){this.stats.staleDropped++;return;}
    const mask=result.surface;
    if(!mask){slot.state='no-data';this.stats.noData++;return;}
    slot.state='ready';slot.mask=mask;slot.retryAt=0;b.born[index]=now;
    this._writeSlot(b,index,mask);
    this.repaint.delete(b.i*16+index);
    if(this.paint)for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      if(!dx&&!dy)continue;
      const next=adjacentSurfaceSlot(b,index,dx,dy);
      if(next!==null&&b.slots[next].mask)this.repaint.add(b.i*16+next);
    }
    this.stats.commits++;this.stats.waterCells+=mask.waterCells;
  }

  _writeSlot(b,index,mask) {
    const slot=b.slots[index],id=surfaceId(mask);
    const full=slot.writtenMask!==id||slot.writtenPaint!==this.paint;
    let x0=0,y0=0,w=b.size,h=b.size;
    let blend=mask.blend;
    if(this.paint){
      const neighbors={};
      const feather=Math.min(FEATHER_RADIUS,b.size);
      let left=b.size,top=b.size,right=0,bottom=0;
      slot.paintInputs??=new Float64Array(9);
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(dx||dy){
        const next=adjacentSurfaceSlot(b,index,dx,dy);
        const neighbour=next!==null?b.slots[next].mask:null;
        if(neighbour)neighbors[`${dx},${dy}`]=neighbour;
        const key=(dy+1)*3+dx+1,tag=surfaceId(neighbour);
        if(slot.paintInputs[key]===tag)continue;
        slot.paintInputs[key]=tag;
        // Source masks are immutable. A newly arrived neighbour can only
        // alter the feather within three texels of its shared edge/corner.
        left=Math.min(left,dx>0?b.size-feather:0);
        right=Math.max(right,dx<0?feather:b.size);
        top=Math.min(top,dy>0?b.size-feather:0);
        bottom=Math.max(bottom,dy<0?feather:b.size);
      }
      if(!full){
        if(left>=right||top>=bottom)return;
        x0=left;y0=top;w=right-left;h=bottom-top;
      }
      const featherBlend=ultraLive && ultraActive.mask ? writeUltraMask : painterlyMaskBlend;
      blend=featherBlend(mask,neighbors,x0,y0,w,h);
    }
    slot.writtenMask=id;slot.writtenPaint=this.paint;
    const data=b.texture.image.data,width=b.size*4,sx=(index%4)*b.size,sy=Math.floor(index/4)*b.size;
    const pixels=new Uint32Array(data.buffer,data.byteOffset,data.byteLength/4),ids=b.classTexture.image.data;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const j=(y+y0)*b.size+x+x0,p=(sy+y+y0)*width+sx+x+x0,cls=mask.classes[j];
      const keep=cls!==0&&(mask.exclusion[j]!==255||cls===EARTH_SURFACE.water||cls===EARTH_SURFACE.asphalt||cls===EARTH_SURFACE.concrete);
      ids[p]=keep?cls:0;
      pixels[p]=keep?(ink[cls]??ink[0])[blend[y*w+x]]:ink[0][0];
      if(partWet&&mask.wetShare){
        const share=mask.wetShare[j]||(cls===EARTH_SURFACE.water?170:0); // water the satellite alone knows: its cell is wet in the middle, more nobody has said
        if(share>10)pixels[p]=(pixels[p]&0xffffff|partWet[share])>>>0;
      }
    }
    b.texture.needsUpdate=true;b.classTexture.needsUpdate=true;
    this._packClassSlot(b,index,x0,y0,w,h);
  }

  dispose(){if(this.disposed)return;this.disposed=true;this.detail?.dispose();this.queue=[];this.pending=[];this.repaint.clear();for(const b of this.bands){b.texture.dispose();b.classTexture.dispose();}this.classAtlas.dispose();this.appearanceAtlas.dispose();releaseCinematicMaterials();clearEarthUniforms(this.appearanceAtlas);}
}
