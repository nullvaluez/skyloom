import { BufferAttribute, BufferGeometry, CustomBlending, DataTexture, DoubleSide, Float32BufferAttribute, FloatType, Mesh, NearestFilter, OneFactor, RGBAFormat, Scene, ShaderMaterial, Vector2, Vector3, Vector4, ZeroFactor } from 'three';
import { linked } from '../pace/when-linked.js';
import { AZIMUTH, EVENTS, ascent } from '../rocket/ascent.js';
import { BURNS } from '../rocket/return.js';

/**
 * The second stage in the twilight. High up there is nothing left that holds an exhaust together: it opens into a bell many kilometres wide, and
 * while the coast is dark the sun still shines on it from under the horizon. What one sees is the skin of that bell, bright where the eye looks
 * along it and hollow in the middle, a second one the other way round where the first stage brakes, and rays that run from the engine to the rim.
 *
 * A function of the seconds since lift-off like all of the launch: every ring of a bell is the gas that left the engine at one second, stands where
 * it left it and has grown since. So the rays stand still in the sky, and a film that is wound back shows the bell of that moment.
 * Space: metres from the pad, y up, as the smoke's (rocket/view.js).
 */
const FROM = EVENTS.second, UNTIL = 186, OLD = 42, BACK = 15; // seconds since lift-off; how old the gas is where a bell ends, of the second stage and of the first
const RINGS = 64, SIDES = 60, ROWS = 6;
/** The layers. from: whose way (row of the table); wide: metres after one second; grows: with which power of its age; lumps: how far the rim bulges; skin: how thick its wall is, share of its width; full: 1 = filled, a jet; glow; young: up to which root of its age it stays that bright; until: seconds it is seen; blue: how blue. */
const LAYERS = [
  { from: 0, wide: 2700, grows: 0.5, lumps: 0.20, skin: 0.22, full: 0, glow: 1.35, young: 1.3, until: 42, blue: 1 },
  { from: 0, wide: 2150, grows: 0.5, lumps: 0.34, skin: 0.70, full: 0, glow: 0.55, young: 1.2, until: 37, blue: 0.85 },
  { from: 0, wide: 1700, grows: 0.5, lumps: 0.24, skin: 1, full: 1, glow: 0.36, young: 0.8, until: 28, blue: 0.7 },
  { from: 0, wide: 340, grows: 0.80, lumps: 0.04, skin: 1, full: 1, glow: 3.2, young: 0.22, until: 11, blue: 0.12 },
  { from: 3, wide: 2500, grows: 0.5, lumps: 0.34, skin: 1.1, full: 0, glow: 0.44, young: 1.5, until: 14, blue: 0.9 },
  { from: 3, wide: 1200, grows: 0.55, lumps: 0.14, skin: 1, full: 1, glow: 0.22, young: 0.35, until: 8, blue: 0.5 },
];
const N = LAYERS.length;

const VERT = (air) => /* glsl */ `
precision highp float;precision highp sampler2D;precision highp sampler3D;
${air}
uniform sampler2D uPath;uniform sampler3D uNoise;uniform vec3 uBase,uEyeAt,uAside,uSun;uniform float uK,uPx,uNow;uniform vec4 uForm[${N}],uLook[${N}];
varying vec3 vP,vN,vLight;varying vec4 vAt;varying vec3 vOf; // vAt: cosine and sine round the middle line, root of the age, the second it left the engine; vOf: layer, what is left of its light where it is drawn wider than it is, how white the sun is up there
vec3 place(int i,float turn,vec4 f,out float thin){
  vec4 a=texelFetch(uPath,ivec2(i,int(f.x)),0),b=texelFetch(uPath,ivec2(i,int(f.x)+1),0);float age=a.w*a.w;
  vec3 y=normalize(uAside-b.xyz*dot(uAside,b.xyz)),x=cross(b.xyz,y);vec2 c=vec2(cos(turn),sin(turn));
  float bulge=texture(uNoise,vec3(c*.31+.5,(uNow-age)*.021+f.x)).b-.5,r=f.y*pow(age+1e-6,f.z)*b.w*(1.+f.w*2.*bulge*smoothstep(1.,26.,age)),least=1.3*uPx*distance(a.xyz,uEyeAt);
  thin=max(r/max(r,least),.6);return a.xyz+(x*c.x+y*c.y)*(i>0?max(r,least):0.);
}
void main(){
  int i=int(position.x+.5),l=int(position.z+.5);vec4 f=uForm[l];float thin,no;
  vec3 p=place(i,position.y,f,thin),along=place(min(i+1,${RINGS - 1}),position.y,f,no)-place(max(i-1,0),position.y,f,no),round=place(max(i,1),position.y+.05,f,no)-place(max(i,1),position.y-.05,f,no);
  float q=texelFetch(uPath,ivec2(i,int(f.x)),0).w;vec3 to=p-uEyeAt;float far=length(to);to/=far;
  vP=p;vN=normalize(cross(round,along));vAt=vec4(cos(position.y),sin(position.y),q,uNow-q*q);vLight=texelFetch(uPath,ivec2(i,int(f.x)+2),0).rgb;vOf=vec3(position.z,thin,smoothstep(.05,.90,vLight.b/max(vLight.r,1e-6)));
  vLight*=mix(.8,1.,vOf.z)*(.62+.85*pow(max(.5+.5*dot(to,uSun),0.),3.)); // small ice sends most of the light on, the way it came
#ifdef AIR
  vec3 L,T;lmAir(normalize(to*vec3(uK,1.,uK)),far,L,T);vLight*=T;
#endif
  gl_Position=projectionMatrix*viewMatrix*vec4(uBase+p*vec3(uK,1.,uK),1.);
}`;

