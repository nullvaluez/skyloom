import { guardIndex } from './toy-world/flash-guard';
import { Box3, Frustum, Matrix4, Vector2, Vector3 } from 'three';
import { getBend } from './toy-world/world-bend';
import { bendWorldBounds } from './bent-bounds';
import { cityThriftOn } from './city-thrift.js';
import { CITY_CHARACTER_ON } from './world-clarity.js';
import { visibleShadowReceivers, canCastIntoView } from './shadow-receivers.js';
import { ultraPaths } from './ultra-cpu.js';
import { registerRangeHooks } from './ultra-shadow-list.js';
import { markRejectedArchitecture } from './ultra-submission.js';

/** Spatial index ranges share the same vertex buffers. Splitting only
 * auxiliary indices lets cascades reject empty tile quadrants without adding
 * ordinary color draws or changing any triangle/normal/drape attribute. */
export function partitionArchitectureIndex(index, position, count, anchors) {
  if (!Number.isInteger(count) || !count) return { index, regions: [] };
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
  for(let i=0;i<count;i++){const v=index[i]*3;minX=Math.min(minX,position[v]);maxX=Math.max(maxX,position[v]);minZ=Math.min(minZ,position[v+2]);maxZ=Math.max(maxZ,position[v+2]);}
  const grid=4,sx=grid/Math.max(1,maxX-minX),sz=grid/Math.max(1,maxZ-minZ);
  const bucket=i=>{const a=index[i]*3,b=index[i+1]*3,c=index[i+2]*3;
    const x=Math.min(grid-1,Math.max(0,Math.floor(((position[a]+position[b]+position[c])/3-minX)*sx)));
    const z=Math.min(grid-1,Math.max(0,Math.floor(((position[a+2]+position[b+2]+position[c+2])/3-minZ)*sz)));
    return z*grid+x;
  };
  const counts=Array(grid*grid).fill(0);for(let i=0;i<count;i+=3)counts[bucket(i)]+=3;
  let offset=0;
  const regions=counts.map(n=>{const r={start:offset,count:n,bounds:new Box3(),anchors:anchors?new Box3():null};offset+=n;return r;});
  const write=regions.map(r=>r.start),result=new index.constructor(index.length);
  for(let i=0;i<count;i+=3){const b=bucket(i),box=regions[b].bounds;
    for(let j=0;j<3;j++){const v=index[i+j]*3;result[write[b]++]=index[i+j];
      box.min.x=Math.min(box.min.x,position[v]);box.max.x=Math.max(box.max.x,position[v]);
      box.min.y=Math.min(box.min.y,position[v+1]);box.max.y=Math.max(box.max.y,position[v+1]);
      box.min.z=Math.min(box.min.z,position[v+2]);box.max.z=Math.max(box.max.z,position[v+2]);
      if(anchors){const box=regions[b].anchors,a=index[i+j]*2;
        box.min.x=Math.min(box.min.x,anchors[a]);box.max.x=Math.max(box.max.x,anchors[a]);
        box.min.z=Math.min(box.min.z,anchors[a+1]);box.max.z=Math.max(box.max.z,anchors[a+1]);box.min.y=box.max.y=0;
      }
    }
  }
  result.set(index.subarray(count),count);
  return {index:result,regions:regions.filter(r=>r.count).map(r=>({...r,minY:r.bounds.min.y,maxY:r.bounds.max.y}))};
}

/** Contact repairs publish their largest displacement from the original
 * geometry. Padding each region by that displacement is conservative without
 * giving every low-rise block the height of the tile's tallest skyscraper. */
export function padArchitectureRegionHeights(geometry,down,up) {
  if (geometry.userData.architectureUnion) geometry.userData.architectureUnion.dirty = true;
  for(const region of geometry.userData.architectureRegions??[]){
    region.bounds.min.y=region.minY+Math.min(0,down);
    region.bounds.max.y=region.maxY+Math.max(0,up);
  }
}

