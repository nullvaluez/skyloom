// Linear free surface in metres. The potential gradient is horizontal
// velocity. Gravity accelerates flow down a surface gradient and divergence
// changes height. This near field represents long waves at one effective
// depth, not ocean bathymetry. The open sea has its own dispersive spectrum.
export const GRID_SIZE = 96;
export const WATER_STEP = 1/60;
const N=GRID_SIZE, DT=WATER_STEP, G=9.81, DEPTH=2.5;
// Keep physical metres in the solver. For flybys only, magnify both
// height and slope consistently when displaying millimetre-scale motion.
const FLYBY_GAIN=8;
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));

// Gauss-Chebyshev quadrature of the elliptical lift distribution.
const STATIONS=Array.from({length:12},(_,i)=>{
  const theta=(i+1)*Math.PI/13;
  return {offset:Math.cos(theta),weight:2/13*Math.sin(theta)**2};
});
const HALF=80;
function ramp(t) {
  const u=clamp(.5+.5*t,0,1);
  return u*u*(3-2*u);
}

// A dry neighbour blocks flow. Treating its zero potential as water
// would create a pressure cliff and a false trough alongside every pier.
function laplacian(p,wet,i){
  if (wet[i]===1) return p[i-1]+p[i+1]+p[i-N]+p[i+N]-4*p[i];
  const c=p[i];
  return (wet[i-1]?p[i-1]-c:0)+(wet[i+1]?p[i+1]-c:0)+
         (wet[i-N]?p[i-N]-c:0)+(wet[i+N]?p[i+N]-c:0);
}

// Translate an overlapping window in place. Any uncovered strips are
// explicitly cleared; water never wraps from one edge to the other.
function shift(a,dx,dz,fill=0){
  const offset=dz*N+dx;
  if(offset>0)a.copyWithin(0,offset);
  else if(offset<0)a.copyWithin(-offset,0);
  if(dz>0)a.fill(fill,(N-dz)*N);
  if(dz<0)a.fill(fill,0,-dz*N);
  if(dx)for(let row=0;row<N*N;row+=N)
    if(dx>0)a.fill(fill,row+N-dx,row+N);
    else a.fill(fill,row,row-dx);
}

export class WaterGrid {
  constructor() {
    this.profile=new Float64Array(2*HALF+1);
    this.height=new Float32Array(N*N);
    this.phi=new Float32Array(N*N);
    this.wet=new Float32Array(N*N);
    this.absorb=new Float32Array(N*N);
    for(let z=0;z<N;z++) for(let x=0;x<N;x++) {
      const edge=Math.min(x,z,N-1-x,N-1-z);
      this.absorb[z*N+x]=edge===0?0:.994-.2*Math.max(0,1-edge/9)**2;
    }
    this.reset();
  }

  reset(){
    this.active=false;
    this.wasWet=false;
    this.left=0; this.remainder=0;
    this.hit=null;
  }

  // XZ are absolute Mercator coordinates. Freeze the scale for this small
  // patch so a camera rebase or a change of latitude cannot advect water.
  move(x,z,cell,k,waterAt) {
    if(this.cell!==cell)this.active=false;
    if(!this.active) {
      this.cell=cell; this.scale=cell*k;
    }
    const dx=Math.round((x-this.x)/this.scale)-N/2;
    const dz=Math.round((z-this.z)/this.scale)-N/2;
    if(!this.active || Math.abs(dx)>=N || Math.abs(dz)>=N) {
      this.height.fill(0); this.phi.fill(0);
      this.x=x-N/2*this.scale; this.z=z-N/2*this.scale;
      this.active=true;
      this.classify(waterAt,0,N,0,N);
    } else if(Math.abs(dx)>=3 || Math.abs(dz)>=3) {
      this.x+=dx*this.scale; this.z+=dz*this.scale;
      shift(this.height,dx,dz); shift(this.phi,dx,dz);
      shift(this.wet,dx,dz,1);
      if(dx)this.classify(waterAt,dx>0?N-dx:0,dx>0?N:-dx,0,N);
      if(dz)this.classify(waterAt,0,N,dz>0?N-dz:0,dz>0?N:-dz);
    } else return false;
    return true;
  }

  classify(waterAt,x0,x1,z0,z1) {
    if (x0===0 && z0===0 && x1===N && z1===N) this.open=true;
    for(let j=z0;j<z1;j++)for(let i=x0;i<x1;i++){
      const index=j*N+i;
      const wet=waterAt(this.x+i*this.scale,this.z+j*this.scale)===true;
      this.wet[index]=wet?1:0;
      if(!wet){
        this.open=false;
        this.height[index]=this.phi[index]=0;
      }
    }
    if (this.open) return;
    // Absorb waves on the wet side of the shore. Reconsider the newly
    // exposed strips and their neighbours.
    for(let j=Math.max(0,z0-4);j<Math.min(N,z1+4);j++)for(let i=Math.max(0,x0-4);i<Math.min(N,x1+4);i++){
      const n=j*N+i;
      if(!this.wet[n])continue;
      for(let r=1;r<=4;r++){
        if ((i>=r && !this.wet[n-r]) || (i+r<N && !this.wet[n+r]) ||
            (j>=r && !this.wet[n-r*N]) || (j+r<N && !this.wet[n+r*N])) {
          this.wet[n]=1-.018*(5-r)**2;
          break;
        }
      }
    }
  }

