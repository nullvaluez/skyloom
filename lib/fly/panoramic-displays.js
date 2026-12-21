import { CanvasTexture, LinearFilter, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import coverage from '../../public/regions/yosemite-v1/manifest.json' with { type: 'json' };
import { mercatorScale, MPS_TO_KT, M_TO_FT, RAD2DEG } from './coords.js';
import { renderView } from './render-view.js';
import { airportFrame } from './operations-airports.js';

const white = '#effaff', cyan = '#61e1ff', green = '#80ffbb', amber = '#ffcf64';
const dim = '#9db8cc', rule = '#375162', black = '#040d17';
const rad = 1/RAD2DEG, tau = 2*Math.PI;
const bearing = n => String((Math.round(n)%360 + 360)%360).padStart(3,'0');
const fmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const font = 'Consolas, ui-monospace, monospace';

function surface(width, height, scale) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width*scale);
  canvas.height = Math.round(height*scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width/width,canvas.height/height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  return { texture, ctx };
}
function text(c, value, x, y, size, color=white, align='center') {
  c.fillStyle=color;
  c.font='bold '+size+'px '+font;
  c.textAlign=align;
  c.textBaseline='middle';
  c.fillText(value,x,y);
}
function line(c,x,y,xx,yy,color,width=2) {
  c.beginPath(); c.moveTo(x,y); c.lineTo(xx,yy);
  c.strokeStyle=color; c.lineWidth=width; c.stroke();
}
function rect(c,x,y,w,h,color,border) {
  c.fillStyle=color; c.fillRect(x,y,w,h);
  if (border) { c.strokeStyle=border; c.lineWidth=2; c.strokeRect(x,y,w,h); }
}
function clip(c,x,y,w,h) {
  c.save(); c.beginPath(); c.rect(x,y,w,h); c.clip();
}
function arc(c,x,y,r,a,b,color,w=2) {
  c.beginPath(); c.arc(x,y,r,a,b); c.strokeStyle=color; c.lineWidth=w; c.stroke();
}
function tick(c,x,y,r,a,len,color,w=2) {
  const s=Math.sin(a), t=-Math.cos(a);
  line(c,x+s*r,y+t*r,x+s*(r-len),y+t*(r-len),color,w);
}

// One small local DEM, shaded and contoured once per visited cockpit. Do
// not query the terrain renderer from a gauge or fabricate relief elsewhere.
const [west,south,east,north] = coverage.bounds;
const inside = p => p.x>=west && p.x<=east && -p.z>=south && -p.z<=north;
async function relief(signal) {
  const { width:w, height:h, file, bytes } = coverage.variants['512'];
  const response = await fetch('/regions/'+coverage.id+'/'+file,{signal});
  if (!response.ok) return null;
  const data = await response.arrayBuffer();
  if (signal.aborted || data.byteLength!==bytes) return null;
  const field = new Uint16Array(data);
  const canvas=document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  const ctx=canvas.getContext('2d'), pixels=ctx.createImageData(w,h);
  for (let j=1;j<h-1;j++) for (let i=1;i<w-1;i++) {
    const k=j*w+i, value=field[k];
    if (value===coverage.noData) continue;
    const z=value*coverage.quantizationM;
    const slope=(field[k+1]-field[k-1]+field[k+w]-field[k-w])*.00055;
    const contour=Math.floor(value/1500)!==Math.floor(field[k-1]/1500) ||
      Math.floor(value/1500)!==Math.floor(field[k-w]/1500);
    const light=Math.max(.3, Math.min(1.65,.92+slope))*(contour ? .66 : 1);
    const high=Math.max(0,Math.min(1,(z-1250)/1500));
    pixels.data[k*4]=(14+132*high)*light;
    pixels.data[k*4+1]=(84+46*high)*light;
    pixels.data[k*4+2]=(82+17*high)*light;
    const border=Math.min(i,j,w-i-1,h-j-1);
    pixels.data[k*4+3]=255*Math.min(1,border/24);
  }
  ctx.putImageData(pixels,0,0);
  return canvas;
}

