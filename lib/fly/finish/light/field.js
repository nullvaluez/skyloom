import { HalfFloatType, LinearFilter, Matrix4, NearestFilter, RGBAIntegerFormat, RepeatWrapping, UnsignedIntType, Vector2, Vector3, Vector4, WebGLArrayRenderTarget, WebGLRenderTarget } from 'three';
import { AMBIENT_GLSL } from '../image/chunk.js';
import { FRAME_GLSL } from '../image/frame-block.js';
import { Quad } from '../image/quad.js';
import { flyView } from '../image/view.js';

/**
 * The light of places (audit/light.md, section 2). Two nested grids of probes
 * stand over the land ahead, at six heights over its ground. Each probe looks
 * into all directions over the heights of the city and keeps what comes back:
 * sky, the sunlit wall opposite, the street, and at night its lamps and
 * windows. One height of one grid looks again each frame, twelve directions of
 * 768 and many more the first time, and joins what it finds to what it knew. The grids stand still in the
 * world and are read smoothly, so nothing in this light has a grain or crawls.
 */
export const GRIDS = [5, 20]; // metres a cell
const SIZE = 512, LAYERS = 6, SLICES = GRIDS.length * LAYERS, RAYS = 12, FIRST = 64, ALL = 768;
const AHEAD = 0.35; // how far the grids lie toward what one looks at, in half widths
const LOOKS = 40; // a probe's memory: older ones fade
const STEP = 8; // the grids follow in steps of so many cells
export const HIGHEST_M = 2600; // over the ground: from there on the grids are too small for the view

/**
 * Reading it. A probe stands (5.6 * 2^layer - 4) m over the ground. All three are kept times how well the probe is known (a of the
 * first; 0: something stands here), and light as luminance, red over blue, green over both: a wall asks for the second by direction.
 */
export const FIELD_GLSL = /* glsl */ `
uniform highp sampler2DArray flyField0,flyField1,flyField2; // what comes on average; from where (w: what a floor gets); from where the warmth
uniform vec4 uFieldAt[2],uFieldMid[2]; // first cell of the texture (cells), cells a scene unit; middle (scene), 1 / half width, strength
vec4 flyFieldTap(int l,vec2 p,float above,vec3 n){
  // A floor asks the first probes that stand higher than it does: lower ones beside a roof stand in the lit street.
  float v=clamp(log2(max(above+4.,1.)/5.6),0.,5.);if(n.y>.6)v=above<1.6?0.:ceil(v);
  float i=min(floor(v),4.),f=v-i;vec3 a=vec3((p*uFieldAt[l].z+uFieldAt[l].xy)/${SIZE}.,float(l*6)+i),b=a+vec3(0.,0.,1.);
  vec4 A=mix(textureLod(flyField0,a,0.),textureLod(flyField0,b,0.),f),B=mix(textureLod(flyField1,a,0.),textureLod(flyField1,b,0.),f),C=mix(textureLod(flyField2,a,0.),textureLod(flyField2,b,0.),f);
  if(A.a<.02)return vec4(0.);
  A.rgb/=A.a;B/=A.a;C/=A.a;
  // Four numbers say well enough what a wall gets, but not what falls through a slot onto a floor: that one (B.w) is kept as it is.
  float y=max(A.r+2.*dot(B.xyz,n),.12*A.r),w=A.g+2.*dot(C.xyz,n),g=A.b*y/max(A.r,1e-6),b0=y-.5702*w-.7152*g;
  return vec4(max(vec3(b0+w,b0+g+.5*w,b0),vec3(.04*y))*mix(1.,B.w/max(y,1e-6),smoothstep(.6,.9,n.y)),1.);
}
`;

