import { ccw, circle, rect, turn } from '../kit.mjs';

// Safdie Architects: the three atria narrow northwards. x faces the observation
// deck, -z the bay. Chords and ramp angles measured on the mapped hotel wings.
// https://www.safdiearchitects.com/projects/marina-bay-sands-hotel-and-skypark
const PEARL = { sheet: 'metal', tint: '#d7d1c6', metal: .18, lit: .14 };
const BRONZE = { sheet: 'metal', tint: '#a28461', metal: .33, lit: .14 };
const NIGHT = { sheet: 'louvres', tint: '#384958', crown: .055 };
const bayside = (x) => -8.9 - .00073 * (x + 10)**2;
const inland = (x) => 28.5 - .001 * (x + 10)**2;
const parts = [[-125, 59, 8.9, 35], [-9, 60, -.9, 26], [94, 54, -9.6, 14]];
const clubs = [[-138,18,10,4.8],[-82,21,9,3],[-8,29,9,3.6],[67,23,13,5],[108,20,13,6]];
const rnd = (i) => { const v = Math.sin(23.451 * i + 38.8) * 2193.5; return v - Math.floor(v); };

function wing(k, width, gap, seed) {
  const near = k.lod === 0, far = k.lod === 2;
  const glass = { facade: 'curtain', seed, tint: '#7694a6', raised: true, storey: 3.45 };
  const drift = (t) => gap * Math.max(0, 1 - 1.58*t)**2;
  const levels = far ? 4 : 14;
  for (let i = 0; i < levels; i++) {
    const t = i/levels, u = (i+1)/levels, y0 = 191*t, y1 = 191*u;
    const plan = (v, bay) => rect(width, 12.4, 0, bay ? -3.2 : 3.2, bay ? -6.17 : 6.17 + drift(v));
    for (const bay of [false, true]) {
      const r = plan(t, bay), s = plan(u, bay);
      for (let j = 0; j < 4; j++) {
        if (i >= levels*.65 && ((bay && j === 0) || (!bay && j === 2))) continue;
        const pos = (ring, p, h) => [ring[p%4][0], h, ring[p%4][1]];
        k.use(j % 2 ? PEARL : glass).facet([pos(r, j, y0), pos(r, j+1, y0), pos(s, j+1, y1), pos(s, j, y1)], [y0, y1]);
      }
      if (i === levels-1) k.use(NIGHT).cap(s,y1);
    }
    if (!near) continue;
    for (let j = 0; j <= 18; j++) {
      const x = width*(j/18-.5);
      k.use(PEARL).beam([x-3.2,y0,-12.58], [x-3.2,y1,-12.58], .19, .87);
      k.use(BRONZE).beam([x+3.2,y0,12.53+drift(t)], [x+3.2,y1,12.53+drift(u)], .23, .51);
    }
  }
  k.use(NIGHT).box(width-3, 4, 21, [0, 191, 0]);
  if (!far) {
    for (const sign of [-1, 1]) {
      k.use(PEARL).box(1.22, 192, 12.96, [sign*width/2-3.2, 0, -6.17]);
      for (let i = 0; i < levels; i++) {
        const t = i/levels, u = (i+1)/levels, x = sign*width/2+3.2;
        k.beam([x, 191*t, 6.17+drift(t)], [x, 191*u, 6.17+drift(u)], 1.1, 12.87, { up: [0,0,1] });
      }
      k.use({ sheet: 'metal', tint: '#fed896', glow: .42 }).box(.32, 190, .29, [sign*width/2-3.2, 0, -12.74]);
    }
    for (let i = 0; i < 55; i++) {
      const y = 191*i/55;
      k.use(PEARL).box(width, .39, 1.3, [3.2,y,12.69+drift(i/55)], { bottom: true });
      if (near) k.use(BRONZE).box(width, .17, .87, [-3.2,y,-12.38]);
    }
  }
}

// Undulating leaf silhouettes survive close passes over the pool.
function palm(k, x, z, seed) {
  const h = 210.4 + rnd(seed+13)*2.3, dx = rnd(seed+5)-.5;
  k.use({sheet:'plain', tint:'#73583b'}).tube([[x,205.5,z],[x+dx,h,z]], .135, {sides:5});
  for (let j = 0; j < 10; j++) {
    const angle = j*2.4 + seed, c = Math.cos(angle), s = Math.sin(angle), r = 1.65 + rnd(seed*9+j)*1.36;
    const at = (t,w) => [x+dx+c*r*t-s*w, h + 3.9*t*(1-t) + (.5-rnd(seed+j)*1.38)*t, z+s*r*t+c*w];
    const a = at(0,0), b = at(.52,-.35), d = at(.52,.35), tip = at(1,0);
    k.use({sheet:'plain', tint:['#506637','#637337','#41532d'][j%3]})
      .face([a,d,b]).face([b,d,tip]).face([a,b,d]).face([tip,d,b]);
  }
}