/** A complete legacy redrape replaces the original height reference. */
export function refreshArchitectureRegionHeights(geometry) {
  if (geometry.userData.architectureUnion) geometry.userData.architectureUnion.dirty = true;
  const index=geometry.index?.array,position=geometry.attributes.position?.array;
  if(!index||!position)return;
  for(const region of geometry.userData.architectureRegions??[]){
    let min=Infinity,max=-Infinity;
    for(let i=region.start;i<region.start+region.count;i++){
      const y=position[index[i]*3+1];min=Math.min(min,y);max=Math.max(max,y);
    }
    region.minY=region.bounds.min.y=min;region.maxY=region.bounds.max.y=max;
  }
}

/** Preserve the solid/detail boundary through in-place degenerate removal.
 * No extra index allocation; both ranges retain the transferred buffer. */
export function guardArchitectureIndex(index, position, auxiliaryCount) {
  if (!Number.isInteger(auxiliaryCount) || auxiliaryCount < 0 || auxiliaryCount > index.length || auxiliaryCount % 3) {
    return { ...guardIndex(index, position), auxiliaryCount: null };
  }
  const body = guardIndex(index.subarray(0, auxiliaryCount), position);
  const detail = guardIndex(index.subarray(auxiliaryCount), position);
  index.set(detail.idx, body.idx.length);
  return { idx: index.subarray(0, body.idx.length + detail.idx.length),
    dropped: body.dropped + detail.dropped, auxiliaryCount: body.idx.length };
}

/**
 * SHIP PASS CITY (CT-2, CITY_RANGE): the lite LOD switch. While it is on the
 * colour pass draws the body range (walls and roof caps) of every chunk, as
 * the sub-pixel ledge rule below already does for a far chunk, without the
 * per-chunk pixel test. Only SatBuildingEngine writes it, and only from a
 * CITY_RANGE band, so with the flag off it is never set and the colour pass
 * below runs exactly as before.
 */
const lite = { on: false, mergeColor: false };
export function setArchitectureLite(on) {
  lite.on = !!on;
}
export function architectureLiteOn() {
  return lite.on;
}
/**
 * SHIP PASS CITY (CT-3, CITY_RANGE): on draw-bound devices (Medium and touch,
 * where the policy grants no long detailed band) the colour pass submits a
 * visible chunk's body as ONE draw instead of one draw per contiguous run of
 * visible 4x4 regions: a partly visible chunk cost up to eight submissions
 * (one per region row run). The shadow pass keeps its region split (it is
 * fill-bound, and phones cast no building shadows at Medium). Never set with
 * the flag off.
 */
export function setArchitectureMergeColor(on) {
  lite.mergeColor = !!on;
}
export function architectureMergeColorOn() {
  return lite.mergeColor;
}

/** The ordinary color pass keeps the complete mesh. Its shadow uses the
 * mapped body and roof, sharing positions/drape/bend and the same GPU index. */
