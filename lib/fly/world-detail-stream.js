import { Vector2, Vector4 } from 'three';
import { DETAIL_GRID as GRID, DETAIL_X, PAGE_PX as PX, WORLD_M, detailWindow, detailZoom, mod } from './world-detail.js';
import { DETAIL_REVISION } from './world-detail-page.mjs';
import { sceneryDepth } from './world-clarity.js';

export const DETAIL_UNIFORMS = {
  uSurfaceFocus: { value: new Vector2() }, // aircraft relative to the render origin (map metres)
  uDetailGrid: { value: new Vector4() }, // west, north relative to world origin, span, gain
  uDetailSlots: { value: new Vector4() }, // slot offset, metres per texel, level
  uDetailBorn: { value: new Float32Array(GRID*GRID).fill(1e8) },
};
const compact = GRID < 8;
const cap = compact ? 1 : 3;
const smooth = t => t*t*(3-2*t);

// The caller owns the texture and the vector worker. Pages only publish on
// the frame thread and share the surface engine's subrectangle upload path.
export class WorldDetailStream {
  constructor(api, read, publish, uniforms=DETAIL_UNIFORMS) {
    this.api=api; this.read=read; this.publish=publish; this.u=uniforms;
    this.slots=Array(GRID*GRID); this.pending=[]; this.queue=[];
    this.active=0; this.last=-Infinity; this.gain=0; this.nextRequest=0;
    this.stats={ grid:GRID, requests:0, stale:0, failures:0, missingPhoto:0, uploads:0,
      ready:0, roads:0, buildings:0, peakPending:0, maxUploadsPerFrame:1, bytesPerUpload:PX*PX*4 };
    uniforms.uDetailBorn.value.fill(1e8);
    uniforms.uDetailGrid.value.set(0,0,0,0);
  }

  select(x,z,dx,dz,dy,zoom,now) {
    const view = detailWindow(x,z,dx,dz,dy,zoom,GRID);
    this.view=view;
    this.u.uDetailSlots.value.set(mod(view.west,GRID),mod(view.north,GRID),view.span/PX,zoom);
    const keep = new Set();
    this.queue.length=0;
    for (const c of view.cells) {
      let slot=this.slots[c.index];
      if (slot?.key!==c.key) {
        slot=this.slots[c.index]={...c,state:'idle',retry:0};
        this.u.uDetailBorn.value[c.index]=1e8;
      }
      keep.add(slot);
      if (slot.state==='idle' && now>=slot.retry) this.queue.push(slot);
    }
    for (let i=0;i<this.slots.length;i++) if (!keep.has(this.slots[i])) {
      this.slots[i]=null; this.u.uDetailBorn.value[i]=1e8;
    }
    this.pending=this.pending.filter(item=>keep.has(item.slot));
  }

  async load(slot,source) {
    this.active++; this.stats.requests++; slot.state='loading';
    const current=()=>!this.disposed && this.slots[slot.index]===slot;
    try {
      const url=source.getUrl(slot.x,slot.y,slot.z);
      const blob=url && !url.startsWith('data:') ? await this.read(url).catch(()=>null) : null;
      if (!current()) { this.stats.stale++; return; }
      const page=await this.api.detailPage(slot.x,slot.y,slot.z,blob,!!sceneryDepth?.streets);
      if (!current()) { this.stats.stale++; return; }
      if (page?.revision!==DETAIL_REVISION || page.pixels?.length!==PX*PX*4) throw Error('Invalid land detail page');
      this.pending.push({slot,page});
      this.stats.peakPending=Math.max(this.stats.peakPending,this.pending.length);
    } catch (error) {
      if (current()) {
        slot.state='idle'; slot.retry=performance.now()/1000+15;
        this.stats.failures++; this.stats.lastError=String(error?.message??error).slice(0,160);
      }
    } finally { this.active--; }
  }

  commit(now) {
    const entry=this.pending.shift();
    if (!entry) return;
    const {slot,page}=entry;
    if (this.disposed || this.slots[slot.index]!==slot) { this.stats.stale++; return; }
    this.publish(DETAIL_X+(slot.index%GRID)*PX, Math.floor(slot.index/GRID)*PX,PX,page.pixels);
    slot.state='ready'; slot.roads=page.roads; slot.buildings=page.buildings;
    if (!page.photo) this.stats.missingPhoto++;
    this.u.uDetailBorn.value[slot.index]=now;
    this.stats.uploads++;
  }

  update(runtime,now,k,allowUpload) {
    const camera=runtime.camera, anchor=runtime.origin?.anchor, source=runtime.engine?.imagerySource;
    if (this.disposed || !camera || !anchor || !source?.getUrl) return;
    const x=camera.position.x+anchor.x,z=camera.position.z+anchor.z;
    const height=Math.max(0,camera.position.y-(runtime.groundElevVis??runtime.flight.groundElev??0));
    const day=runtime.sun?.sinEl??1;
    const target=detailZoom(height,k,this.zoom,compact);
    const useful=height<3600 && day>-.14;
    const dt=Math.min(.1,Math.max(0,now-(this.clock??now))); this.clock=now;
    if (!this.zoom || (target!==this.zoom && this.gain===0)) { this.zoom=target; this.last=-Infinity; }
    this.gain=Math.min(1,Math.max(0,this.gain+dt*(useful && target===this.zoom ? 1.6 : -2.5)));
    const grid=this.u.uDetailGrid.value;
    if (!useful && this.gain===0) { grid.w=0; return; }
    if (now-this.last>.18 || !this.view || Math.abs(x-this.lastX)+Math.abs(z-this.lastZ)>this.view.span) {
      const e=camera.matrixWorld.elements;
      this.select(x,z,-e[8],-e[10],-e[9],this.zoom,now);
      this.last=now; this.lastX=x; this.lastZ=z;
      let ready=0,roads=0,buildings=0;
      for (const s of this.slots) if (s?.state==='ready') { ready++; roads+=s.roads; buildings+=s.buildings; }
      Object.assign(this.stats,{ready,roads,buildings,zoom:this.zoom,active:this.active,queued:this.queue.length});
    }
    const v=this.view;
    grid.set(v.west*v.span-WORLD_M/2-anchor.x,v.north*v.span-WORLD_M/2-anchor.z,v.span,smooth(this.gain));
    this.u.uDetailSlots.value.z=v.span/(k*PX);
    if (allowUpload) this.commit(now);
    // Give the camera's base imagery and surface masks first use of the
    // network. The bytes of a completed page have a separate hard ceiling.
    if (!useful || !this.queue.length || now<this.nextRequest || this.active+this.pending.length>=cap ||
        (runtime.engine.downloading??0)>12) return;
    this.nextRequest=now+(compact ? .14 : .038);
    this.load(this.queue.shift(),source);
  }

  suspend() {
    this.u.uDetailGrid.value.w=0;
    this.last=-Infinity;
    this.gain=0;
  }

  dispose() {
    this.disposed=true; this.slots.length=this.queue.length=this.pending.length=0;
    this.u.uDetailGrid.value.set(0,0,0,0);
    this.u.uDetailBorn.value.fill(1e8);
  }
}
