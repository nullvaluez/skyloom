import { smoothBand } from './aircraft-effects.js';

// The same 160 vertices handle both spray and impact. Jets are born at
// fixed positions along the tail's track. A jet is five droplets, each
// with a slightly different launch vector and lifetime.
const FANS=32, DROPS=5, LIFE=.6;
export const SPRAY_POINTS=FANS*DROPS;

export class WaterSpray {
  constructor() {
    this.surface={};
    this.fans=Array.from({length:FANS},()=>({born:-Infinity}));
    this.lanes=[{side:-1},{side:1}];
    this.reset();
  }

  reset() {
    for (const fan of this.fans) fan.born=-Infinity;
    this.time=-1;
    this.next=0;
    for(const lane of this.lanes) {
      lane.active=false;
      lane.travel=0;
      lane.interval=lane.side<0 ? 1 : .54;
    }
  }

  launch(runtime,wake,side,x,z,dx,dz,born,wind,k) {
    const offset=side*wake.head.width*k;
    x-=dz*offset;
    z+=dx*offset;
    const surface=runtime.waterSurfaceAt?.(x,z,this.surface);
    if (!surface) return;
    const fan=this.fans[this.next];
    this.next=(this.next+1)%FANS;
    fan.x=x; fan.z=z; fan.y=wake.level+surface.height-(surface.swellHeight ?? 0); fan.born=born;
    fan.dx=dx; fan.dz=dz; fan.side=side;
    fan.seed=Math.sin(x*.71+z*.36);
    fan.energy=.42+.58*smoothBand(13,30,wind);
    fan.height=Math.max(0,Math.min(runtime.flight.agl*.55,1.35+wake.head.width*.055+surface.velocity*.15));
  }

  update(runtime,wake,positions,colors,emit) {
    const {head:p,time}=wake;
    if (time<this.time || this.owner!==wake) {
      this.reset();
      this.owner=wake;
    }
    const dt=time-this.time;
    const k=wake.scale;
    const anchor=runtime.origin.anchor;
    if (dt>0) {
      if (emit && wake.wet && !wake.dryTime && p.breaking>.5 && this.time>=0 && dt<=.1) {
        const vx=p.x-this.x, vz=p.z-this.z;
        const step=Math.hypot(vx,vz)/k;
        const spacing=Math.max(5,runtime.flight.speed*.056);
        for(const lane of this.lanes) {
          const wind=lane.side<0 ? p.left : p.right;
          lane.active=wind>(lane.active?13:15);
          if(!lane.active || step>100) {
            lane.travel=0;
            continue;
          }
          lane.travel+=step;
          if(step<.01 || lane.travel<spacing*lane.interval)continue;
          const dx=vx/(step*k), dz=vz/(step*k);
          const overshoot=Math.min(step,lane.travel-spacing*lane.interval);
          const tail=(runtime.flight.cfg.lengthM*.58+overshoot)*k;
          const x=p.x-dx*tail, z=p.z-dz*tail;
          const born=time-dt*overshoot/step;
          this.launch(runtime,wake,lane.side,x,z,dx,dz,born,wind,k);
          // Phase and emission density are separate on the two sides.
          lane.interval=1+.29*Math.sin(x*.173+z*.421+lane.side*7);
          lane.travel=overshoot;
        }
      } else {
        for(const lane of this.lanes) {
          lane.active=false;
          lane.travel=0;
        }
      }
      this.time=time; this.x=p.x; this.z=p.z;
    }

    let count=0;
    for (let i=0;i<FANS;i++) {
      const fan=this.fans[i], age=time-fan.born;
      if (age<0 || age>=LIFE) continue;
      const rise=1-Math.exp(-6.5*age);
      const fade=smoothBand(0,.046,age)*(1-smoothBand(.28,LIFE,age));
      for (let j=0;j<DROPS;j++) {
        const h=(j+2+fan.seed)/7;
        const lift=fan.height*fan.energy*(.38+.62*h)*rise-4.905*age*age;
        if (lift<=0) continue;
        const across=fan.side*(.35*fan.seed+rise*fan.energy*(1.1+2.7*h));
        const forward=(j-2)*(.56+.22*fan.seed)+rise*(2-h);
        positions[3*count]=fan.x-anchor.x+k*(fan.dx*forward-fan.dz*across);
        positions[3*count+1]=fan.y+lift;
        positions[3*count+2]=fan.z-anchor.z+k*(fan.dz*forward+fan.dx*across);
        colors[4*count+3]=.27*fade*fan.energy*smoothBand(0,.18,lift);
        count++;
      }
    }
    return count;
  }
}