const FRAG = (air) => /* glsl */ `
precision highp float;precision highp sampler3D;
${air}
uniform sampler3D uNoise;uniform vec3 uEyeAt;uniform vec2 uSize;uniform vec4 uForm[${N}],uLook[${N}];uniform vec2 uAges[${N}];
varying vec3 vP,vN,vLight;varying vec4 vAt;varying vec3 vOf;
void main(){
  int l=int(vOf.x+.5);vec4 k=uLook[l];vec3 to=vP-uEyeAt;float far=length(to),m=abs(dot(normalize(vN),to/far)),q=vAt.z,age=q*q,born=vAt.w,of=float(l)*.37;
  // The way of the ray through a wall that is k.x of its width thick: longest a little inside of its rim, and nought at the rim itself, so no edge of the mesh is ever seen. With the seconds the wall frays.
  float old=smoothstep(2.,24.,age),x=m/(k.x*(1.+2.2*old)),body=mix(x*x/(.35+x*x*x)*(1.-.35*old),exp(-3.4*(1.-m*m))-exp(-3.4),k.y);
  vec2 c=normalize(vAt.xy);
  vec4 slow=texture(uNoise,vec3(c*.33+.5,born*.017+of));
  vec2 bent=c*(1.+.10*old*(slow.a-.5));bent+=vec2(-c.y,c.x)*(slow.b-.5)*.55*old;
  vec4 ray=texture(uNoise,vec3(bent*.92,born*.0085+of)),hair=texture(uNoise,vec3(bent*2.3,born*.013+of)),wisp=texture(uNoise,vec3(bent*1.15,born*.030+of));
  float rays=.62*ray.g+.38*hair.g,cloud=.65*wisp.r+.35*wisp.g;
  float grain=mix(.72+.58*smoothstep(.28,.78,rays),.36+1.25*smoothstep(.20,.72,.4*rays+.6*cloud),old)*(.66+.68*slow.b)*(1.+.7*(texture(uNoise,vec3(.21,.47,born*.09+of)).b-.5));
  grain=mix(grain,.85+.3*rays,k.y);
  float ends=1.-smoothstep(.42,1.,age/uAges[l].x+.34*(slow.b-.5)+.30*(cloud-.5)*old);
  vec3 tint=mix(vec3(.96,.98,1.04),vec3(.42,.66,1.16),k.w*(.45+.55*smoothstep(.3,7.,age))*vOf.z); // where the light comes red through the air at the edge of the Earth, the gas is red
  vec3 col=vLight*tint*(k.z*body*grain*ends/(q+uAges[l].y)*vOf.y);
#ifdef AIR
  if(uFlyVeil>.5){vec2 uv=gl_FragCoord.xy/uSize,at=textureLod(uFlyCloudAt,uv,0.).xy;col*=mix(1.,textureLod(uFlyCloud,uv,0.).a,smoothstep(at.x,max(at.y,at.x+30.),far));}
#endif
  gl_FragColor=vec4(col*smoothstep(0.,1500.,far),1.);
}`;

const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** The game's way up is squeezed: its second stage flies at 24 to 32 km, where the sun is gone twenty-five minutes after it has set. So its light is that of the height a real one has by then, from its own at the parting of the two to some 130 km. */
export const aloft = (y, t) => y + 118000 * (1 - Math.exp(-Math.max(0, t - FROM) / 32));

function bells() {
  const at = [], index = [];
  LAYERS.forEach((_, l) => { const o = at.length / 3; for (let i = 0; i < RINGS; i++) for (let s = 0; s <= SIDES; s++) at.push(i, (s / SIDES) * 2 * Math.PI, l); for (let i = 0; i < RINGS - 1; i++) for (let s = 0; s < SIDES; s++) { const a = o + i * (SIDES + 1) + s, b = a + SIDES + 1; index.push(a, b, a + 1, a + 1, b, b + 1); } });
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(at, 3)); g.setIndex(new BufferAttribute(new Uint16Array(index), 1)); return g;
}

