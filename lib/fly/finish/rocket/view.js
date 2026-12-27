import { BufferAttribute, BufferGeometry, Color, CustomBlending, DataTexture, DoubleSide, Float32BufferAttribute, FloatType, HalfFloatType, LinearFilter, Mesh, NearestFilter, NoBlending, OneFactor, OrthographicCamera, RGBAFormat, Scene, ShaderMaterial, SrcAlphaFactor, Vector2, Vector3, Vector4, WebGLRenderTarget, ZeroFactor } from 'three';
import { BEND, COUNT, ROWS, columnAt } from './column.js';
import { ascent, push, thin } from './ascent.js';
import { flames } from '../image/lens.js';
import { Flame } from './flame.js';
import { LOBES, SMOKE_GLSL } from './smoke-glsl.js';
import { trenchAt } from './trench.js';

/** Draws column, trench and fire into a picture that has its depth. Nothing of the game in here: the lab uses the same. */
const RINGS = 112, SIDES = 14, STEPS = 52, WORK = 0.62e6; // so many pixels of smoke at the most
const EARTH = 6371000, DAY = [5.58, 5.4, 5.1], GAS = [0.045, 0.098, 0.222], DUST = [0.05, 0.06, 0.085]; // the sun before the air, what gas and dust straight up take of it
const VERT = /* glsl */ `
uniform sampler2D uCol;uniform vec4 uSpan,uWhole;uniform vec3 uBase;uniform vec4 uBox[2];uniform float uK;varying vec3 vP;
void main(){
  if(uWhole.x>.5){vP=vec3(position.xy,0.);gl_Position=vec4(position.x>0.?1.:-1.,position.y>.5?1.:-1.,0.,1.);if(position.z<1.5)gl_Position=vec4(2.,2.,2.,1.);return;}
  if(position.z>1.5){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec3 p;
  if(position.z>.5){p=mix(uBox[0].xyz,uBox[1].xyz,vec3(position.xy,fract(position.z)>.2?1.:0.));}
  else{int i=int(position.y+.5);vec4 a=texelFetch(uCol,ivec2(i,0),0),s=texelFetch(uCol,ivec2(i,1),0);float h=float(i)/${COUNT - 1}.,y=mix(uSpan.x,uSpan.y,pow(h,${BEND.toFixed(2)}));
    vec3 T=normalize(vec3(s.x,1.,s.y)),u=normalize(cross(T,vec3(0.,0.,1.))),v=cross(T,u);float r=a.z*1.06,c=position.x;
    float end=i==0?-1.:i==${COUNT - 1}?1.:0.;p=vec3(a.x,y,a.y)+(u*cos(c)+v*sin(c))*(position.z<-.5?0.:r)+T*end*r*.55;}
  vP=p;gl_Position=projectionMatrix*viewMatrix*vec4(uBase+p*vec3(uK,1.,uK),1.);
}`;
const frag = (air) => /* glsl */ `
#define STEPS ${STEPS}
${SMOKE_GLSL}
${air}
uniform vec3 uEyeAt,uAhead;uniform vec4 uWhole;uniform mat4 uRay;uniform float uK;varying vec3 vP;uniform sampler2D uSceneDepth;uniform vec4 uDepthTo;uniform vec2 uSmall;
void main(){
  vec3 rd;float t0=0.;
  if(uWhole.x>.5){vec4 q=uRay*vec4(gl_FragCoord.xy*uSmall*2.-1.,.5,1.);rd=normalize(q.xyz/q.w/vec3(uK,1.,uK));t0=uWhole.y;}else{rd=vP-uEyeAt;t0=length(rd);rd/=t0;t0=max(t0-2.,0.);}
  float t1=1e6;
  vec2 uv=gl_FragCoord.xy*uSmall;
  if(uDepthTo.w>.5)t1=uDepthTo.x/(texture(uSceneDepth,uv).r+uDepthTo.y)/max(dot(rd,uAhead),1e-3);
  vec4 c=smokeAlong(uEyeAt,rd,t0,t1);
#ifdef AIR
  if(c.a<.999){vec3 L,T;lmAir(normalize(rd*vec3(uK,1.,uK)),smokeAt,L,T);c.rgb=c.rgb*T+L*(1.-c.a);
    if(uFlyVeil>.5){vec2 at=textureLod(uFlyCloudAt,uv,0.).xy;float v=mix(1.,textureLod(uFlyCloud,uv,0.).a,smoothstep(at.x,max(at.y,at.x+30.),smokeAt));c.rgb*=v;c.a=mix(1.,c.a,v);}}
#endif
  gl_FragColor=c;
}`;
const LAY = /* glsl */ `varying vec2 v;uniform sampler2D uT;uniform vec2 uSize;
void main(){vec2 p=v*uSize-.5,i=floor(p),f=p-i;f=f*f*(3.-2.*f);gl_FragColor=texture2D(uT,(i+.5+f)/uSize);}`;