function navigation(c,f,runtime,map) {
  const x=223, y=264, radius=177;
  const regional=inside(f.pos), range=regional?3:20;
  const k=radius/(range*1852*mercatorScale(f.latDeg));
  const px=wx=>x+(wx-f.pos.x)*k, py=wz=>y+(wz-f.pos.z)*k;
  clip(c,6,49,435,409);
  rect(c,0,40,444,420,'#091f2d');
  if (map && regional) c.drawImage(map,px(west),py(-north),(east-west)*k,(north-south)*k);
  const step=radius/3;
  for (let i=-5;i<=5;i++) {
    const dx=x+i*step-(f.pos.x*k)%step, dy=y+i*step-(f.pos.z*k)%step;
    line(c,dx,40,dx,460,'#93e5ed36',1);
    line(c,0,dy,444,dy,'#93e5ed36',1);
  }
  c.setLineDash([6,7]);
  arc(c,x,y,radius/2,0,tau,'#dafffc99');
  c.setLineDash([]);
  arc(c,x,y,radius,0,tau,'#cdedf6a6');
  for(let a=0;a<360;a+=5) tick(c,x,y,radius,a*rad,a%30?6:15,white,a%30?1.5:3);
  const ops=runtime.operations;
  if (ops?.airport) {
    const runway=airportFrame(ops.airport);
    line(c,px(runway.x),py(runway.z),px(runway.x+runway.ux*runway.length*runway.k),
      py(runway.z+runway.uz*runway.length*runway.k),amber,5);
    text(c,ops.airport.id,px(runway.x),py(runway.z)+16,17,white);
  }
  c.shadowColor='#00131e'; c.shadowBlur=4;
  let count=0;
  for (const p of runtime.poiSlots??[]) {
    const u=px(p.wx), v=py(p.wz);
    if (!p.name || !(u>16 && u<400 && v>94 && v<424) || Math.hypot(u-x,v-y)<30) continue;
    rect(c,u-4,v-4,8,8,cyan,black);
    const anchor = u>245 ? 'right':'left';
    text(c,p.name.substring(0,13).toUpperCase(),u+(anchor==='right'?-10:10),v-7,17,white,anchor);
    if (++count===4) break;
  }
  for (const p of runtime.traffic?.items??[]) {
    const u=px(p.rx), v=py(p.rz);
    if (u>0 && u<440 && v>49 && v<460) rect(c,u-5,v-5,10,10,black,cyan);
  }
  for (let j=0;j<4;j++) {
    const a=j*Math.PI/2;
    text(c,'NESW'[j],x+Math.sin(a)*151,y-Math.cos(a)*151,22);
  }
  c.translate(x,y); c.rotate(f.heading);
  c.setLineDash([12,6]); line(c,0,-21,0,-220,'#f9a0ff',3); c.setLineDash([]);
  c.beginPath(); c.moveTo(0,-20); c.lineTo(13,15); c.lineTo(0,9); c.lineTo(-13,15);
  c.closePath(); c.fillStyle=white; c.fill(); c.strokeStyle=black; c.lineWidth=2; c.stroke();
  c.restore();
  text(c,'NAV',21,24,25,cyan,'left');
  text(c,range+' NM   N UP',425,24,22,white,'right');
  const place=regional?'YOSEMITE VALLEY':runtime.nearestPoi?.split(' · ')[0]?.slice(0,23).toUpperCase();
  text(c,place || 'MOVING MAP',22,489,23,white,'left');
}

function tape(c,x,value,step,label,left) {
  const w=102, edge=x+(left?w:0), center=240;
  clip(c,x,92,w,288);
  rect(c,x,92,w,288,'#031322bf');
  for (let i=-8;i<=8;i++) {
    const n=Math.floor(value/step)+i, y=center+(value/step-n)*24;
    if(n<0) continue;
    line(c,edge,y,edge+(left?-1:1)*(n%2?8:16),y,white,2);
    if (!(n%2) && Math.abs(y-center)>32) text(c,n*step,x+w/2+(left?-7:7),y,20);
  }
  c.restore();
  rect(c,x-3,center-22,w+6,44,black,green);
  text(c,value,x+w/2,center,31,green);
  text(c,label,x+w/2,72,19);
}

