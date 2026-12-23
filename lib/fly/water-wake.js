import { cameraModelSize } from './camera-framing.js';
import { renderView } from './render-view.js';
import { VAPOR_FX_CFG, loadFactor, isaAir } from './vapor-fx.js';
import { smoothBand } from './aircraft-effects.js';

const STEP = .25, RANGE = 500;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

// An approximate surface wind, in m/s, not a force on the aircraft. Lift
// circulation falls with speed. Body/engine wash instead grows with speed.
// Sample each vortex above its image in the surface, including cancellation
// by the opposite vortex. Tip heights follow the drawn, banked wing.
export function waterSource(out, f, pose, span, height, rho) {
  const v = f.speed, length = f.cfg.lengthM || span;
  const bank = pose.bank, pitch = pose.pitch;
  const separation = Math.PI * span / 4;
  const half = separation * .5;
  const roll = Math.cos(bank), tilt = Math.sin(bank)*Math.cos(pitch);
  const offset = half * Math.abs(roll);
  const drop = half * tilt * (roll<0 ? -1 : 1);
  const core = Math.max(1.5, .05 * span);
  const left = Math.max(core, height + drop), right = Math.max(core, height - drop);
  const load = clamp(loadFactor(f), 0, 9);
  const mass = 1000 * (VAPOR_FX_CFG.massT[f.cfg.aircraftId] ?? 18);
  const gamma = load * mass * 9.80665 / (rho * Math.max(15, v) * separation);
  const distance2 = 4 * offset * offset;
  const wash = f.cfg.unpowered ? 0 : .875 * v * Math.sqrt(.0015 * length * span) / Math.max(core,height);
  const gain = smoothBand(8, 22, v * Math.abs(Math.cos(pitch))) * (1 - smoothBand(40, 65, height));
  const liftL = gamma / Math.PI * Math.max(0, 1/left - right/(distance2 + right*right));
  const liftR = gamma / Math.PI * Math.max(0, 1/right - left/(distance2 + left*left));
  // Circulation sees the full lift vector. The surface receives its
  // vertical component, including pull-up and acceleration along the path.
  const path=pose.path ?? pitch;
  const vertical=v*(f.pitchRate ?? 0)*Math.cos(path)+(f.airspeedRate ?? 0)*Math.sin(path);
  out.load=mass*clamp(9.80665+vertical,0,9*9.80665)*gain;
  // Preserve the sign through knife-edge and inverted flight. Positive
  // tilt lowers the starboard tip for an upright right bank.
  out.span=span;
  out.arm=.5*span*roll;
  out.tilt=.5*span*tilt;
  out.clearance=Math.max(core,height);
  out.left = surfaceWind(liftL + wash, gain);
  out.right = surfaceWind(liftR + wash, gain);
  // The projected lift sources narrow in a bank, but their footprint on
  // the surface also spreads on the way down. Keep the two fronts distinct.
  out.width = Math.max(.35 * span, offset);
  out.band = Math.max(.34*out.width, .4*height);
  out.spread = Math.min(3, gamma / (2 * Math.PI * separation));
  out.breaking = smoothBand(1500, 4000, mass);
  return out;
}

function surfaceWind(wind, gain) {
  return Math.min(30, wind) * gain * smoothBand(1.5, 3, wind);
}

function station() {
  return { x:0, z:0, time:0, width:0, spread:0, left:0, right:0, band:0, breaking:0, load:0, span:0, arm:0, tilt:0, clearance:0 };
}

// Fixed-time deposits in absolute map coordinates. Only the small uniform
// window is expressed relative to the current floating origin. The live head
// follows renderView, which can lag the collision hull by a fixed step.
export class WaterWake {
  constructor(uniforms, count) {
    this.u = uniforms;
    this.path = Array.from({length:count+1}, (_,i) => uniforms['uWashPath'+i].value);
    this.power = Array.from({length:count+1}, (_,i) => uniforms['uWashPower'+i].value);
    this.points = Array.from({length:count}, station);
    this.life = STEP * (count - 1);
    this.head = station();
    this.source = station();
    this.clear();
  }

  clear() {
    this.time = 0;
    this.next = 0;
    this.count = 0;
    this.wet = false;
    this.level = null;
    this.dryTime = 0;
    this.outliers = 0;
    this.head.left = this.head.right = 0;
    this.u.uWashBounds.value.set(0,0,0,0);
    this.u.uWashImpact.value.w = 0;
  }

  deposit(p) {
    const slot = this.points[this.points.length-1];
    for (let i=this.points.length-1; i>0; --i) this.points[i]=this.points[i-1];
    this.points[0] = Object.assign(slot,p);
    this.count = Math.min(this.points.length, this.count+1);
  }

