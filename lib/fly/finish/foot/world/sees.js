import { Vector3, Vector4 } from 'three';
import { Quad } from '../../image/quad.js';
import { graphicsReviewOn } from '../../../satellite-visuals.js';
import { clamp, mix } from '../calc.js';

/**
 * What the eye of somebody on his feet makes of the light. In flight the hour sets the exposure and the widest patches of the picture move it by a few
 * tenths of a stop (image/eye.js); the sky is most of what one sees. Down there one looks at a street, a wall, one's own feet: the meter asks those,
 * the middle more than the rim and the sky hardly, and may open twice as far as in the air: a pavement between towers is grey, not a black hole, and
 * the sunny street at its end burns out. By night little changes: what is dark is dark. It keeps its one number where the flight's eye keeps it, so
 * nothing jumps when the one takes over from the other.
 */
export const SEES = {
  usual: 0.05, // what a street or a yard in a low sun reads, stops from middle grey, the sky left out (F/world/tools/reads.mjs on pictures of the game: -.13 to -.35; a pavement in the shade of towers -.5 to -.7, a snowfield .9)
  share: [1.1, 0.5], open: 1.65, shut: 0.5, // how much of the difference the eye takes up, where it is dark and where it is bright: snow stays white; stops at most, by day
  night: { usual: -1.9, share: [0.1, 0.85], open: 0.1, shut: 0.9 }, // after dark it does not open: what no lamp lights is black, and beside a bright shop the ground is blacker still
  sky: 0.1, // what a look at the sky counts
};
const METER = /* glsl */ `
uniform sampler2D uFrom,uWas,uSharp,uDepth;uniform vec4 uLevel,uOwn;uniform vec3 uMeter,uFollow;uniform vec3 uMost; // as image/eye.js; down, usual, share up, turn; stops up, down, share down
void main(){
  ivec2 n=textureSize(uFrom,0),big=textureSize(uSharp,0);vec2 sum=vec2(1e-6),own=vec2(1e-6);float cap=exp2(uLevel.x+2.);
  for(int y=0;y<n.y;y++)for(int x=0;x<n.x;x++){float l=clamp(dot(texelFetch(uFrom,ivec2(x,y),0).rgb,uMeter)*uLevel.w,1e-3,cap);sum+=vec2(l*l,l);}
  float off=uLevel.x-log2(max(sum.x/sum.y,1e-4)),want=clamp((off<0.?uFollow.z:.6)*off,uLevel.y,uLevel.z),was=texelFetch(uWas,ivec2(0),0).r,wide=float(big.x)/float(big.y);
  for(int i=0;i<LOOKS;i++){
    vec2 q=fract(vec2(.7548777,.5698403)*(float(i)+uOwn.w)),c=(q-vec2(.5,.46))*vec2(wide,1.);ivec2 p=ivec2(q*vec2(big));float d=texelFetch(uDepth,p,0).r;
    float w=exp(-3.2*dot(c,c))*(REVERSED?(d<=0.?SKY:1.):(d>=1.?SKY:1.));own+=vec2(w*log2(clamp(dot(texelFetch(uSharp,p,0).rgb,uMeter)*uLevel.w,4e-3,8.)),w);
  }
  float miss=uOwn.y-own.x/own.y;want=mix(want,clamp((miss>0.?uOwn.z:uMost.z)*miss,-uMost.y,uMost.x),uOwn.x);
  oColor=vec4(mix(was,want,want<was?uFollow.x:uFollow.y));
}`;

/** The numbers of the last pass for eyes down there, over those of the hour: o as image/display.js displayAt() gives it. Pure. */
export function seenBelow(o, down, dark) {
  const day = down * (1 - dark), night = down * dark;
  // From the air a large dark area steps up, a wood under a bright sky. For one who stands in it that is a grey veil over every shade: on photographs from
  // eye height a lawn in the shade reads L 14 to 31, a trunk 1 to 9; with the flight's numbers they were 35 to 42 (F/world/SEEN.md).
  o.lift = mix(mix(o.lift, 0.6, day), 0.15, night); o.liftAt = mix(mix(o.liftAt, -0.85, day), -2.2, night);
  o.room = mix(o.room, Math.max(o.room, 0.42), day);
  o.glare = mix(o.glare, 0.6 * o.glare, day);
  return o;
}

const review = graphicsReviewOn();
export function createSees(gl) {
  const v4 = () => ({ value: new Vector4() }), reversed = gl.state.buffers.depth.getReversed();
  const quad = new Quad('FlyEyeBelow', METER, { uFrom: { value: null }, uWas: { value: null }, uSharp: { value: null }, uDepth: { value: null }, uLevel: v4(), uOwn: v4(), uFollow: { value: new Vector3() }, uMeter: { value: new Vector3() }, uMost: { value: new Vector3(1, 1, 1) } }, { defines: { REVERSED: String(reversed), LOOKS: 192, SKY: SEES.sky.toFixed(3) } });
  let turn = 0;
  const sees = {
    quad, down: 0, dark: 0,
    /** From display.js, once a picture: the hour's numbers become his, and the meter knows the picture it looks at. */
    look(o, picked) {
      const { uniforms: u } = quad, d = sees.dark, by = (name, i) => (i === undefined ? mix(SEES[name], SEES.night[name], d) : mix(SEES[name][i], SEES.night[name][i], d));
      turn = (turn + 37) % 4096; u.uSharp.value = picked.texture; u.uDepth.value = picked.depthTexture;
      u.uOwn.value.set(sees.down * mix(1, 0.6, d), by('usual'), by('share', 0), turn); u.uMost.value.set(by('open'), by('shut'), by('share', 1));
      seenBelow(o, sees.down, sees.dark); if (review) Object.assign(o, globalThis.__flyFootWorld?.look); return o; // a review tries other numbers
    },
    /** Of a flight's shutter: nobody's eyes smear what they walk past. */
    get shutter() { return clamp(1 - 1.4 * sees.down, 0, 1); },
    dispose() { quad.dispose(); },
  };
  return sees;
}