function tubeGeometry() {
  const at = [], index = [], pick = Array.from({ length: RINGS }, (_, i) => Math.round(((COUNT - 1) * i) / (RINGS - 1)));
  for (const i of pick) for (let s = 0; s < SIDES; s++) at.push((s / SIDES) * 2 * Math.PI, i, 0);
  const low = at.length / 3; at.push(0, 0, -1, 0, COUNT - 1, -1);
  for (let r = 0; r < RINGS - 1; r++) for (let s = 0; s < SIDES; s++) { const a = r * SIDES + s, b = r * SIDES + ((s + 1) % SIDES), c = a + SIDES, d = b + SIDES; index.push(a, c, b, b, c, d); }
  for (let s = 0; s < SIDES; s++) { index.push(low, s, (s + 1) % SIDES); const o = (RINGS - 1) * SIDES; index.push(low + 1, o + ((s + 1) % SIDES), o + s); }
  const box = at.length / 3; for (let i = 0; i < 8; i++) at.push(i & 1, (i >> 1) & 1, 1 + (i >> 2) * 0.4);
  for (const f of [[0, 2, 1, 1, 2, 3], [4, 5, 6, 5, 7, 6], [0, 1, 4, 1, 5, 4], [2, 6, 3, 3, 6, 7], [0, 4, 2, 2, 4, 6], [1, 3, 5, 3, 7, 5]]) index.push(...f.map((i) => box + i));
  const quad = at.length / 3; at.push(-1, 0, 2, 1, 0, 2, 1, 1, 2, -1, 1, 2); index.push(quad, quad + 1, quad + 2, quad, quad + 2, quad + 3);
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(at, 3)); g.setIndex(new BufferAttribute(new Uint16Array(index), 1)); return g;
}

