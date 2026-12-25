import { circle } from '../kit.mjs';

// Twelve surveyed trunks. The fine forks use the same subpixel wires as bridge hangers.
// https://www.gardensbythebay.com.sg/en/things-to-do/attractions/supertree-grove.html
const VINE = ['#4d6035', '#586e3a', '#374e2b', '#48613a'];
const PINK = { sheet:'metal', tint:'#943e62', metal:.38, crown:.65 };
const STEEL = { sheet:'metal', tint:'#aa825f', lit:.52 };

function tree(k, h, n) {
  const near = !k.lod, far = k.lod === 2, r = h*.098, sides = [24,12,6][k.lod];
  const point = (u,y,i) => [u*r*Math.cos(i),h*y,u*r*Math.sin(i)];
  const skin = (i) => ({ sheet:'rock', size:5, tint:VINE[(n+i)%4], lit:.11 });
  k.use(skin(0)).lathe([[r*1.24,-1.2],[r*.85,h*.25],[r*.71,h*.52],[r*1.22,h*.79]],{sides});
  k.use(PINK).lathe([[1.09*r,h*.73],[1.58*r,h*.85],[2*r,h*.92],[1.94*r,h*.95],[1.57*r,h*.94]],{sides});
  k.use(STEEL).lathe([[r*1.79,h*.94],[r*1.79,h*.96],[0,h*.96]],{sides});
  if (!n) {
    k.use({facade:'curtain', tint:'#6c8c92', seed:113}).prism(circle(11.4,sides),42,47.3,{roof:STEEL});
    k.use(STEEL).lathe([[11.5,46],[13.6,47.5],[13.6,48.4],[9,48.7],[8.5,50],[0,50]],{sides});
  }
  if (far) return;
  const branches = near ? 16 : 8;
  for (let i = 0; i < branches; i++) {
    const a = 2*Math.PI*i/branches;
    const base = point(1.13,0,a), waist = point(.82,.46,a+.13), high = point(1.67,.77,a+.2);
    const fork = point(2.67,.935,a+.24), tip = point(3.97,.992,a+.26);
    k.use(PINK).tube([base,waist,high,fork,tip],n === 0 ? .24 : .18,{sides:4});
    if (!near) continue;
    k.point(fork, i%2 ? '#bf80ff' : '#4cdcd4', {power:.85,size:.31,kind:4});
    k.point(tip, '#ffe6bc', {power:.6,size:.23});
    for (const s of [-1,1]) {
      const q = point(3.34,.957,a+.23+s*.135);
      k.wire(high,q,.129,'#8c345d').wire(q,tip,.083,'#b7668e').wire(q,point(4.14,1,a+.2+s*.14),.067,'#a64e7f');
      k.wire(waist, point(1.65,.77,a+.2+s*.39),.1,'#65433e');
      k.wire(fork,point(1.8,.87,a+s*.12),.11,'#bc7585');
    }
    // Breaking up the planted skin gives each trunk its own pattern of shadow.
    for (let j = 0; j < 5; j++) {
      const t = .08+.127*j+.037*Math.cos(i+j+n), u = .84+2.2*(t-.39)**2;
      const p = point(u,t,a+.18*t);
      k.use(skin(i+3*j)).lathe([[.16,p[1]-1.4],[.99,p[1]],[.62,p[1]+2],[.08,p[1]+2.34]],{sides:4,cx:p[0],cz:p[2]});
    }
  }
}

export default function grove(k,site) {
  for (const [i,[x,z,h]] of site.trees.entries()) k.solid('garden '+i,()=>k.at([x,0,z],i*49,()=>tree(k,h,i)));
  if (k.lod === 2) return;
  const walk = Array.from({length:33},(_,i)=>{
    const t=i/32;
    return [-17.6+47.8*t+21*Math.sin(2*Math.PI*t),22,3.9-82.5*t+12*Math.sin(2*Math.PI*t)];
  });
  k.solid('canopy walk',()=>{
    for (let j=1;j<walk.length;j++) {
      k.use(STEEL).beam(walk[j-1],walk[j],2.6,.46);
      for (const side of [-1,1]) {
        const rail = ([x,y,z])=>[x+side*1.1,y+1.1,z+side*.5];
        k.wire(rail(walk[j-1]),rail(walk[j]),.095,'#eaa248');
        if (j%2) k.point(rail(walk[j]),'#ffb461',{size:.16,power:.68});
        if (j%4===1) k.wire(rail(walk[j]),j<16?[-17.6,35,3.9]:[30.2,38,-78.6],.054);
      }
    }
  });
}
