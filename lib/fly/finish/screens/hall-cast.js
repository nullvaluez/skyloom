import { DepthTexture, DoubleSide, FloatType, LinearFilter, Matrix4, MeshDepthMaterial, NearestFilter, OrthographicCamera, RedFormat, UnsignedByteType, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { Quad } from '../image/quad.js';
import { linked, shown } from '../pace/when-linked.js';
import { aim, drawAside } from './hall-draw.js';

/**
 * The aircraft's shade on the floor, worked out from its own shape: how much of the lamps, of either door and of the
 * glazing each place of the floor still sees past it, and the shadow it throws in the sun. Both are drawn again only
 * when the aircraft or the sun has moved.
 */
const HEAD = 'uniform sampler2D uDepth;uniform vec4 uBox;float at(vec2 uv){float d=textureLod(uDepth,uv,0.).r;d=REVERSED?1.-d:d;return d>=.99999?1e3:d*uBox.y+uBox.z;}\n';
const METRES = `${HEAD}void main(){oColor=vec4(at(vUv));}`;
// Straight up from the floor uDepth holds the lowest point of the aircraft: a ray that has climbed past it was stopped by it.
const UNDER = `${HEAD}
float free(vec2 p,vec3 d){
  float reach=uBox.x*2.2,s=uBox.x*.004;
  for(int i=0;i<22;i++){
    vec3 q=vec3(p,0.)+d*s;vec2 uv=q.xy/uBox.x*.5+.5;
    if(s>reach||max(abs(uv.x-.5),abs(uv.y-.5))>.5)break;
    if(at(uv)<=q.z)return 0.;
    s*=1.36;
  }
  return 1.;
}
void main(){
  vec2 p=(vUv*2.-1.)*uBox.x;float all=0.;vec2 door=vec2(0.),sum=vec2(0.);
  for(int i=0;i<96;i++){float r=sqrt((float(i)+.5)/96.),a=float(i)*2.399963;all+=free(p,vec3(cos(a)*r,sin(a)*r,sqrt(1.-r*r)));}
  for(int i=0;i<40;i++){
    float az=(fract(float(i)*.618034)-.5)*1.7,el=mix(.03,.42,(float(i)+.5)/40.),w=sin(el);
    vec3 d=vec3(sin(az)*cos(el),cos(az)*cos(el),sin(el));
    door+=w*vec2(free(p,d),free(p,d*vec3(1.,-1.,1.)));sum+=w;
  }
  door/=sum;all/=96.;
  float edge=smoothstep(1.,.86,max(abs(vUv.x*2.-1.),abs(vUv.y*2.-1.)));
  oColor=mix(vec4(1.),vec4(all,door,all),edge);
}`;

const plain = new MeshDepthMaterial({ side: DoubleSide });
const view = new Matrix4(), toSun = new Vector3(), right = new Vector3(), up = new Vector3(), centre = new Vector3();

export class AircraftShade {
  constructor(gl) {
    const defines = { REVERSED: String(gl.state.buffers.depth.getReversed()) };
    const box = () => ({ uDepth: { value: null }, uBox: { value: new Vector4() } });
    this.cam = new OrthographicCamera();
    this.cam.matrixAutoUpdate = this.cam.matrixWorldAutoUpdate = false;
    this.from = new WebGLRenderTarget(1024, 1024, { depthTexture: new DepthTexture(1024, 1024, FloatType) });
    this.under = new WebGLRenderTarget(320, 320, { type: UnsignedByteType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
    this.cast = new WebGLRenderTarget(1024, 1024, { type: FloatType, format: RedFormat, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter });
    this.quads = { under: new Quad('HallUnder', UNDER, box(), { defines }), cast: new Quad('HallCast', METRES, box(), { defines }) };
    this.ready(gl); // begun before the first look
    this.sun = new Vector3();
    this.of = null; // whose shade it is
  }

  ready(gl) { return [linked(gl, this.quads.under.scene, this.cam, this.under), linked(gl, this.quads.cast.scene, this.cam, this.cast)].every(Boolean); }

  /** False: a program is still linking, and there is no picture. */
  shoot(gl, aircraft, group, range) {
    const { cam } = this;
    const swapped = [];
    aircraft.traverse((o) => {
      if (!o.isMesh) return;
      if (o.material.transparent) { if (o.visible) { o.visible = false; swapped.push([o]); } return; }
      swapped.push([o, o.material]);
      o.material = o.customDepthMaterial ?? plain;
    });
    cam.near = 0;
    cam.far = range;
    cam._reversedDepth = gl.state.buffers.depth.getReversed();
    cam.updateProjectionMatrix();
    aim(cam, view, group);
    try {
      const ready = linked(gl, shown(aircraft), cam, this.from, aircraft);
      if (ready) drawAside(gl, aircraft, cam, this.from, 0, true);
      return ready;
    } finally {
      for (const [o, m] of swapped) { if (m) o.material = m; else o.visible = true; }
    }
  }

  finish(gl, quad, target, ...box) {
    quad.uniforms.uDepth.value = this.from.depthTexture;
    quad.uniforms.uBox.value.set(...box);
    const before = gl.getRenderTarget();
    quad.render(gl, target);
    gl.setRenderTarget(before);
  }

  /** `key` changes with everything that changes the shape. facts: aircraftFacts. */
  update(gl, key, aircraft, group, facts, u) {
    const { cam } = this;
    if (!this.ready(gl)) return;
    const size = 0.5 * Math.hypot(facts.lengthM, facts.spanM);
    const height = facts.heightM + facts.clearanceM + 3;
    const fresh = this.of !== key;
    if (fresh) {
      const r = 1.35 * size;
      Object.assign(cam, { left: -r, right: r, top: r, bottom: -r });
      // From a metre under the floor, looking up: right is x, up in the picture is z.
      view.set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, -1, 0, 0, 0, 1);
      if (!this.shoot(gl, aircraft, group, height)) return;
      this.finish(gl, this.quads.under, this.under, r, height, -1, 0);
      u.uUnder.value = this.under.texture;
      u.uUnderR.value = r;
      this.of = key;
    }
    toSun.copy(u.uSunDir.value);
    if (u.uSun.value.g <= 0) { u.uCastOn.value = 0; return; }
    if (!fresh && toSun.dot(this.sun) > 0.999999 && u.uCastOn.value) return;
    const r = 1.08 * size;
    Object.assign(cam, { left: -r, right: r, top: r, bottom: -r });
    right.set(toSun.z, 0, 1e-5 - toSun.x).normalize();
    up.crossVectors(toSun, right);
    centre.set(0, facts.clearanceM, 0);
    // Rows: right, up, toward the sun; the camera stands r metres up the ray.
    const row = (v, d) => [v.x, v.y, v.z, d - v.dot(centre)];
    view.set(...row(right, 0), ...row(up, 0), ...row(toSun, -r), 0, 0, 0, 1);
    if (!this.shoot(gl, aircraft, group, 2 * r)) return;
    this.finish(gl, this.quads.cast, this.cast, r, 2 * r, 0, 0);
    // The same for the shader: the square to -1..1, and metres along the ray.
    const m = u.uCastVP.value.copy(view).elements;
    for (const c of [0, 4, 8, 12]) { m[c] /= r; m[c + 1] /= r; m[c + 2] *= -1; }
    u.uCast.value = this.cast.texture;
    u.uCastOn.value = 1 / (2 * r);
    this.sun.copy(toSun);
  }

  dispose() {
    this.from.depthTexture.dispose();
    for (const t of [this.from, this.under, this.cast]) t.dispose();
    for (const q of Object.values(this.quads)) q.dispose();
  }
}