  update(runtime, state, wet, k) {
    this.scale=k;
    const f = runtime.flight, pose = renderView(f), {x,y,z} = pose.pos;
    const dt = runtime.waterDelta ?? 0;
    const anchor = runtime.origin.anchor, crash = runtime.crash;
    const hit = runtime.waterStrike;
    const striking = crash?.state === 'tumbling' && crash.kind === 'water' && hit?.epoch === state.warpEpoch;
    if (this.flight !== f || this.cfg !== f.cfg || this.epoch !== state.warpEpoch ||
        this.crashEpoch !== state.crashEpoch || (this.count && Math.hypot(this.lastX-x,this.lastZ-z) > 150*k)) {
      this.clear();
      this.flight = f; this.cfg = f.cfg;
      this.epoch = state.warpEpoch; this.crashEpoch = state.crashEpoch;
    }
    this.lastX=x; this.lastZ=z;
    if (state.screen !== 'flight' || state.mapStyle !== 'satellite' || state.qualityTier === 'low' ||
        !Number.isFinite(x+y+z+f.speed+pose.bank+pose.pitch+k)) {
      this.clear();
      return false;
    }
    const impact = this.u.uWashImpact.value;
    impact.w = 0;
    if (striking) {
      const t = crash.t, dx = Math.sin(hit.heading), dz = -Math.cos(hit.heading);
      const carry = Math.min(40, hit.speed*.22) * (1-Math.exp(-t*2))*.5;
      impact.set(hit.x-anchor.x+dx*carry*k, hit.z-anchor.z+dz*carry*k, t, 1/k);
      this.u.uWashAxis.value.set(dx,dz,Math.min(1.5,Math.sqrt(hit.length/20)),clamp(Math.sqrt(hit.speed/180),.45,1.4));
    }
    if (dt > 0) {
      this.time += dt;
      const airborne = !f.operations?.grounded && (!crash || crash.state === 'idle');
      if (wet !== true) {
        if (!this.dryTime) {
          this.gapX=x; this.gapZ=z; this.gapStart=this.time;
        }
        this.dryTime += dt;
        // Hold the head on its last known wet point through a brief hole.
        // Never deposit a sample on dry ground, even if the gap is short.
        if (this.dryTime >= .1 || !airborne) this.level = null;
      } else {
        this.dryTime = 0;
        const sample = runtime.waterLevel;
        if (Number.isFinite(sample)) this.sampleLevel(sample,dt);
      }
      const active = airborne && wet === true && this.level !== null && y-this.level < 65 && f.speed > 8;
      if (active) {
        const span = clamp(cameraModelSize(f)?.width || .72 * (f.cfg.lengthM || 15), 5, 80);
        waterSource(this.source,f,pose,span,Math.max(0,y-this.level),this.rho);
      }
      const on = active && (this.source.left + this.source.right > .01 ||
        (this.source.load>0 && this.source.clearance<30));
      if (on || (this.wet && (wet === true || this.dryTime >= .1 || !airborne))) {
        this.advance(x,z,on,dt);
        this.wet = on;
      }
    }
    while (this.count && this.time-this.points[this.count-1].time > this.life+STEP) this.count--;
    return this.publish(anchor,k) || striking;
  }

  sampleLevel(sample,dt) {
    if (this.level !== null) {
      const error=sample-this.level;
      if (Math.abs(error)<=3) {
        this.outliers=0;
        this.level+=clamp(error,-6*dt,6*dt);
        return;
      }
      if (++this.outliers<3) return;
    }
    this.level=sample;
    this.rho=isaAir(sample).rho;
    this.outliers=0;
  }

  advance(x,z,on,dt) {
    const p=this.head, q=this.source;
    if (!this.wet) {
      Object.assign(p,q);
      p.x=x; p.z=z; p.time=this.time; p.left=p.right=0;
      this.deposit(p);
      this.next=this.time+STEP;
      return;
    }
    if (!on) {
      // A zero end on each side of a dry or unclassified gap prevents
      // interpolation across it. Already deposited water continues to age.
      this.deposit(p);
      p.left=p.right=0;
      p.time=this.dryTime ? this.gapStart : this.time;
      p.x=this.dryTime ? this.gapX : x;
      p.z=this.dryTime ? this.gapZ : z;
      this.deposit(p);
      return;
    }
    const blend=1-Math.exp(-dt/.09);
    const left=p.left+(q.left-p.left)*blend, right=p.right+(q.right-p.right)*blend;
    if (this.time+1e-8 >= this.next) {
      const t=clamp((this.next-p.time)/(this.time-p.time),0,1);
      p.x+=(x-p.x)*t; p.z+=(z-p.z)*t; p.time=this.next;
      p.width+=(q.width-p.width)*t; p.spread+=(q.spread-p.spread)*t;
      p.band+=(q.band-p.band)*t;
      p.left+=(left-p.left)*t; p.right+=(right-p.right)*t;
      this.deposit(p);
      this.next+=STEP;
    }
    Object.assign(p,q);
    p.x=x; p.z=z; p.time=this.time; p.left=left; p.right=right;
  }

  publish(anchor,k) {
    const bounds=this.u.uWashBounds.value;
    if (!this.count) { bounds.w=0; return false; }
    const head=this.head;
    let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity,margin=0;
    let segments=0;
    for (let i=0;i<=this.count;i++) {
      const p=i===0 ? head : this.points[i-1];
      const age=this.time-p.time;
      const x=(p.x-head.x)/k, z=(p.z-head.z)/k;
      const width=p.width+p.spread*age;
      const fade=(1-smoothBand(this.life*.37,this.life,age))*(1-smoothBand(360,RANGE,Math.hypot(x,z)));
      this.path[i].set(x,z,age,width);
      this.power[i].set(p.left*fade,p.right*fade,p.band,p.breaking);
      minX=Math.min(minX,x); maxX=Math.max(maxX,x);
      minZ=Math.min(minZ,z); maxZ=Math.max(maxZ,z);
      margin=Math.max(margin,width+2*p.band+5);
      segments=i;
      if (i>0 && fade===0) break;
    }
    bounds.set(head.x-anchor.x,head.z-anchor.z,1/k,segments);
    this.u.uWashBox.value.set(minX-margin,minZ-margin,maxX+margin,maxZ+margin);
    return true;
  }
}
