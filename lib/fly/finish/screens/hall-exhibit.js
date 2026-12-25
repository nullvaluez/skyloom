import { ROOM_GLSL } from './hall-room.js';

/**
 * The aircraft in the hall's light. Its materials stay AIRCRAFT's; on the exhibit they learn where the room ends: inside,
 * the shade comes from the room (hall-probe.js) and the sun only through doors and panes; past the door sill the open air
 * takes over, so on the way out the daylight runs along the hull from nose to tail.
 */
const VERTEX = /* glsl */ `#include <project_vertex>
vHall = (uStageInv * (modelMatrix * vec4(transformed, 1.))).xyz;`;
// Before the environment is added: the game's own shadows replace the text of the light loop above it.
const LIGHT = /* glsl */ `
float hallSun = 0.;
float hallOut = smoothstep(uRoomEnds.x + 1., uRoomEnds.x - 3., vHall.z);
{
  vec3 q; float t;
  float through = mix(roomLeave(vHall, uSunDir, .0094, q, t), 1., hallOut);
  reflectedLight.directDiffuse *= through;
  reflectedLight.directSpecular *= through;
  #ifdef USE_CLEARCOAT
    clearcoatSpecularDirect *= through;
  #endif
  hallSun = dot(reflectedLight.directDiffuse + reflectedLight.directSpecular, vec3(.2126, .7152, .0722));
  // The pendants, one by one: light on the paint and a small bright bell in its shine.
  vec3 n = (vec4(normal, 0.) * viewMatrix).xyz, v = normalize(uHallEye - vHall);
  n.y /= length(viewMatrix[1].xyz); // TRUE_SCALE
  n = normalize(n * uToRoom);
  float lamps = 0., glint = 0., a = pow2(max(material.roughness, .16)), c = pow2(.26);
  #ifdef USE_CLEARCOAT
    a = c;
  #endif
  for (int i = 0; i < HALL_LAMPS; i++) {
    vec3 l = uBulb[i] - vHall; float d2 = dot(l, l); l *= inversesqrt(d2);
    float e = max(dot(n, l), 0.) * smoothstep(.2, .55, l.y) / (d2 + .1);
    lamps += e;
    float nh = max(dot(n, normalize(l + v)), 0.), k = nh * nh * (a * a - 1.) + 1.;
    glint += e * a * a / (k * k);
  }
  lamps *= uBulbPower * (1. - hallOut); glint *= uBulbPower * (1. - hallOut);
  reflectedLight.directDiffuse += uHallLamp * lamps * RECIPROCAL_PI * material.diffuseContribution;
  reflectedLight.directSpecular += uHallLamp * glint * .012;
}
irradiance *= hallOut;
#include <lights_fragment_maps>
#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
{
  vec3 roomLight = getIBLIrradiance( normal );
  iblIrradiance = roomLight * (1. - hallOut);
  float sky = mix(1., .5, hallOut);
  radiance *= sky;
  #ifdef USE_CLEARCOAT
    clearcoatRadiance *= sky;
  #endif
}
#endif`;
// The scene's alpha says how much of a pixel is not the sun's: SKY lays the clouds' shadow on the rest. Lamps are not the sun.
const GAIN = /* glsl */ `hallSun /= max(dot(outgoingLight, vec3(.2126, .7152, .0722)), 1e-5);
outgoingLight *= mix(uGain, vec3(1.), hallOut);
#include <opaque_fragment>
#ifdef FLY_IMAGE
  gl_FragColor.a = 2. * float(FLY_MOVER) + clamp(1. - hallSun, 0., .996);
#endif`;

/** What the exhibit's shaders share with the hall's. */
export const exhibitUniforms = (u) => ({ uStageInv: u.uStageInv, uSunDir: u.uSunDir, uHallLamp: u.uLamp, uHallEye: u.uEye, uToRoom: u.uToRoom, uBulb: u.uBulb, uBulbPower: u.uBulbPower, uGain: u.uGain, uRoom: u.uRoom, uRoomEnds: u.uRoomEnds, uRoofLight: u.uRoofLight, uDoor: u.uDoor, uDoorFront: u.uDoorFront });

/** Teach every opaque lit material under `root` the room; returns the materials that take its environment map. */
export function enterHall(root, uniforms) {
  const lit = new Set();
  root.traverse((o) => {
    for (const m of o.isMesh ? [o.material].flat() : []) {
      if (!m?.isMeshStandardMaterial || lit.has(m)) continue;
      lit.add(m);
      if (m.userData.hall) continue;
      m.userData.hall = true;
      if (!m.transparent) m.defines = { ...m.defines, HALL_LAMPS: uniforms.uBulb.value.length };
      const before = m.onBeforeCompile, key = m.customProgramCacheKey();
      m.onBeforeCompile = (shader, gl) => {
        before.call(m, shader, gl);
        if (m.transparent) { m.userData.glint = shader.uniforms; return; } // a canopy: hall-set.js hands it the sun
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uStageInv;\nvarying vec3 vHall;').replace('#include <project_vertex>', VERTEX);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>\nvarying vec3 vHall;\nuniform vec3 uSunDir, uGain, uHallLamp, uHallEye, uBulb[HALL_LAMPS];\nuniform mat3 uToRoom;\nuniform float uBulbPower;\n${ROOM_GLSL}`)
          .replace('#include <lights_fragment_maps>', LIGHT).replace('#include <opaque_fragment>', GAIN);
      };
      m.customProgramCacheKey = () => `${key}|hall`;
      m.needsUpdate = true;
    }
  });
  return [...lit];
}