export class ColumnView {
  constructor({ noise, billows, air = '', uniforms = {} }) {
    this.data = new Float32Array(COUNT * ROWS * 4); this.table = new DataTexture(this.data, COUNT, ROWS, RGBAFormat, FloatType); Object.assign(this.table, { minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false }); this.table.needsUpdate = true;
    const v3 = () => ({ value: new Vector3() }), v4 = () => ({ value: new Vector4() });
    this.u = { uCol: { value: this.table }, uNoise: { value: billows }, uSpan: v4(), uLobe: { value: Array.from({ length: LOBES }, () => new Vector4()) }, uLobeBox: { value: [new Vector4(), new Vector4()] }, uBox: null, uSun: v3(), uSkyUp: v3(), uSkyDown: v3(), uFireAt: v3(), uFire: v3(), uWispy: { value: new Vector4(1, 0, 0, 0.001) }, uEyeAt: v3(), uWhole: v4(), uRay: { value: null }, uBase: v3(), uK: { value: 1 }, uSceneDepth: { value: null }, uDepthTo: v4(), uSmall: { value: new Vector2(1, 1) }, uAhead: v3(), ...uniforms };
    this.u.uBox = this.u.uLobeBox;
    this.mesh = new Mesh(tubeGeometry(), new ShaderMaterial({ name: 'rocket-smoke', uniforms: this.u, vertexShader: VERT, fragmentShader: frag(air), blending: NoBlending, side: DoubleSide, depthTest: true, depthWrite: true })); this.mesh.frustumCulled = false;
    this.scene = new Scene().add(this.mesh); this.flame = new Flame(noise); this.flame2 = new Flame(noise); this.fire = new Scene().add(this.flame.mesh, this.flame2.mesh); this.homeAt = { x: 0, z: 0 };
    this.small = new WebGLRenderTarget(2, 2, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: true });
    const tri = new BufferGeometry().setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.lay = new Mesh(tri, new ShaderMaterial({ name: 'rocket-lay', uniforms: { uT: { value: this.small.texture }, uSize: { value: new Vector2(1, 1) } }, vertexShader: 'varying vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: LAY, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: SrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor, depthTest: false, depthWrite: false })); this.lay.frustumCulled = false;
    this.over = new Scene().add(this.lay); this.flat = new OrthographicCamera(); this.black = new Color(0, 0, 0); this.was = new Color(); this.sun = [0, 1, 0]; this.deg = 45; this.base = null; this.gain = 1; this.q = {}; this.at = new Vector3(); this.down = new Vector3(); this.side = new Vector3(); this.span = { y0: 0, y1: 1 }; this.lit = 0; this.scale = 0.5; this.floorSun = [0, 0, 0]; this.skyLight = 1; this.reach = 1; this.bent = null; this.fireGain = 1;
  }
  /** base: the pad in the scene as it is drawn; k: the map's stretch; earth.drop(x, z): what the curve takes. */
  place(base, k, earth) { this.u.uBase.value.copy(base); this.u.uK.value = k; for (const f of [this.flame, this.flame2]) { f.u.uBase.value.copy(base); f.u.uK.value = k; } const at0 = earth.drop(0, 0); this.bent = (x, z) => earth.drop(x, z) - at0; }
  /** Asks for its programs; true when all of them have linked. */
  linked(ask, target) { return [ask(this.scene, this.small), ask(this.over, target), ask(this.fire, target)].every(Boolean); }
  /** sun: toward it (east, up, south); deg: its height; up, down: the shade's light (radiance); ground: the sun's light at the ground if the game knows better. */
  light({ sun, deg, up, down, gain = 1, ground = null, fire = 1 }) { this.sun = sun; this.deg = deg; this.gain = gain; this.base = ground; this.fireGain = fire; this.skyLight = up[1] * Math.PI; this.u.uSun.value.fromArray(sun); this.u.uSkyUp.value.fromArray(up).multiplyScalar(gain); this.u.uSkyDown.value.fromArray(down).multiplyScalar(gain); }
  /** The sun's light so high over the ground. From up there it still stands over the edge of the Earth when the land has been dark for a quarter of an hour. */
  sunAt(y, out = [0, 0, 0]) {
    // Gas reaches high up, dust does not: a ray that grazes the Earth eight kilometres up turns red, but it arrives.
    const e = (this.deg * Math.PI) / 180, d = Math.max(this.deg, 0), slant = 1 / (Math.sin((d * Math.PI) / 180) + 0.50572 * (d + 6.07995) ** -1.6364), dusty = Math.min(slant * 1.02, 85); let gas, dust, seen = 1;
    if (this.deg >= 0) { gas = slant * thin(y); dust = dusty * Math.exp(-y / 1500); } else { const low = (EARTH + y) * Math.cos(e) - EARTH; seen = Math.min(1, Math.max(0, (low + 900) / 2600)); gas = Math.max(0, 76 * Math.exp(-Math.max(0, low) / 7600) - 38 * thin(y)); dust = 150 * Math.exp(-Math.max(0, low) / 1500); }
    const own = this.base && this.deg > 0 ? Math.min(1, this.deg / 2) : 0;
    for (let i = 0; i < 3; i++) { out[i] = DAY[i] * Math.exp(-GAS[i] * gas - DUST[i] * dust) * seen; if (own) out[i] += (Math.min(DAY[i], this.base[i] * Math.exp(GAS[i] * (slant - gas) + DUST[i] * (dusty - dust))) - out[i]) * own; } return out;
  }
  /** t: seconds since lift-off; eye: the camera, m from the pad; px: a pixel's width at one metre. */
  update({ t, wx, wz, eye, px, end = 105, back = null }) {
    const { u } = this, a = ascent(t, this.q), flying = t < end, sun = [0, 0, 0]; this.t = t;
    const s = (this.span = columnAt(Math.max(0.1, t), wx, wz, this.data, end, this.bent)); u.uSpan.value.set(s.y0, s.y1, t > 4 ? 1 : 0, t);
    for (let j = 0; j < COUNT; j++) { const o = COUNT * 12 + j * 4; if (j % 8 === 0 || j === COUNT - 1) this.sunAt(Math.max(0, s.y0 + (s.y1 - s.y0) * (j / (COUNT - 1)) ** BEND), sun); for (let i = 0; i < 3; i++) this.data[o + i] = sun[i] * this.gain; }
    this.table.needsUpdate = true; this.sunAt(0, this.floorSun); if (this.bent) this.homeAt.sunk = -this.bent(this.homeAt.x, this.homeAt.z); trenchAt(t, wx, wz, u.uLobe.value, u.uLobeBox.value, this.homeAt); u.uEyeAt.value.copy(eye); u.uWispy.value.w = px * 1.6; u.uWispy.value.y = Math.max(2, t); u.uWispy.value.z = t > 222 ? 0.85 * Math.max(0, 1 - Math.max(0, t - 240) / 24) : Math.max(0, 1 - Math.max(0, t - 45) / 120);
    const v = Math.hypot(a.vx, a.vy, a.vz); if (v > 3) this.down.set(-a.vx / v, -a.vy / v, -a.vz / v).lerp(this.at.set(0, -1, 0), Math.max(0, 1 - v / 40)).normalize(); else this.down.set(0, -1, 0);
    this.at.set(a.x, a.y - (this.bent?.(a.x, a.z) ?? 0), a.z); this.side.set(-this.down.z, 0, this.down.x); if (this.side.lengthSq() < 1e-4) this.side.set(0.88, 0, 0.47); this.side.normalize();
    const air = thin(a.y), solids = flying && t > -0.2 && t < 72 ? Math.min(1, (72 - t) / 2) : 0, liquid = flying && t > -3 ? Math.min(1, (t + 3) / 1.2) : 0, power = 0.55 * liquid + 1.1 * solids; this.power = power;
    this.flame.set({ t, at: this.at, down: this.down, side: this.side, thin: 1 - air, solids, liquid, gain: 2.6 * this.gain * this.fireGain, cut: a.y + 4, long: 120 + 150 * Math.min(1, v / 240) }); this.flame.u.uEyeAt.value.copy(eye);
    if (t > 109 && t < 330) this.flame.set({ t, at: this.at, down: this.down, side: this.side, thin: 1, solids: 0, liquid: 0.5 * Math.min(1, (t - 109) / 1.5), gain: 2.6 * this.gain * this.fireGain, long: 190, throat: 1.7 });
    const lit = back && back.burn > 0.01; this.flame2.mesh.visible = !!lit; this.flame2.u.uEyeAt.value.copy(eye);
    if (lit) { this.at2 ??= new Vector3(); this.down2 ??= new Vector3(); this.at2.set(back.x, back.y - (this.bent?.(back.x, back.z) ?? 0), back.z); this.down2.set(-back.nx, -back.ny, -back.nz); const one = back.y < 9000; this.flame2.set({ t, at: this.at2, down: this.down2, side: this.side, thin: 1 - thin(back.y), solids: 0, liquid: back.burn, gain: 2.9 * this.gain * this.fireGain, long: one ? 62 : 120, throat: one ? 1.5 : 2.6, cut: back.y - (this.homeAt.y || 0) + 1 }); }
    if (lit && t > 200) { this.at.copy(this.at2); this.down.copy(this.down2); this.power = 0.32 * back.burn; }
    u.uFireAt.value.copy(this.at).addScaledVector(this.down, t > 200 ? 9 : 45); u.uFire.value.set(1, 0.6, 0.27).multiplyScalar(1.9 * this.power * this.gain * this.fireGain * (0.94 + 0.06 * Math.sin(t * 31) * Math.sin(t * 17.3)));
    // Inside, or with the eye so near that the front of what holds it is cut away: the whole picture is walked through.
    let near = 1e9; for (let j = 0; j < COUNT; j += 3) { const y = s.y0 + (s.y1 - s.y0) * (j / (COUNT - 1)) ** BEND, o = j * 4; near = Math.min(near, Math.hypot(this.data[o] - eye.x, y - eye.y, this.data[o + 1] - eye.z) - this.data[o + 2] * 1.2); }
    const [lo, hi] = u.uLobeBox.value; if (lo.w > 0) near = Math.min(near, Math.hypot(Math.max(lo.x - eye.x, eye.x - hi.x, 0), Math.max(lo.y - eye.y, eye.y - hi.y, 0), Math.max(lo.z - eye.z, eye.z - hi.z, 0)));
    this.inside = near < 30; this.distance = near;
  }
  render(gl, camera, target, { width, height, depth = null }) {
    const { u, small } = this, tan = 1 / camera.projectionMatrix.elements[5];
    // How much of the picture is smoke, roughly: near it is drawn at a third of its size, far away at its full one.
    const reach = Math.max(10, this.distance), wide = Math.min(1, 95 / (reach * tan)) * height, area = this.inside ? width * height : Math.min(width * 0.6, wide * 1.6) * height, dear = u.uLobeBox.value[0].w > 0 ? Math.min(1, Math.max(0, (1500 - reach) / 900)) : 0, want = Math.min(1, Math.max(0.3, Math.sqrt((WORK * (1 - 0.3 * dear)) / area))); // twelve puffs cost more than one tube
    this.scale += Math.abs(want - this.scale) > 0.08 ? want - this.scale : 0; const w = Math.max(2, Math.round(width * this.scale)), h = Math.max(2, Math.round(height * this.scale)); if (small.width !== w || small.height !== h) small.setSize(w, h);
    u.uWispy.value.w *= 1 / this.scale; u.uSmall.value.set(1 / w, 1 / h); this.lay.material.uniforms.uSize.value.set(w, h); u.uWhole.value.set(this.inside ? 1 : 0, 0.5, 0, 0); u.uRay.value = (this.ray ??= camera.projectionMatrix.clone()); { const e = (this.turned ??= camera.matrixWorld.clone()).copy(camera.matrixWorld), p = camera.projectionMatrix.elements, m = camera.matrixWorld.elements, k = u.uK.value; e.setPosition(0, 0, 0); this.ray.multiplyMatrices(e, camera.projectionMatrixInverse); u.uAhead.value.set(-m[8] * k, -m[9], -m[10] * k); u.uSceneDepth.value = depth; if (camera.reversedDepth) u.uDepthTo.value.set(p[14], p[10], 0, depth ? 1 : 0); else u.uDepthTo.value.set(p[14] / 2, (p[10] - 1) / 2, 0, depth ? 1 : 0); }
    const { autoClear } = gl, alpha = gl.getClearAlpha(); gl.getClearColor(this.was); gl.autoClear = false; gl.setRenderTarget(small); gl.setClearColor(this.black, 1); gl.clear(true, true, false); gl.render(this.scene, camera); gl.setClearColor(this.was, alpha);
    gl.setRenderTarget(target); gl.render(this.over, this.flat); if (this.flame.mesh.visible || this.flame2.mesh.visible) { gl.render(this.fire, camera); this.mark(camera); } gl.autoClear = autoClear;
  }
  /** Tells the lens where the flames stand in the picture (image/lens.js). By night they keep all their weight: there they light the air. */
  mark(camera) {
    const base = this.u.uBase.value, k = this.u.uK.value, day = Math.min(1, Math.max(0, (this.deg + 6) / 7)), at = (this.point ??= new Vector4()); flames.counts = 1 + (0.035 - 1) * day;
    [this.flame, this.flame2].forEach((f, i) => {
      flames.wide[i] = 0; if (!f.mesh.visible) return; const { uAt: { value: a }, uDown: { value: d }, uShape: { value: shape } } = f.u; let far = Infinity;
      for (const e of [0, 1]) { const s = e * 1.15 * shape.w; // and the smoke that glows behind it
        at.set(base.x + (a.x + d.x * s) * k, base.y + a.y + d.y * s, base.z + (a.z + d.z * s) * k, 1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix); if (at.w < 1) return;
        far = Math.min(far, at.w); flames.line[i][e ? 'z' : 'x'] = at.x / at.w / 2 + 0.5; flames.line[i][e ? 'w' : 'y'] = at.y / at.w / 2 + 0.5; }
      flames.wide[i] = (0.7 * shape.y * (1 + 0.5 * shape.z) * k * camera.projectionMatrix.elements[5]) / far;
    });
  }
  dispose() { this.table.dispose(); this.small.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.lay.geometry.dispose(); this.lay.material.dispose(); this.flame.dispose(); this.flame2.dispose(); }
}