  // A moving line of lift produces one continuous cross-section. Accumulate
  // the potential (its curvature drives height), then subtract the cubic
  // Hermite interpolant of the boundary values and slopes. Both go to zero
  // at the edge, avoiding artificial waves where the footprint ends.
  pressureProfile(p,radius){
    if (radius===this.radius && p.arm===this.arm && p.tilt===this.tilt && p.clearance===this.clearance) return;
    this.radius=radius;
    this.arm=p.arm;
    this.tilt=p.tilt;
    this.clearance=p.clearance;
    const a=this.profile;
    a.fill(0);
    let left=0,right=0;
    for(const {offset,weight} of STATIONS){
      const y=p.arm*offset;
      const h2=Math.max(1.5,p.clearance-p.tilt*offset)**2;
      const lo=-radius-y,hi=radius-y;
      left-=2*weight*lo/(lo*lo+h2);
      right-=2*weight*hi/(hi*hi+h2);
      for(let i=0;i<=2*HALF;i++){
        const r=(i-HALF)*radius/HALF-y;
        a[i]-=weight*Math.log(r*r+h2);
      }
    }
    const start=a[0],end=a[2*HALF];
    for(let i=0;i<=2*HALF;i++){
      const t=i/(2*HALF);
      a[i]-=start+(end-start)*t*t*(3-2*t)+2*radius*t*(1-t)*((1-t)*left-t*right);
    }
  }

  force(x0,z0,x1,z1,p){
    const dx=(x1-x0)/this.scale, dz=(z1-z0)/this.scale;
    const distance=Math.hypot(dx,dz);
    if(distance<.001)return;
    const ux=dx/distance, uz=dz/distance;
    const cx=(x0-this.x)/this.scale, cz=(z0-this.z)/this.scale;
    const radius=Math.min(40,Math.max(1.25*p.span,3*p.clearance)/this.cell);
    this.pressureProfile(p,radius*this.cell);
    const tail=Math.max(2,1.6*distance,p.clearance/this.cell);
    const rx=Math.abs(ux)*tail+Math.abs(uz)*radius;
    const rz=Math.abs(uz)*tail+Math.abs(ux)*radius;
    const ix0=Math.max(1,Math.floor(cx+Math.min(0,dx)-rx));
    const ix1=Math.min(N-2,Math.ceil(cx+Math.max(0,dx)+rx));
    const iz0=Math.max(1,Math.floor(cz+Math.min(0,dz)-rz));
    const iz1=Math.min(N-2,Math.ceil(cz+Math.max(0,dz)+rz));
    // An integrated impulse scales with transit time. The calibration
    // compensates damping over the first 0.4 s of this shallow layer.
    const speed=distance*this.cell/DT;
    const impulse=1.25*p.load/(2*Math.PI*1000*DEPTH*Math.max(8,speed));
    const a=this.profile;
    for(let j=iz0;j<=iz1;j++)for(let i=ix0;i<=ix1;i++){
      const index=j*N+i;
      if(!this.wet[index])continue;
      const along=(i-cx)*ux+(j-cz)*uz;
      if(along<=-tail || along>=distance+tail)continue;
      const across=((j-cz)*ux-(i-cx)*uz)*HALF/radius+HALF;
      if(across<0 || across>=2*HALF)continue;
      const k=Math.floor(across);
      const w=ramp(along/tail)-ramp((along-distance)/tail);
      this.phi[index]-=impulse*w*(a[k]+(a[k+1]-a[k])*(across-k));
    }
  }

  // The depression and rim exchange equal volumes, including when a
  // shoreline clips one side. The velocity field then carries the wave.
  strike(hit) {
    const cx=(hit.x-this.x)/this.scale, cz=(hit.z-this.z)/this.scale;
    const dx=Math.sin(hit.heading),dz=-Math.cos(hit.heading);
    const radius=clamp(hit.length*.2,3,9)/this.cell;
    const depth=clamp(hit.speed*.003,.15,.85);
    let trough=0,rim=0;
    for(let pass=0;pass<2;pass++){
      for(let j=Math.max(1,Math.floor(cz-4*radius));j<=Math.min(N-2,cz+4*radius);j++){
        for(let i=Math.max(1,Math.floor(cx-4*radius));i<=Math.min(N-2,cx+4*radius);i++){
          const index=j*N+i;
          if(!this.wet[index])continue;
          const u=((i-cx)*dx+(j-cz)*dz)*.57, v=(i-cx)*dz-(j-cz)*dx;
          const d=Math.sqrt(u*u+v*v)/radius;
          const a=Math.max(0,1-d*d), b=Math.max(0,1-((d-1.26)*2)**2);
          if(!pass){trough+=a; rim+=b;}
          else {
            this.height[index]+=depth*(b*trough/rim-a);
          }
        }
      }
      if(rim<1 || trough<1 || trough>rim*3)return;
    }
  }