const LOOPS = [22, 4, 3, FIRST]; // in a uniform: told how often a loop runs, D3D tries to write every step of it out and thinks for seconds
const PROBE = (reversed, ground, lamps) => /* glsl */ `
precision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DArray;precision highp sampler2DArrayShadow;
layout(location=0) out uvec4 oProbe;
${FRAME_GLSL}
${AMBIENT_GLSL}
uniform ivec4 uLoops; // steps of a ray, halvings where it went in, maps of the land, rays of a first look
${FIELD_GLSL}
${ground}
uniform highp sampler2DArray flyHeights;uniform highp sampler2DArrayShadow flySunMap;
uniform mat4 uEyeInverse;uniform vec4 uStart,uOld;uniform vec2 uFirst;uniform vec3 uWall,uGround,uGlow;uniform float uOver;uniform int uGrid,uSet;
${lamps}
// Height of what stands over a scene place, from a map that holds it (heights.js).
float tall(vec2 p,int m){vec4 f=flyF.fieldAt[m];float h=textureLod(flyHeights,vec3(vec2(p.x-f.x,f.y-p.y)*f.z+.5,f.w),0.).r;return flyF.fieldUp[m].x+${reversed ? 'h' : '(1.-h)'}*flyF.fieldUp[m].y;}
bool holds(vec2 p,int m,float room){vec4 f=flyF.fieldAt[m];vec2 q=abs(p-f.xy);return f.w>=0.&&max(q.x,q.y)+room<.499/f.z;}
// Is this scene place in the sun? One compare in the finest map that holds it.
float sunlit(vec3 q){
  if(flyF.sunInfo.y<=0.)return 1.;
  vec4 v=vec4((uEyeInverse*vec4(q,1.)).xyz,1.);
  for(int s=2,n=int(flyF.sunSize.x);s<n;s++){
    vec4 t=flyF.sunTile[s];vec2 a=vec2(dot(flyF.sunAt[s*3],v)*t.x,dot(flyF.sunAt[s*3+1],v)*t.y);
    float up=dot(flyF.sunAt[s*3+2],v);if(t.w<0.||up<=0.||max(abs(a.x),abs(a.y))>.49)continue;
    float z=clamp((up+1.5/(t.x*4096.))/t.z,0.,1.);
    return mix(1.,textureGrad(flySunMap,vec4(a+.5,t.w,${reversed ? 'z' : '1.-z'}),vec2(0.),vec2(0.)),flyF.sunInfo.y);
  }
  return 1.;
}
uint pack(float v,float most,int n,int at){return uint(clamp(v/most*.5+.5,0.,1.)*float((1<<n)-1)+.5)<<at;}
void main(){
  // The cell of the world this texel stands for: the texture wraps round.
  vec2 rel=mod(floor(gl_FragCoord.xy)-uFirst+${SIZE}.,${SIZE}.),p=uStart.xy+(rel+.5)*uStart.z;
  float k=flyF.eye.w,g=flyGround(p),y=g+uOver,ceiling=flyF.fieldUp[2].x+flyF.fieldUp[2].y;int near=holds(p,0,30.*k)?0:holds(p,1,150.*k)?1:2;
  oProbe=uvec4(0u);
  if(g<-9e3||tall(p,near)>y)return;
  vec3 S=normalize(flyF.sunDir.xyz),sum=vec3(0.),from=vec3(0.),warm=vec3(0.);vec2 az=normalize(flyF.sunDir.xz+vec2(1e-5,0.));
  // What this probe knew already, if it stood in the grid then.
  vec2 old=rel+uOld.xy;ivec3 at=ivec3(ivec2(gl_FragCoord.xy),int(uOld.z));vec4 A=texelFetch(flyField0,at,0);
  float n0=min(old.x,old.y)>=0.&&max(old.x,old.y)<${SIZE}.&&A.a>0.?8.*A.a/(1.-A.a):0.,fall=0.;int rays=n0<.5?uLoops.w:${RAYS};float step_=${ALL}./float(rays);
  for(int i=0;i<rays;i++){
    float j=mod(float(uSet),step_)+float(i)*step_+.5,c=1.-j*${(2 / ALL).toFixed(7)},r=sqrt(max(0.,1.-c*c)),a=j*2.3999632;vec3 w=vec3(r*cos(a),c,r*sin(a)),d=vec3(w.x*k,w.y,w.z*k);
    vec3 L=w.y>0.?flyF.amb[0].rgb*(1.+.1875*dot(w.xz,az)):flyF.amb[1].rgb;
    // On until the ray is under something, then back and forth until one knows where it went in.
    float s=uGrid==0?1.5:4.,out_=0.,in_=-1.,h=0.;int m=near,left=uLoops.y;
    for(int n=0;n<uLoops.x;n++){
      if(in_<0.)m=s<30.?near:s<150.?max(near,1):2;
      float e=y+w.y*s,t=tall(p+d.xz*s,m);
      if(e<t){in_=s;h=t;}else if(in_<0.&&w.y>0.&&e>ceiling)break;else out_=s;
      if(in_<0.)s*=1.4;else if(--left<0)break;else s=.5*(out_+in_);
    }
    if(in_>0.){
      vec3 o=vec3(p.x,y,p.y)+d*out_;bool top=o.y>=h-.3;vec3 f=top?vec3(0.,1.,0.):normalize(vec3(-w.x,0.,-w.z)+1e-5);
      vec2 q=o.xz+f.xz*(.55*uStart.z),e=abs(q-uFieldMid[uGrid].xy)*uFieldMid[uGrid].z;int l=max(e.x,e.y)<.95?uGrid:1;
      float over=o.y-flyGround(o.xz),ln=max(0.,dot(f,S));vec4 more=uFieldMid[l].w>0.?flyFieldTap(l,q,over,f):vec4(0.);
      vec3 E=(more.a>0.?more.rgb:.4*flyAmbient(f))+flyF.sunE.rgb*(ln>0.?ln*sunlit(o+f*.6):0.);
      L=top?uGround*(E+(over<3.?flyLamps(o.xz,3.):vec3(0.))):uWall*E+uGlow*glowAt(o,over)+flyShine(o.xz,over);
    }
    float l=dot(L,vec3(.2126,.7152,.0722));sum+=vec3(l,L.r-L.b,L.g-.5*(L.r+L.b));from+=l*w;warm+=(L.r-L.b)*w;fall+=4.*l*max(0.,w.y);
  }
  float some=1./float(rays),share=1./(n0+1.),b=min(n0+1.,${LOOKS}.);b/=b+8.; // the more it has seen, the less a new look changes
  vec4 B=vec4(from,fall)*some;sum*=some;warm*=some;
  if(n0>0.){sum=mix(A.rgb/A.a,sum,share);B=mix(texelFetch(flyField1,at,0)/A.a,B,share);warm=mix(texelFetch(flyField2,at,0).xyz/A.a,warm,share);}
  // One output: a program with three is compiled twice, the second time in its first draw.
  float Y=max(sum.x,1e-6);
  oProbe=uvec4(packHalf2x16(vec2(Y,b)),pack(B.x,Y,10,0)|pack(B.y,Y,10,10)|pack(B.z,Y,10,20),pack(warm.x,2.*Y,10,0)|pack(warm.y,2.*Y,10,10)|pack(warm.z,2.*Y,10,20),pack(B.w-4.*Y,4.*Y,10,0)|pack(sum.y,2.*Y,11,10)|pack(sum.z,2.*Y,11,21));
}`;
const STORE = /* glsl */ `
precision highp usampler2D;
uniform usampler2D uProbe;uniform int uPart;
float get(uint v,int at,int n){return float((v>>at)&uint((1<<n)-1))/float((1<<n)-1)*2.-1.;}
void main(){
  uvec4 P=texelFetch(uProbe,ivec2(gl_FragCoord.xy),0);vec2 h=unpackHalf2x16(P.x);float Y=h.x*h.y;
  if(uPart==0)oColor=vec4(Y,2.*Y*get(P.w,10,11),2.*Y*get(P.w,21,11),h.y);
  else if(uPart==1)oColor=Y*vec4(get(P.y,0,10),get(P.y,10,10),get(P.y,20,10),4.*get(P.w,0,10)+4.);
  else oColor=2.*Y*vec4(get(P.z,0,10),get(P.z,10,10),get(P.z,20,10),0.);
}`;