export function installArchitectureShadowRange(mesh) {
  const geometry = mesh.geometry;
  const count = geometry.userData.auxiliaryIndexCount;
  if (!Number.isInteger(count)) return;
  geometry.computeBoundingBox();
  const bounds = new Box3(), anchorWorld = new Box3(), allAnchors = new Box3(), frustum = new Frustum(), projection = new Matrix4();
  for(const r of geometry.userData.architectureRegions??[])if(r.anchors)allAnchors.union(r.anchors);
  const eye = new Vector3(), size = new Vector2();
  const scale = new Vector3(), offset = new Vector3();
  const thrift = cityThriftOn();
  let receivers = null;
  let bend, diagonal;
  const beginPass = camera => {
    if (!camera) return;
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projection, camera.coordinateSystem, camera.reversedDepth);
    bend=getBend();
    const m=mesh.matrixWorld.elements;
    diagonal=m[0]>=0&&m[5]>=0&&m[10]>=0&&m[1]===0&&m[2]===0&&m[4]===0&&m[6]===0&&m[8]===0&&m[9]===0;
    if(diagonal){scale.set(m[0],m[5],m[10]);offset.set(m[12],m[13],m[14]);}
  };
  const worldBox=(target,local)=>{
    target.copy(local);
    if(diagonal){
      // City chunks translate with the floating origin and may carry a
      // positive true-scale transform. Two corners suffice on these axes.
      target.min.multiply(scale).add(offset);target.max.multiply(scale).add(offset);
    }else target.applyMatrix4(mesh.matrixWorld);
  };
  const inView = (camera, localBounds=geometry.boundingBox, anchorBounds=allAnchors) => {
    if (!camera) return true;
    worldBox(bounds,localBounds);
    if(anchorBounds&&!anchorBounds.isEmpty()){
      worldBox(anchorWorld,anchorBounds);
      bendWorldBounds(bounds,anchorWorld,bend);
    }else bounds.min.y -= mesh.userData.bendMarginM || 0;
    return frustum.intersectsBox(bounds) && (!receivers || canCastIntoView(bounds, receivers));
  };
  const drawRegions = (renderer, scene, camera, material, regions, colorPass, trimCount = 0) => {
    let drawStart=0,drawCount=0;
    let initialized=false;
    // Visible trim occupies a single contiguous tail. Treat it as one
    // additional range, so a single close ledge no longer forces the entire
    // city tile behind the eye through the vertex shader.
    const length = regions.length + (trimCount > 0 ? 1 : 0);
    for (let i=0; i<length; i++) {
      const region = regions[i];
      // The drape owner updates these bounds with the position buffer.
      if(region&&!inView(camera,region.bounds,region.anchors))continue;
      const at = region ? region.start : count;
      if(drawCount&&at!==drawStart+drawCount){
        if(colorPass&&!initialized){
          mesh.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld);
          mesh.normalMatrix.getNormalMatrix(mesh.modelViewMatrix);
          material.onBeforeRender(renderer,scene,camera,geometry,mesh,null);
          initialized=true;
        }
        geometry.setDrawRange(drawStart,drawCount);
        renderer.renderBufferDirect(camera,scene,geometry,material,mesh,null);
        drawCount=0;
      }
      if(!drawCount)drawStart=at;
      drawCount+=region ? region.count : trimCount;
    }
    // Three always calls renderBufferDirect after the hook. Let it submit
    // the final run: r185 still binds uniforms/attributes and calls
    // drawElements when handed a zero-length range.
    geometry.setDrawRange(drawStart,drawCount);
  };
  // CITY_THRIFT (flag-on only): the union of the live region boxes/anchors.
  const union = thrift ? (geometry.userData.architectureUnion = { bounds: new Box3(), anchors: new Box3(), dirty: true, anchored: true }) : null;
  const shadowUnionInView = (camera, regions) => {
    if (union.dirty || union.regions !== regions) {
      union.bounds.makeEmpty(); union.anchors.makeEmpty();
      union.regions = regions; union.anchored = true;
      for (const region of regions) {
        union.bounds.union(region.bounds);
        if (region.anchors) union.anchors.union(region.anchors); else union.anchored = false;
      }
      union.dirty = false;
    }
    return union.bounds.isEmpty() || inView(camera, union.bounds, union.anchored ? union.anchors : null);
  };
  let start=0,length=Infinity,prepared=false,preparedStart=0,preparedLength=0;
  const clearRejection=()=>{
    if(ultraPaths.city && prepared && preparedLength===0) markRejectedArchitecture(mesh,null);
  };
  const beginRange=()=>{
    clearRejection();
    // A driver/material error can interrupt Three between its before/after
    // callbacks. Recover the prior selection unless an owner has changed it.
    if(prepared&&geometry.drawRange.start===preparedStart&&geometry.drawRange.count===preparedLength)geometry.setDrawRange(start,length);
    prepared=false;start=geometry.drawRange.start;length=geometry.drawRange.count;
  };
  const preparedRange=()=>{
    prepared=true;preparedStart=geometry.drawRange.start;preparedLength=geometry.drawRange.count;
    if(ultraPaths.city && preparedLength===0) markRejectedArchitecture(mesh,geometry);
  };
  const restoreRange=()=>{clearRejection();geometry.setDrawRange(start,length);prepared=false;};
  mesh.onBeforeShadow = (renderer, _object, camera, shadowCamera, _geometry, material) => {
    beginRange();
    beginPass(shadowCamera);
    receivers = thrift && !shadowCamera?.userData?.keeps ? visibleShadowReceivers(camera, shadowCamera, renderer?.info?.render?.frame, shadowCamera?.userData?.cityShadowMapSize?.x) : null;
    // Tile spheres admit whole neighbouring city tiles into every cascade.
    // This conservative box only rejects geometry outside the real frustum.
    const regions=geometry.userData.architectureRegions;
    if(renderer&&shadowCamera&&regions?.length&&thrift&&!shadowUnionInView(shadowCamera,regions)){
      // CITY_THRIFT: one test on the union of the region boxes (bendWorldBounds
      // only grows with its anchor box) rejects a sphere-admitted tile that no
      // region reaches, before the per-region walk. Same casters, fewer tests.
      geometry.setDrawRange(0,0);
    }else if(renderer&&shadowCamera&&regions?.length){
      // Adjacent visible regions form one draw. A fully visible tile costs
      // exactly one submission, while partial cascades keep only their rows.
      try{drawRegions(renderer,null,shadowCamera,material,regions,false);}
      catch(error){restoreRange();throw error;}
    }else geometry.setDrawRange(0, inView(shadowCamera) ? count : 0);
    preparedRange();
  };
  mesh.onAfterShadow = restoreRange;
  registerRangeHooks(mesh);
  let trimVisible = true;
  mesh.onBeforeRender = (renderer, scene, camera, _geometry, material) => {
    receivers = null;
    beginRange();
    beginPass(camera);
    if (!inView(camera)) geometry.setDrawRange(0, 0);
    else if(lite.on&&length>count){trimVisible=false;geometry.setDrawRange(0,count);} // SHIP PASS CITY (CT-2)
    else if(renderer&&camera.isPerspectiveCamera&&length>count){
      camera.getWorldPosition(eye);renderer.getDrawingBufferSize(size);
      const distance=Math.max(1,bounds.distanceToPoint(eye));
      // The widest ledge is 0.5 m. Retire it only below a pixel; metre-scale
      // roof forms stay in the body range. Hysteresis prevents boundary chatter.
      const pixels=.5*size.y/(2*Math.tan(camera.fov*Math.PI/360)*distance);
      if(pixels<1.)trimVisible=false;else if(pixels>1.5)trimVisible=true;
      if(!trimVisible)geometry.setDrawRange(0,count);
    }
    const regions=geometry.userData.architectureRegions;
    // A visible roof or ledge must not submit every body behind the eye.
    // The trim tail stays whole. Both paths use the same bent region boxes.
    const trim = (CITY_CHARACTER_ON || ultraPaths.city) && geometry.drawRange.start===0 && geometry.drawRange.count>count && geometry.index
      ? Math.max(0,Math.min(geometry.index.count,geometry.drawRange.count)-count) : 0;
    if(!lite.mergeColor&&(geometry.drawRange.count===count||trim>0)&&regions?.length&&renderer?.renderBufferDirect&&material===mesh.material&&!material.transparent){
      try{drawRegions(renderer,scene,camera,material,regions,true,trim);}
      catch(error){restoreRange();throw error;}
    }
    preparedRange();
  };
  mesh.onAfterRender = restoreRange;
}