function skyPark(k) {
  const far = k.lod === 2, near = !k.lod, steps = far ? 8 : 32;
  const path = Array.from({ length: steps + 1 }, (_, i) => -154 + 277*i/steps);
  const edge = ccw([[-170,-5], [-164,-18], [-159,-27], ...path.map((x) => [x,bayside(x)]), [145,-28], [158,-30], [166,-28], [170,-23], [170,-18], [167,-13], [158,-5], [145,2], [123,10], ...path.slice(0,-1).reverse().map((x) => [x,inland(x)])]);
  const contour = (s) => edge.map(([x,z]) => [x*s,z*s+8*(1-s)]);
  const keel = contour(.84);
  k.use(PEARL).cap(keel,192,{ down:true }).taper(keel,192,contour(.953),197).taper(contour(.953),197,edge,204);
  if (near) for (let j = 1; j < 7; j++) {
    k.use({ ...BRONZE, tint:'#b3a794' }).walls(contour(.954 + .047*j/7),197+j,197.09+j);
  }
  k.use({ ...BRONZE, lit:.4 }).walls(edge,204,205.5);
  k.use({ sheet:'planks', tint:'#ac9570' }).cap(edge,205.5);
  if (far) {
    for (const [x,w,d,h] of clubs) k.use(PEARL).box(w,h,d,[x,205.5,inland(x)-12],{yaw:-x*.2});
    return;
  }
  for (let i = 0; i < edge.length; i++) {
    const [x,z] = edge[i], [xx,zz] = edge[(i+1)%edge.length];
    k.use({ ...PEARL, glow:.66 }).wall([x,z],[xx,zz],205.51,205.76);
    k.wire([x,206.76,z],[xx,206.76,zz],.063,'#d5d3bc');
    k.point([x,205.9,z], '#ffda99', { size:.26, power:1.25 });
    if (near) k.wire([x,205.4,z],[x,206.76,z],.06);
  }
  // Negative edge, a shallow channel behind it, bronze deck and pools of shade.
  for (let i = 0; i < 30; i++) {
    const x = -102 + i*5, z = bayside(x), z1 = bayside(x+5);
    const bed = (a, b) => [[x,z+a],[x,z+b],[x+5,z1+b],[x+5,z1+a]];
    k.use({ sheet:'metal', size:12, tint:'#269caa', metal:.35, crown:.48 }).prism(bed(.32,10.9),205.5,206.1);
    k.use(PEARL).prism(bed(10.9,11.54),205.54,206.18);
    if (near) for (const dx of [1.2,3.35]) {
      k.use({ sheet:'cloth', tint:'#ded2ae' }).box(.86,.33,2.1,[x+dx,205.54,z+13.4]);
      k.beam([x+dx,205.81,z+13.66],[x+dx,206.35,z+14.53],.86,.12);
    }
  }
  for (const [x,w,d,h] of clubs) {
    const z = inland(x) - 12, angle = -x*.2;
    const oval = (s) => turn(circle(1,20).map(([u,v]) => [u*(w*.5+s),v*(d*.5+s)]),angle,x,z);
    k.use({ facade:'curtain', tint:'#54717d', seed:23 }).prism(oval(0),205.5,205.5+h,{roof:NIGHT});
    k.use(PEARL).prism(oval(1.65),205.5+h,206.15+h).cap(oval(1.65),205.5+h,{down:true});
    if (near) k.use(BRONZE).prism(oval(-1),206.15+h,206.39+h);
  }
  if (!near) return;
  for (let i=0; i<23; i++) {
    const x = -98+i*6.45;
    palm(k, x, bayside(x)+16.8, i);
    if (i%3 === 0) {
      const z = bayside(x)+13.54;
      k.use(PEARL).tube([[x,206,z],[x,208.72,z]],.056);
      k.use({sheet:'cloth',tint:'#e5c5a3'}).lathe([[1.71,208.18],[.38,208.76],[0,208.82]],{cx:x,cz:z,sides:8});
    }
  }
  for (let i=0;i<7;i++) k.use({ sheet:'planks' }).prism(circle(10-.91*i,18,149,-12),205.51+i*.23,205.75+i*.23);
  // Uneven groves in raised beds between the clubs. A second row of palms
  // breaks the inland silhouette without a forest tile up on the roof.
  for (const [x,z,w] of [[-112,-3,13],[-49,15,26],[30,13,22],[86,5,9],[128,-7,9]]) {
    k.use(PEARL).box(w,.48,6,[x,205.51,z]);
    k.use({ sheet:'plain', tint:'#4e6138' }).box(w-.31,.14,5.67,[x,205.99,z]);
    for (let j=0;j<w/2;j++) {
      const cx=x+(rnd(x+j)-.5)*w, cz=z+(rnd(x+7*j)-.5)*4.7;
      if (j%3 === 0) { palm(k,cx,cz,j+x); continue; }
      const h=206.4+rnd(x+17*j)*1.4;
      k.use({sheet:'plain',tint:['#46512a','#637744','#5b6c2c','#354930'][j%4]})
        .lathe([[1.15,206],[1.67,h],[1,h+.7],[0,h+1.1]],{sides:6,cx,cz});
    }
  }
  for (let i=0;i<35;i++) {
    const x=-148+8*i+2*rnd(i);
    if (i%4 !== 1) palm(k,x,inland(x)-2.6-rnd(i+3)*2.6,i);
  }
}

export default function sands(k) {
  for (const [x,w,yaw,gap] of parts) {
    const z = bayside(x)+12.23;
    k.solid('hotel '+x,()=>k.at([x,0,z],yaw,()=>wing(k,w,gap,x+139)));
  }
  k.solid('atrium',()=>{
    for (const [x,z,yaw,w] of [[-68,4,6,61],[44,0,-5,54]]) k.at([x,0,z],yaw,()=>{
      k.use({facade:'curtain',tint:'#638995',seed:11}).box(w,16,23);
      k.use({sheet:'glassweb',size:2.7,lit:.2}).box(w,1,23,[0,16,0]);
      if (!k.lod) for(let i=-9;i<=9;i++) k.use(PEARL).box(.45,.72,24,[w*i/19,17,0]);
    });
  });
  k.solid('SkyPark',()=>skyPark(k));
}