function primary(c,f) {
  const x=720, y=240;
  clip(c,454,49,532,409);
  c.save(); c.translate(x,y); c.rotate(-f.bank);
  c.translate(0,f.pitch*RAD2DEG*6.3);
  const bg=c.createLinearGradient(0,-180,0,180);
  bg.addColorStop(0,'#0659aa'); bg.addColorStop(.499,'#55bceb');
  bg.addColorStop(.5,'#bf8251'); bg.addColorStop(1,'#583821');
  rect(c,-800,-1100,1600,2200,bg); line(c,-540,0,540,0,white,3);
  for (let deg=-90;deg<=90;deg+=5) {
    if (!deg || Math.abs((f.pitch*RAD2DEG-deg)*6.3)>111) continue;
    const dy=-deg*6.3, size=deg%10?27:55;
    line(c,-size,dy,size,dy,white,2);
    if (!(deg%10)) for(const side of [-1,1]) text(c,Math.abs(deg),side*77,dy,18);
  }
  c.restore();
  arc(c,x,y,145,-2.62,-.52,white,2);
  for (const a of [-60,-45,-30,-20,-10,0,10,20,30,45,60]) tick(c,x,y,145,a*rad,a%30?9:17,white,3);
  tick(c,x,y,162,-f.bank,15,amber,6);
  for(const side of [-1,1]) {
    for(const [width,color] of [[12,black],[6,amber]]) {
      line(c,x+side*115,y,x+side*43,y,color,width);
      line(c,x+side*43,y,x+side*43,y+20,color,width);
    }
  }
  rect(c,x-6,y-6,12,12,amber,black);
  tape(c,464,Math.round(f.speed*MPS_TO_KT),10,'TAS KT',true);
  tape(c,874,Math.round(f.pos.y*M_TO_FT),100,'ALT FT',false);
  const heading=f.heading*RAD2DEG;
  rect(c,454,392,532,66,'#061220ed');
  for(let j=-8;j<=8;j++){
    const d=(Math.floor(heading/5)+j)*5, u=x+(d-heading)*7.5;
    line(c,u,393,u,d%10?401:410,white,2);
    if (!(d%10)&&Math.abs(u-x)>65 && u>473 && u<964) text(c,bearing(d),u,434,20);
  }
  rect(c,x-39,400,78,46,black,cyan); text(c,bearing(heading),x,424,32,cyan);
  c.restore();
  text(c,'FLIGHT',467,24,24,cyan,'left');
  text(c,'HDG  '+bearing(heading)+'°',970,24,23,white,'right');
  text(c,'BANK '+Math.round(f.bank*RAD2DEG)+'°',472,490,23,white,'left');
  text(c,'PITCH '+Math.round(f.pitch*RAD2DEG)+'°',966,490,23,white,'right');
}

function gauge(c,x,y,value,label) {
  const a=-2.25;
  arc(c,x,y,72,a-Math.PI/2,-a-Math.PI/2,'#243949',11);
  arc(c,x,y,72,a-Math.PI/2,a*(1-2*value)-Math.PI/2,green,9);
  for (let j=0;j<=20;j++) tick(c,x,y,86,a*(1-j/10),j%5?6:12,dim,2);
  tick(c,x,y,89,a*(1-2*value),26,white,4);
  text(c,Math.round(value*100)+'%',x,y,35,green);
  text(c,label,x,y+45,20);
}