  step(){
    const h=this.height,p=this.phi,wet=this.wet,damp=this.absorb;
    const scale=DEPTH*DT/(this.cell*this.cell);
    // Symplectic Euler. Courant number <= 0.07 at the finest spacing.
    // A fully wet patch needs no shoreline lookups in the inner loops.
    if (this.open) {
      for(let i=N;i<N*N-N;i++){
        h[i]=(h[i]-scale*(p[i-1]+p[i+1]+p[i-N]+p[i+N]-4*p[i]))*damp[i];
      }
      for(let i=0;i<N*N;i++) p[i]=(p[i]-G*DT*h[i])*damp[i];
      return;
    }
    // Dissipate wave height near land without damping potential across
    // a fractional mask. Only wet neighbours exchange water.
    for(let i=N;i<N*N-N;i++){
      const d=damp[i]*wet[i];
      h[i]=d ? (h[i]-scale*laplacian(p,wet,i))*d : 0;
    }
    for(let i=0;i<N*N;i++){
      p[i]=wet[i] ? (p[i]-G*DT*h[i])*damp[i] : 0;
    }
  }

  update(runtime,wake,k,enabled){
    const dt=runtime.waterDelta, p=wake.head;
    const hit=runtime.crash?.kind==='water' && runtime.crash.state==='tumbling' ? runtime.waterStrike : null;
    if (!enabled || wake.time<this.time || this.owner!==wake) {
      this.reset(); this.owner=wake;
    }
    this.time=wake.time;
    if(!enabled)return false;
    if(!dt)return false;
    const emitting=wake.wet && !wake.dryTime && p.load>0 && p.clearance<30;
    if(!emitting && !hit && this.left<=0) { this.reset(); return false; }
    if(!this.active) {
      this.prevX=p.x; this.prevZ=p.z;
      this.lastX=p.x; this.lastZ=p.z;
      this.dirX=0; this.dirZ=0;
    }
    if(emitting) {
      const dx=p.x-this.lastX,dz=p.z-this.lastZ, distance=Math.hypot(dx,dz);
      if(distance>.01){this.dirX=dx/distance; this.dirZ=dz/distance;}
      this.left=2;
    }
    this.left-=dt;
    const cell=p.span>32 ? 2 : 1.25;
    const lead=N*.31*cell*k;
    const moved=this.move(hit?hit.x:p.x-this.dirX*lead,hit?hit.z:p.z-this.dirZ*lead,cell,k,runtime.waterAt);
    const impact=hit && this.hit!==hit;
    if(impact){this.strike(hit); this.hit=hit; this.left=2;}
    this.remainder+=dt;
    let steps=0;
    while(this.remainder+1e-9>=DT && steps<4){
      this.remainder-=DT;
      const t=1-this.remainder/dt;
      const x=this.lastX+(p.x-this.lastX)*t,z=this.lastZ+(p.z-this.lastZ)*t;
      if(emitting && this.wasWet)this.force(this.prevX,this.prevZ,x,z,p);
      this.step();
      this.prevX=x; this.prevZ=z;
      steps++;
    }
    this.wasWet=emitting;
    this.lastX=p.x; this.lastZ=p.z;
    if(steps===4)this.remainder=0;
    // A frame above 60 Hz can move the window without a physics step.
    // Publish the texture and its matching transform together.
    return moved || !!impact || steps>0;
  }

  // Linear fixed-point elevation, high and low bytes in BA. Decoding
  // commutes with bilinear filtering even where a trough crosses zero.
  pack(image,top) {
    const h=this.height, bytes=image.data;
    this.gain=this.hit ? 1 : FLYBY_GAIN;
    const slope=this.gain*127/(.7*this.cell);
    for(let j=1;j<N-1;j++) {
      let ptr=4*((top+j)*image.width+1);
      for(let i=j*N+1;i<(j+1)*N-1;i++){
        bytes[ptr++]=clamp(128.5+(h[i-1]-h[i+1])*slope,1,255);
        bytes[ptr++]=clamp(128.5+(h[i-N]-h[i+N])*slope,1,255);
        const level=clamp(32768.5+h[i]*32767,1,65535);
        bytes[ptr++]=level>>8;
        bytes[ptr++]=level&255;
      }
    }
  }

  sample(x,z,out){
    if(!this.active)return;
    const i=Math.round((x-this.x)/this.scale),j=Math.round((z-this.z)/this.scale);
    if(i<1 || i>=N-1 || j<1 || j>=N-1)return;
    const n=j*N+i,h=this.height,p=this.phi;
    out.height+=h[n];
    out.dx+=(h[n+1]-h[n-1])/(2*this.cell);
    out.dz+=(h[n+N]-h[n-N])/(2*this.cell);
    out.velocity-=DEPTH*laplacian(p,this.wet,n)/(this.cell*this.cell);
  }
}