export class Dusk {
  /** view: the launch's ColumnView, which knows the pad, the eye and the sun at every height; way: the first stage's way home; air, uniforms: as the smoke has them. */
  constructor({ view, way, noise, air = '', uniforms = {} }) {
    Object.assign(this, { view, way, glow: 0 }); const a = (AZIMUTH * Math.PI) / 180;
    this.data = new Float32Array(RINGS * ROWS * 4); this.table = new DataTexture(this.data, RINGS, ROWS, RGBAFormat, FloatType); Object.assign(this.table, { minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false }); this.table.needsUpdate = true;
    const { uBase, uK, uEyeAt, uSun } = view.u, four = (f) => ({ value: LAYERS.map((l) => new Vector4(...f(l))) });
    this.u = { ...uniforms, uBase, uK, uEyeAt, uSun, uPath: { value: this.table }, uNoise: { value: noise }, uAside: { value: new Vector3(Math.cos(a), 0, Math.sin(a)) }, uPx: { value: 0.001 }, uNow: { value: 0 }, uSize: { value: new Vector2(1, 1) }, uForm: four((l) => [l.from, l.wide, l.grows, l.lumps]), uLook: four((l) => [l.skin, l.full, l.glow, l.blue]), uAges: { value: LAYERS.map((l) => new Vector2(l.until, l.young)) } };
    this.mesh = new Mesh(bells(), new ShaderMaterial({ name: 'rocket-dusk', uniforms: this.u, vertexShader: VERT(air), fragmentShader: FRAG(air), side: DoubleSide, transparent: true, forceSinglePass: true, depthTest: true, depthWrite: false, toneMapped: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor }));
    this.mesh.frustumCulled = false; this.scene = new Scene().add(this.mesh); this.q = {}; this.sun = [0, 0, 0];
  }
  /** t: seconds since lift-off; wind: at the ground, m/s; px: a pixel's width at one metre. */
  step({ t, wind, px }) {
    const { view, data, q, sun } = this, { sun: to, deg } = view, bent = view.bent ?? (() => 0), flat = Math.hypot(to[0], to[2]) || 1;
    const all = 0.38 * view.fireGain ** 2 * (0.62 + 0.38 * ease(FROM, FROM + 24, t)) * ease(FROM, FROM + 4, t) * (1 - ease(UNTIL - 20, UNTIL, t)) * ease(-0.8, 2.6, -deg); this.glow = 0; // the darker the hour, the wider the eye of the picture is open: the same light would burn out there
    if (all > 0) {
      for (let j = 0; j < RINGS; j++) {
        for (const first of [0, 1]) {
          const root = (Math.sqrt(Math.min(t - FROM, first ? BACK : OLD)) * j) / (RINGS - 1), age = root * root, tb = t - age, p = first ? this.way.at(tb, q) : ascent(tb, q), o = (first * 3 * RINGS + j) * 4, m = o + RINGS * 4, s = m + RINGS * 4;
          // Its way through the gas before it: the exhaust of the first stage is blown ahead, against the way it flies, and stops within seconds.
          const v = first ? 1 : Math.hypot(q.vx, q.vy, q.vz), ax = first ? p.nx : p.vx / v, ay = first ? p.ny : p.vy / v, az = first ? p.nz : p.vz / v, blown = first ? 3000 * (1 - Math.exp(-age / 2.2)) + 240 * age : 0;
          const x = p.x - ax * blown + wind.x * age * 1.9, z = p.z - az * blown + wind.z * age * 1.9;
          data[o] = x; data[o + 1] = p.y - ay * blown - bent(x, z); data[o + 2] = z; data[o + 3] = root;
          data[m] = ax; data[m + 1] = ay; data[m + 2] = az; data[m + 3] = first ? 1 : 0.62 + 0.38 * ease(FROM, FROM + 40, tb); // the thinner the air, the wider
          // In the evening it flies away from the sun, in the morning toward it: the Earth's shadow is lower there.
          view.sunAt(aloft(p.y, tb) - (to[1] * (x * to[0] + z * to[2])) / flat, sun);
          const burns = first ? ease(FROM + 2, FROM + 15, t) * ease(0, 0.7, (tb - FROM) / Math.min(t - FROM, BACK)) * (1 - ease(BURNS[0][1] - 1.5, BURNS[0][1], tb)) : ease(0, 0.4, (tb - FROM) / Math.min(t - FROM, 9));
          for (let i = 0; i < 3; i++) { data[s + i] = sun[i] * burns * all; this.glow = Math.max(this.glow, data[s + i]); }
        }
      }
      this.table.needsUpdate = true; this.u.uNow.value = t; this.u.uPx.value = px;
    }
    this.mesh.visible = this.glow > 1e-4;
  }
  /** Before the smoke is laid over: the column stands nearer than all of this. */
  draw(gl, camera, target) {
    if (!linked(gl, this.scene, camera, target) || !this.mesh.visible) return;
    const { autoClear } = gl; gl.autoClear = false; this.u.uSize.value.set(target.width, target.height); gl.setRenderTarget(target); gl.render(this.scene, camera); gl.autoClear = autoClear;
  }
  dispose() { this.table.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
