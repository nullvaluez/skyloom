/**
 * For what is drawn after the clouds (toNative) and stands far away: a lamp on a
 * bridge behind a rain cloud is hidden by it. Spread `uniforms` over the material's
 * own, put `glsl` into its vertex shader and multiply its light by flyVeil().
 */
const uniforms = { uFlyCloud: { value: null }, uFlyCloudAt: { value: null }, uFlyVeil: { value: 0 } };
export const cloudVeil = {
  uniforms,
  glsl: /* glsl */ `
uniform sampler2D uFlyCloud,uFlyCloudAt;uniform float uFlyVeil;
// What the clouds let through between the eye and a thing: its place on the screen (clip space), its distance in true metres.
float flyVeil(vec4 clip,float metres){
  vec2 uv=clip.xy/clip.w*.5+.5;if(uFlyVeil<.5||clip.w<=0.)return 1.;
  vec2 at=textureLod(uFlyCloudAt,uv,0.).xy;return mix(1.,textureLod(uFlyCloud,uv,0.).a,smoothstep(at.x,max(at.y,at.x+30.),metres));
}
`,
};
/** pass: the clouds of this frame, with `target` (light, transmittance) and `cloudDepth` (where they begin, where most of them is, m), or none that know it. */
export function showVeil(pass) {
  const known = !!pass?.cloudDepth;
  uniforms.uFlyVeil.value = known ? 1 : 0;
  uniforms.uFlyCloud.value = known ? pass.target.texture : null;
  uniforms.uFlyCloudAt.value = known ? pass.cloudDepth : null;
}
