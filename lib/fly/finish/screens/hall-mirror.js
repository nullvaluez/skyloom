import { DepthTexture, FloatType, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, RedFormat, Vector4, WebGLRenderTarget } from 'three';
import { Quad } from '../image/quad.js';
import { aim, drawAside, stageView } from './hall-draw.js';

/**
 * What stands on the floor, seen in the floor: the hall and the aircraft from below it, at half size, with every level of
 * blur. The world outside is not drawn again: a ray that a floor sends back always rises, so all it can meet out there is sky.
 */
const FRAGMENT = /* glsl */ `
layout(location=1) out vec4 oFar;
uniform sampler2D uColor,uDepth;uniform vec4 uP,uQ;uniform float uUnit;
void main(){
  ivec2 t=ivec2(gl_FragCoord.xy);float d=texelFetch(uDepth,t,0).r;
  bool there=REVERSED?d>0.:d<1.;
  float z=uP.w/((REVERSED?d:2.*d-1.)+uP.z);                 // toward the eye
  float far=there?uUnit*length(vec3((vUv*2.-1.+uQ.xy)/uP.xy,1.))*abs(z):0.;
  vec3 c=texelFetch(uColor,t,0).rgb;
  oColor=there?vec4(min(c,vec3(40.)),1.):vec4(0.);oFar=vec4(there?1./max(far,.05):0.);
}`;
const flip = new Matrix4().makeScale(1, -1, 1);
const view = new Matrix4();

export class HallMirror {
  constructor(gl) {
    this.cam = stageView();
    this.raw = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthTexture: new DepthTexture(1, 1, FloatType) });
    this.out = new WebGLRenderTarget(1, 1, { count: 2, type: HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
    this.out.textures[1].format = RedFormat;
    this.quad = new Quad('HallMirror', FRAGMENT, { uColor: { value: this.raw.texture }, uDepth: { value: this.raw.depthTexture }, uP: { value: new Vector4() }, uQ: { value: new Vector4() }, uUnit: { value: 1 } },
      { defines: { REVERSED: String(gl.state.buffers.depth.getReversed()) } });
  }

  /** Draws `hall` and the lights of `scene`, nothing else. `u`: the hall's uniforms. w, h: the picture's render size. */
  render(gl, scene, camera, projection, hall, u, k, w, h, jitter) {
    const { cam, raw, out, quad } = this;
    const size = [Math.max(8, w >> 1), Math.max(8, h >> 1)];
    if (raw.width !== size[0] || raw.height !== size[1]) { raw.setSize(...size); out.setSize(...size); }
    // Mirrored twice, in the floor and from side to side, so that front faces stay front faces.
    aim(cam, view.multiplyMatrices(camera.matrixWorldInverse, hall.matrixWorld).multiply(flip), hall);
    cam.projectionMatrix.copy(projection);
    for (const i of [0, 4, 8, 12]) cam.projectionMatrix.elements[i] *= -1;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    // Everything but the way down to the hall, and the lights.
    const hidden = [];
    for (let at = hall; at !== scene && at.parent; at = at.parent) {
      for (const o of at.parent.children) if (o !== at && o.visible && !o.isLight) { o.visible = false; hidden.push(o); }
    }
    const { background, matrixWorldAutoUpdate } = scene, on = u.uMirrorOn.value;
    scene.background = null;
    scene.matrixWorldAutoUpdate = false;
    u.uMirrorOn.value = 0;
    u.uBelow.value = 1;
    u.uEye.value.y *= -1;
    drawAside(gl, scene, cam, raw);
    u.uEye.value.y *= -1;
    u.uMirrorOn.value = on;
    u.uBelow.value = 0;
    scene.background = background;
    scene.matrixWorldAutoUpdate = matrixWorldAutoUpdate;
    for (const o of hidden) o.visible = true;

    const p = cam.projectionMatrix.elements;
    quad.uniforms.uP.value.set(p[0], p[5], p[10], p[14]);
    quad.uniforms.uQ.value.set(p[8], p[9], 0, 0);
    quad.uniforms.uUnit.value = 1 / k;
    if (!quad.render(gl, out)) { u.uMirrorOn.value = 0; return; }
    [u.uMirror.value, u.uMirrorFar.value] = out.textures;
    u.uMirrorOn.value = p[5] / 2;
    u.uScreen.value.set(w, h, jitter?.x ?? 0, jitter?.y ?? 0);
  }

  dispose() { this.raw.depthTexture.dispose(); this.raw.dispose(); this.out.dispose(); this.quad.dispose(); }
}
