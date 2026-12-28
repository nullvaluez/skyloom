import { FloatType, NearestFilter, RedFormat, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { Quad } from './quad.js';

/**
 * The eye gets used to what it sees. skylight.js sets the exposure of the
 * hour; this adds a few tenths of a stop for the place one looks at: out of a
 * cloud into the sun, under a bridge, from a dark sea to a floodlit apron. One
 * pixel holds the correction in stops; nothing is read back.
 */
const SHARE = 0.6, SNOW = 0.85, CLOSE_S = 0.5, OPEN_S = 1.2; // how much of the difference it takes up, and at night towards darker: snow under the moon stays night; seconds towards darker, towards brighter
const CAP = 2; // stops over the usual level: the moon's path on a river is brighter, but it is no reason to put a city's lights out
const METER = /* glsl */ `
uniform sampler2D uFrom,uWas;uniform vec4 uLevel;uniform vec3 uMeter;uniform vec3 uFollow; // the hour's usual level, lowest, highest correction, in stops; exposure / middle grey. How far to go this frame, down, up; share downwards
void main(){
  ivec2 n=textureSize(uFrom,0);vec2 sum=vec2(1e-6);float cap=exp2(uLevel.x+${CAP.toFixed(1)});
  // Each texel is a wide patch of the picture. Bright patches count by their brightness: a floodlit wall blinds, a dark cabin does not.
  for(int y=0;y<n.y;y++)for(int x=0;x<n.x;x++){float l=clamp(dot(texelFetch(uFrom,ivec2(x,y),0).rgb,uMeter)*uLevel.w,1e-3,cap);sum+=vec2(l*l,l);}
  float off=uLevel.x-log2(max(sum.x/sum.y,1e-4)),want=clamp((off<0.?uFollow.z:${SHARE})*off,uLevel.y,uLevel.z),was=texelFetch(uWas,ivec2(0),0).r;
  oColor=vec4(mix(was,want,want<was?uFollow.x:uFollow.y));
}`;

export function createEye() {
  const pair = [0, 1].map(() => new WebGLRenderTarget(1, 1, { type: FloatType, format: RedFormat, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter }));
  pair.forEach((t) => { t.texture.name = 'fly-eye'; });
  const quad = new Quad('FlyEye', METER, { uFrom: { value: null }, uWas: { value: null }, uLevel: { value: new Vector4() }, uFollow: { value: new Vector3() }, uMeter: { value: new Vector3() } });
  let at = 0;
  return {
    quad,
    get texture() { return pair[at].texture; },
    target: () => pair[at],
    /** dark: 1 at night. Then it measures what the moon lights, blue, and not the lamps, yellow: snow under the moon must not turn to day, and a city's windows are no reason to close.
        from: the widest glare level. usual: what the meter reads on an ordinary view of this hour, in stops over middle grey. */
    render(gl, { from, usual, lowest, highest, exposure, dark, dt, cut, by = quad }) { // by: another meter for the same one number (foot/world/sees.js)
      const u = by.uniforms;
      u.uFrom.value = from; u.uWas.value = pair[at].texture;
      u.uLevel.value.set(usual, lowest, highest, exposure / 0.18);
      u.uMeter.value.set(0.2126 - 0.4626 * dark, 0.7152 * (1 - dark), 0.0722 + 0.7678 * dark);
      // A held picture keeps its exposure; a cut is met with an eye that is used to it.
      const share = SHARE + (SNOW - SHARE) * dark;
      if (dt <= 0) u.uFollow.value.set(0, 0, share); else if (cut) u.uFollow.value.set(1, 1, share);
      else u.uFollow.value.set(1 - Math.exp(-dt / CLOSE_S), 1 - Math.exp(-dt / OPEN_S), share);
      at ^= 1;
      by.render(gl, pair[at]);
    },
    dispose() { for (const t of pair) t.dispose(); quad.dispose(); },
  };
}