const NO_LAMPS = 'vec3 flyLamps(vec2 p,float size){return vec3(0.);}float glowAt(vec3 p,float over){return 1.;}vec3 flyShine(vec2 p,float over){return vec3(0.);}';

/**
 * ground: { quick, uniforms } with float flyGround(vec2 p), the land's height, below -9e3 where nothing is known; it may ask uLoops.z how
 * many maps to look into. lamps: { glsl, uniforms } with vec3 flyLamps(vec2 p, float size), light of the lamps on the ground seen `size`
 * metres coarse, float glowAt(vec3 p, float over), how lit the windows are there, and vec3 flyShine(vec2 p, float over), what signs send out there.
 */
export function createField(gl, { ground, lamps = { glsl: NO_LAMPS, uniforms: {} } }) {
  const reversed = gl.state.buffers.depth.getReversed(), same = { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, generateMipmaps: false, depthBuffer: false };
  const store = [0, 1, 2].map(() => new WebGLArrayRenderTarget(SIZE, SIZE, SLICES, same)), fresh = new WebGLRenderTarget(SIZE, SIZE, { format: RGBAIntegerFormat, type: UnsignedIntType, minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false, depthBuffer: false });
  const read = { ...Object.fromEntries(store.map((t, i) => [`flyField${i}`, { value: t.texture }])), uFieldAt: { value: GRIDS.map(() => new Vector4()) }, uFieldMid: { value: GRIDS.map(() => new Vector4()) } };
  const u = { ...read, ...ground.uniforms, ...lamps.uniforms, uLoops: { value: new Vector4(...LOOPS) }, uEyeInverse: { value: new Matrix4() }, uStart: { value: new Vector4() }, uOld: { value: new Vector4() }, uFirst: { value: new Vector2() }, uWall: { value: new Vector3(0.34, 0.3, 0.25) }, uGround: { value: new Vector3(0.17, 0.16, 0.15) }, uGlow: { value: new Vector3() }, uOver: { value: 0 }, uGrid: { value: 0 }, uSet: { value: 0 } };
  const quad = new Quad('FlyField', '', u, { fragmentShader: PROBE(reversed, ground.quick, lamps.glsl) }), keep = new Quad('FlyFieldKeep', STORE, { uProbe: { value: fresh.texture }, uPart: { value: 0 } });
  const grids = GRIDS.map((cell) => ({ cell, k: 0, x: NaN, z: NaN, strength: 0, slices: Array.from({ length: LAYERS }, () => ({ x: 0, z: 0, at: -Infinity, looks: 0 })) }));
  const ahead = new Vector3(), stats = { looks: 0, ms: 0 };
  const wrap = (v) => ((v % SIZE) + SIZE) % SIZE;

  function look(grid, g, i, anchor, now) {
    const s = grid.slices[i], unit = grid.cell * grid.k, z = g * LAYERS + i;
    u.uGrid.value = g; u.uSet.value = (s.looks * 23) % (ALL / RAYS); u.uOver.value = 5.6 * 2 ** i - 4;
    u.uStart.value.set(grid.x * unit - anchor.x, grid.z * unit - anchor.z, unit, 0); u.uFirst.value.set(wrap(grid.x), wrap(grid.z));
    u.uOld.value.set(s.looks ? grid.x - s.x : 1e6, s.looks ? grid.z - s.z : 1e6, z, 0);
    quad.render(gl, fresh);
    for (let t = 0; t < 3; t++) { keep.uniforms.uPart.value = t; gl.setRenderTarget(store[t], z); gl.render(keep.scene, keep.camera); }
    s.x = grid.x; s.z = grid.z; s.at = now; s.looks++; stats.looks++;
  }

  /** What it knows is of no use any more. */
  function rest() { for (const g of grids) { g.strength = 0; g.x = NaN; } }

  return {
    rest, read, quads: [quad, keep], grids, stats, uniforms: u,
    /** After the world is drawn. anchor: the floating origin; k: scene units a true metre; above: height of the eye over the ground, m; looks: how many slices now. */
    update({ anchor, k, above, looks = 1, dt }) {
      const t0 = performance.now(), v = flyView;
      if (above > HIGHEST_M) { rest(); return false; }
      for (const t of store) if (!gl.properties.get(t).__webglFramebuffer) gl.initRenderTarget(t);
      u.uEyeInverse.value.copy(v.view);
      const e = v.view.elements; ahead.set(-e[2], 0, -e[10]); if (ahead.lengthSq() > 1e-6) ahead.normalize();
      grids.forEach((grid, g) => {
        if (!(Math.abs(grid.k / k - 1) < 0.02)) { grid.k = k; grid.x = NaN; } // cells are true metres
        const unit = grid.cell * grid.k, half = (SIZE / 2) * unit, x = (v.eye.x + anchor.x + ahead.x * half * AHEAD) / unit - SIZE / 2, z = (v.eye.z + anchor.z + ahead.z * half * AHEAD) / unit - SIZE / 2;
        if (!(Math.max(Math.abs(x - grid.x), Math.abs(z - grid.z)) < SIZE / 2)) { grid.strength = 0; for (const s of grid.slices) { s.looks = 0; s.at = -Infinity; } grid.x = Math.round(x / STEP) * STEP; grid.z = Math.round(z / STEP) * STEP; }
        if (Math.abs(x - grid.x) > STEP * 0.75) grid.x = Math.round(x / STEP) * STEP;
        if (Math.abs(z - grid.z) > STEP * 0.75) grid.z = Math.round(z / STEP) * STEP;
        if (grid.slices.every((s) => s.looks > 1)) grid.strength = Math.min(1, grid.strength + dt / 0.6);
        read.uFieldAt.value[g].set(wrap(anchor.x / unit), wrap(anchor.z / unit), 1 / unit, 0);
        read.uFieldMid.value[g].set(grid.x * unit + half - anchor.x, grid.z * unit + half - anchor.z, 1 / half, grid.strength);
      });
      const now = t0 / 1000;
      for (let n = 0; n < looks; n++) {
        let best = null, most = -1;
        grids.forEach((grid, g) => grid.slices.forEach((s, i) => { const want = Math.min(1e6, now - s.at) / (g ? 2 : 1); if (want > most) { most = want; best = [grid, g, i]; } }));
        look(...best, anchor, now + n * 1e-6);
      }
      stats.ms += (performance.now() - t0 - stats.ms) * 0.02;
      return true;
    },
    dispose() { for (const t of store) t.dispose(); fresh.dispose(); quad.dispose(); keep.dispose(); },
  };
}