function systems(c,runtime,f) {
  const ops=runtime.operations;
  const power=f.engineSpool ?? (ops?.lowSpeed?ops.throttle:f.enginePower);
  text(c,'SYSTEMS',1016,24,24,cyan,'left');
  const mode=ops?.lowSpeed?ops.phase.toUpperCase():f.boosting?'BOOST':f.dynamics?.active?
    f.dynamics.preset.toUpperCase():'AIRBORNE';
  text(c,mode,1417,24,22,green,'right');
  gauge(c,1109,159,power,'POWER');
  gauge(c,1324,159,runtime.boost?.frac??1,'BOOST');
  const vy=ops?.grounded?0:ops?.lowSpeed?ops.vy:f.dynamics?.active?f.dynamics.vy:f.speed*Math.sin(f.pitch);
  const agl=Number.isFinite(f.agl)?Math.max(0,f.agl)*M_TO_FT:null;
  const mach=f.speed/Math.sqrt(1.4*287.05*Math.max(216.65,288.15-.0065*f.pos.y));
  const data=[['AGL FT',agl==null?'—':fmt.format(agl),agl!=null && agl<500 && !ops?.grounded?amber:green],
    ['V/S FPM',fmt.format(Math.round(vy*M_TO_FT*6)*10),white],['MACH',mach.toFixed(2),white]];
  for (let j=0;j<data.length;j++) {
    const y=277+68*j, [label,value,color]=data[j];
    line(c,1015,y-35,1420,y-35,rule);
    text(c,label,1020,y,22,dim,'left');
    text(c,value,1416,y,37,color,'right');
  }
  const gear=ops?.gear??0;
  text(c,'GEAR '+(gear>.99?'DN':gear>.01?'TRANS':'UP'),1019,489,23,gear>.99?green:white,'left');
  text(c,'FLAPS '+Math.round((ops?.flaps??0)*100)+'%',1417,489,22,white,'right');
}

function display(c,runtime,f,map) {
  rect(c,0,0,1440,516,black);
  for(const y of [0,463]) rect(c,0,y,1440,49,'#0c2231');
  for(const x of [447,993]) line(c,x,0,x,516,rule,4);
  for(const y of [46,461]) line(c,0,y,1440,y,rule,2);
  navigation(c,f,runtime,map);
  primary(c,f);
  systems(c,runtime,f);
  const sheen=c.createLinearGradient(0,0,235,516);
  sheen.addColorStop(0,'#abdeff15'); sheen.addColorStop(1,'#ffffff00');
  rect(c,0,0,1440,516,sheen);
}

function velocityAngle(f,ops) {
  if (ops?.lowSpeed) return Math.atan2(ops.grounded ? 0 : ops.vy, Math.max(1,f.speed*Math.cos(f.pitch)));
  return f.path ?? f.pitch;
}

// The visor is a fixed plane one metre from the eye. Project both local
// vertical and the velocity vector into that plane, even past 90° bank.
// Only the small visor updates at motion rate. The panel has its own clock.
function drawVisor(c, f, ops, orientation, width, centerY, up, direction, inverse) {
  const scale=840/width;
  const small=c.canvas.width<840;
  const hud='#acffbc', outline='rgba(3,27,24,.78)';
  c.clearRect(0,0,840,396);
  c.save(); c.translate(420,198);
  c.lineJoin='round'; c.lineCap='round';
  const label=(value,x,y,size,color=hud)=>{
    c.font='bold '+size+'px '+font; c.textAlign='center'; c.textBaseline='middle';
    c.lineWidth=3; c.strokeStyle=outline; c.strokeText(value,x,y);
    c.fillStyle=color; c.fillText(value,x,y);
  };
  const stroke=(width=2)=>{
    c.lineWidth=width+2; c.strokeStyle=outline; c.stroke();
    c.lineWidth=width; c.strokeStyle=hud; c.stroke();
  };
  inverse.copy(orientation).invert();
  up.set(0,1,0).applyQuaternion(inverse);
  const len=Math.hypot(up.x,up.y);
  clip(c,-229,-112,458,260);
  if (len>.15) {
    c.save();
    c.rotate(Math.atan2(up.x,up.y));
    const horizon=(centerY*up.y-up.z)*scale/len;
    for (let d=-80;d<=80;d+=5) {
      const y=horizon-Math.tan(d*rad)*scale;
      if (Math.abs(y)>245) continue;
      const span=d===0?133:d%10?54:76;
      if (d<0) c.setLineDash([10,6]);
      c.beginPath();
      for(const sign of [-1,1]){
        c.moveTo(sign*(d===0?48:21),y); c.lineTo(sign*span,y);
        if (d) c.lineTo(sign*span,y+Math.sign(d)*7);
      }
      stroke(d===0?2:1.5);
      c.setLineDash([]);
      if (d && d%10===0) label(d,span+24,y,17);
    }
    c.restore();
  }
  const path=velocityAngle(f,ops);
  direction.set(Math.sin(f.heading)*Math.cos(path),Math.sin(path),-Math.cos(f.heading)*Math.cos(path)).applyQuaternion(inverse);
  if (direction.z<-.1 && f.speed>1) {
    const x=-direction.x/direction.z*scale, y=(centerY+direction.y/direction.z)*scale;
    c.beginPath(); c.arc(x,y,11,0,tau);
    c.moveTo(x-33,y); c.lineTo(x-11,y); c.moveTo(x+11,y); c.lineTo(x+33,y);
    c.moveTo(x,y-11); c.lineTo(x,y-22); stroke(2.6);
  }
  c.restore();
  const heading=f.heading*RAD2DEG;
  c.beginPath();
  for(let i=-6;i<=6;i++){
    const mark=(Math.floor(heading/5)+i)*5, x=(mark-heading)*8;
    if(Math.abs(x)<58 || Math.abs(x)>215) continue;
    c.moveTo(x,-140); c.lineTo(x,mark%10?-147:-154);
    if(mark%10===0) label(bearing(mark),x,-171,small?23:18);
  }
  c.moveTo(-12,-145); c.lineTo(0,-136); c.lineTo(12,-145); stroke();
  label(bearing(heading),0,-167,small?38:30);
  for(const side of [-1,1]) {
    const x=side*327;
    c.fillStyle='rgba(1,29,26,.19)';
    c.beginPath(); c.rect(x-72,-24,144,48); c.fill(); stroke();
    const n=side>0?fmt.format(f.pos.y*M_TO_FT):Math.round(f.speed*MPS_TO_KT);
    label(n,x,1,small?40:34); label(side>0?'FT MSL':'KT TAS',x,46,small?24:18);
  }
  if (Number.isFinite(f.agl) && f.agl<800 && !ops?.grounded) {
    label('R '+fmt.format(Math.max(0,f.agl)*M_TO_FT),327,83,24,f.agl<100?amber:hud);
  }
  if (f.dynamics?.active && f.dynamics.margin<.32) label('SLOW',-327,83,22,amber);
  c.restore();
}

