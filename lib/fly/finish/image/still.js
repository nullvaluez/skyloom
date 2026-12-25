import { Vector4 } from 'three';
import { Quad } from './quad.js';
import { flyView } from './view.js';

/**
 * A held picture. Nothing moves between its samples, so they are simply added
 * up: each at another place in the pixel, and with an open aperture through
 * another point of the lens, which is what depth of field is.
 */
const GATHER = /* glsl */ `
layout(location=1) out vec4 oSide;
uniform sampler2D uColor,uTag,uPast,uSide;uniform vec4 uRes,uJit;uniform float uMost; // render, output px; jitter; samples the picture so far counts for at most, 0: start anew
void main(){
  vec2 q=vUv*uRes.xy-uJit.xy,k=uRes.zw/uRes.xy;ivec2 i=ivec2(floor(q)),top=ivec2(uRes.xy)-1,p=ivec2(gl_FragCoord.xy);
  vec3 sum=vec3(0.);float w=1e-5,body=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    ivec2 n=clamp(i+ivec2(x,y),ivec2(0),top);vec2 d=(vec2(i+ivec2(x,y))+.5-q)*k;float g=exp(-2.4*dot(d,d));vec3 c=min(max(texelFetch(uColor,n,0).rgb,0.),65504.);
    sum+=c*g;w+=g;float a=texelFetch(uTag,n,0).a;body+=a>=2.&&a<16.?g:0.;
  }
  vec4 past=texelFetch(uPast,p,0);float had=min(past.a*32.,uMost),all=had+w;
  oColor=vec4((past.rgb*had+sum)/all,all/32.); // the rebuild may go on from here: it reads the same alpha
  oSide=vec4((texelFetch(uSide,p,0).r*had+body)/all,.5,.5,1.);
}`;

/** Photo mode's own dials: the aperture that is open, or null, and what the running frame offers the shutter. */
export const photoCamera = { lens: null, take: null };
/** lens: { radiusM, focusM } or null. The picture gathers it as soon as the view rests. */
export function setPhotoLens(lens) { photoCamera.lens = lens?.radiusM > 0 ? lens : null; }
/** One finished picture of the present view as a 2D canvas: { width, height, samples = 64, lens, fovDeg (vertical) }. The world must be held. */
export function renderStill(options) {
  return photoCamera.take ? photoCamera.take(options) : Promise.reject(new Error('The camera is not ready.'));
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** Sample i of a round lens, evenly spread whatever number one stops at. */
export function lensPoint(i) {
  const r = Math.sqrt((0.5 + i * 0.7548776662) % 1), a = i * GOLDEN;
  return [r * Math.cos(a), r * Math.sin(a)];
}

/** Look through a point of the lens, metres off its middle: what lies focusM away stays where it is. Undo with the returned function. */
export function throughLens(camera, { radiusM, focusM }, i) {
  const [x, y] = lensPoint(i), dx = x * radiusM, dy = y * radiusM, m = camera.matrixWorld.elements, p = camera.projectionMatrix.elements;
  const place = camera.position.clone(), p8 = p[8], p9 = p[9], inverse = camera.projectionMatrixInverse.clone();
  camera.position.x += m[0] * dx + m[4] * dy; camera.position.y += m[1] * dx + m[5] * dy; camera.position.z += m[2] * dx + m[6] * dy;
  p[8] -= (p[0] * dx) / focusM; p[9] -= (p[5] * dy) / focusM;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  return () => { camera.position.copy(place); p[8] = p8; p[9] = p9; camera.projectionMatrixInverse.copy(inverse); camera.updateMatrixWorld(); };
}

export function createStill() {
  const u = (value) => ({ value });
  const uniforms = { uColor: u(null), uTag: u(null), uPast: u(null), uSide: u(null), uRes: u(new Vector4()), uJit: u(new Vector4()), uMost: u(0) };
  const quad = new Quad('FlyStill', GATHER, uniforms);
  return {
    quad,
    /** most: how many samples the picture so far counts for at most; 0 starts anew. */
    gather(gl, { color, scene, history, target, most }) {
      const v = flyView;
      uniforms.uColor.value = color; uniforms.uTag.value = scene.texture; uniforms.uMost.value = most;
      [uniforms.uPast.value, uniforms.uSide.value] = history.textures;
      uniforms.uRes.value.set(v.renderW, v.renderH, v.outW, v.outH); uniforms.uJit.value.set(v.jitter.x, v.jitter.y, 0, 0);
      quad.render(gl, target);
    },
    dispose() { quad.dispose(); },
  };
}