export function createPanoramicDisplays(compact) {
  const panel=surface(1440,516,compact ? .625 : 1), hud=surface(840,396,compact ? .75 : 1);
  const up=new Vector3(), direction=new Vector3(), inverse=new Quaternion();
  const controller=new AbortController();
  let map=null, requested=false;
  // During level flight the same symbology can stay on the GPU for seconds.
  // In a roll, follow every visible change without a canvas upload per idle frame.
  const lastEye = new Quaternion();
  let speed, height, radar, heading, angle, warning, previousWidth;
  return {
    panel, hud,
    visor(runtime,orientation,width,centerY) {
      if (!runtime.flight) return;
      const f=renderView(runtime.flight), ops=runtime.operations;
      const v=Math.round(f.speed*MPS_TO_KT), y=Math.round(f.pos.y*M_TO_FT);
      const agl=f.agl<800&&!ops?.grounded ? Math.round(f.agl*M_TO_FT) : null;
      const path=velocityAngle(f,ops);
      const slow=f.dynamics?.active && f.dynamics.margin<.32;
      if (speed===v && height===y && radar===agl && warning===slow && previousWidth===width &&
          Math.abs(heading-f.heading)<.00015 && Math.abs(angle-path)<.00015 &&
          Math.abs(lastEye.dot(orientation))>1-3e-9) return;
      lastEye.copy(orientation);
      speed=v; height=y; radar=agl; heading=f.heading; angle=path; warning=slow; previousWidth=width;
      drawVisor(hud.ctx,f,ops,orientation,width,centerY,up,direction,inverse);
      hud.texture.needsUpdate=true;
    },
    update(runtime) {
      const f=renderView(runtime.flight);
      if (!f) return;
      if (!requested && inside(f.pos)) {
        requested=true;
        relief(controller.signal).then(canvas=>{map=canvas;}).catch(()=>{ /* Keep the range rings and live tracks. */ });
      }
      display(panel.ctx,runtime,f,map);
      panel.texture.needsUpdate=true;
    },
    dispose() {
      controller.abort();
      map=null;
      panel.texture.dispose();
      hud.texture.dispose();
    },
  };
}
