/**
 * ONE WORLD LIGHT: the two post effects of the one law (light report §5
 * steps 4 and 5), used only on the ONE WORLD path (components/fly/Effects.jsx).
 *
 * OwAerialEffect — ONE haze. The physical aerial perspective from the
 * atmosphere's own volume (the same tables that draw the sky), along the true
 * metric ray, and the finite world melting into the exact sky behind it. No
 * living-air layer, no look boundary layer, no clarity cut, no exposure: the
 * weather belongs in the medium, exposure belongs to the next effect. The city
 * night lights stay here, on the ground pixel before the air in front of it
 * (FLY_ONE_WORLD.md ruling), through living-ground's own anchored edits.
 *
 * OwExposureEffect — exposure in one place: one multiply, immediately before
 * the display curve, after bloom (bloom's threshold is divided by it).
 */
import { Effect, EffectAttribute } from 'postprocessing';
import { Uniform, Vector2, Vector3 } from 'three';
import { CINEMA_GLSL, CINEMA_UNIFORMS } from '../cinema-frame.js';
import { PSKY_AERIAL_LOOKUP_GLSL } from '../sky-lite.js';
import { LIGHT_CONFIG } from './config.js';
import { LIVING_GROUND_ACTIVE, LIVING_GROUND_UNIFORMS, livingGroundAerial, updateLivingGround } from '../living-ground.js';
import { getEdgeFade, getBend } from '../toy-world/world-bend.js';
import { hazeGroundY } from '../cloud-calm.js';

/** The exposure the law asks for (written by the rig, read by OwExposureEffect). */
export const OW_EXPOSURE = new Uniform(1);
/** The weather's Mie extinction at the ground, per metre (written by the rig). */
export const OW_WEATHER_MIE = new Uniform(0);

// The living-ground anchors (lib/fly/living-ground.js) are the exact lines
// below: MAIN, AIR, PHYS_LIT, PHYS_OUT and LIVING_OUT. The last is the
// no-volume fallback (the physical branch returns before it).
const AERIAL_BASE = /* glsl */ `
const float OW_MIE_H = ${LIGHT_CONFIG.law.mieHeightM.toFixed(1)};
${CINEMA_GLSL}
${PSKY_AERIAL_LOOKUP_GLSL}
uniform float uTanHalfFov;
uniform vec3 uCamPos;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uCamZ;
uniform vec2 uBendCenter;
uniform float uBendK;
uniform float uGroundY;
uniform float uReverseDepth;
uniform float uMetricScale;
uniform vec2 uR25WorldFade;
const float uR25Exposure = 1.0;
// 0: night lights keep to the world's edge, dimmed by the air between (the
// ground itself fades to the haze over the last 40 % before the edge).
const vec4 uR25Mode = vec4(0.0);
uniform float uOwWeatherMie;
// The weather in the medium: the Mie extinction the overcast and the fog add
// to the clear air of the tables, falling off with height above the ground
// (scale height OW_MIE_H), integrated along the ray from the eye. The tables
// carry the clear air; this is only the weather's surplus.
float livingAirTransmission(float metres, float eyeH, float h) {
  if (uOwWeatherMie <= 0.0) return 1.0;
  float h0 = max(eyeH, 0.0);
  float a = exp(-h0 / OW_MIE_H), b = exp(-h / OW_MIE_H), dh = h - h0;
  float mean = abs(dh) > 1.0 ? OW_MIE_H * (a - b) / dh : a;
  return exp(-uOwWeatherMie * metres * mean);
}
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  if ( depth >= 0.999999 ) {
    outputColor = inputColor;
    return;
  }
  float d = uReverseDepth > 0.5 ? 1.0 - depth : depth;
  float viewZ = getViewZ( d );
  float linZ = -viewZ;
  vec2 ndc = uv * 2.0 - 1.0;
  vec3 viewPos = vec3( ndc.x * aspect * uTanHalfFov * linZ, ndc.y * uTanHalfFov * linZ, viewZ );
  vec3 world = uCamPos + uCamRight * viewPos.x + uCamUp * viewPos.y + uCamZ * viewPos.z;
  float dXZ = distance( world.xz, uBendCenter );
  float trueY = world.y + dXZ * dXZ * uBendK;
  float h = max( 0.0, trueY - uGroundY );
  vec3 metricRay = world - uCamPos;
  metricRay.xz /= uMetricScale;
    float transmission=livingAirTransmission(length(metricRay),uCamPos.y-uGroundY,h);
  vec3 apDir = normalize( metricRay );
  vec3 haze = cinemaSky( apDir );
  {
      vec3 apS,apT;
      pskyAerial(apDir,length(metricRay)*.001,apS,apT);
      vec3 lit=inputColor.rgb*apT+apS*uPskySunIllum+pskyNightAir(apDir)*(1.-apT);
      lit=mix(lit,haze,smoothstep(uR25WorldFade.x,uR25WorldFade.y,dXZ));
      outputColor=vec4(lit*uR25Exposure,inputColor.a);
      return;
  }
  vec3 transmittance = vec3( transmission );
    outputColor=vec4((inputColor.rgb*transmittance+haze*(1.-transmittance))*uR25Exposure,inputColor.a);
}
`;

const FADE_LINE = '      lit=mix(lit,haze,smoothstep(uR25WorldFade.x,uR25WorldFade.y,dXZ));\n';
// The weather's in-scatter is the sky in that direction (the veil included):
// applied to the ground before the world-end fade and before the night lights
// (living ground multiplies those by the same transmission).
function withWeather(text) {
  if (text.split(FADE_LINE).length !== 2) throw new Error('ONE WORLD LIGHT: the aerial world-fade line moved');
  return text.replace(FADE_LINE, `      lit=mix(haze,lit,transmission);\n${FADE_LINE}`);
}
const OW_AERIAL_TEXT = withWeather(livingGroundAerial(AERIAL_BASE, true));

const _feed = { camPos: [0, 0, 0], camZ: [0, 0, -1], tanHalfFov: 0.5 };

export class OwAerialEffect extends Effect {
  constructor() {
    super('OwAerialEffect', OW_AERIAL_TEXT, {
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map([
        ['uTanHalfFov', new Uniform(0.5)],
        ['uCamPos', new Uniform(new Vector3())],
        ['uCamRight', new Uniform(new Vector3(1, 0, 0))],
        ['uCamUp', new Uniform(new Vector3(0, 1, 0))],
        ['uCamZ', new Uniform(new Vector3(0, 0, -1))],
        ['uBendCenter', new Uniform(new Vector2())],
        ['uBendK', new Uniform(0)],
        ['uGroundY', new Uniform(0)],
        ['uReverseDepth', new Uniform(0)],
        ['uMetricScale', new Uniform(1)],
        ['uR25WorldFade', new Uniform(new Vector2(1e9, 2e9))],
        ['uOwWeatherMie', OW_WEATHER_MIE],
      ]),
    });
    for (const [name, holder] of Object.entries(CINEMA_UNIFORMS)) this.uniforms.set(name, holder);
    if (LIVING_GROUND_ACTIVE) for (const [name, holder] of Object.entries(LIVING_GROUND_UNIFORMS)) this.uniforms.set(name, holder);
    this._reversed = null;
    this.runtime = null;
    this.camera = null;
  }

  /** The rig hands the effect the live runtime and camera (the prewarm twin has neither). */
  bind(runtime, camera) {
    this.runtime = runtime;
    this.camera = camera;
  }

  update(renderer, inputBuffer) {
    const u = this.uniforms;
    if (this._reversed === null && renderer) {
      const got = renderer.state?.buffers?.depth?.getReversed?.();
      if (got !== undefined) this._reversed = got ? 1 : 0;
    }
    u.get('uReverseDepth').value = this._reversed ?? 0;
    const cam = this.camera, rt = this.runtime;
    if (!cam || !rt) return;
    cam.updateMatrixWorld();
    const me = cam.matrixWorld.elements;
    u.get('uCamRight').value.set(me[0], me[1], me[2]);
    u.get('uCamUp').value.set(me[4], me[5], me[6]);
    u.get('uCamZ').value.set(me[8], me[9], me[10]);
    u.get('uCamPos').value.set(me[12], me[13], me[14]);
    u.get('uTanHalfFov').value = Math.tan(((cam.fov ?? 60) * Math.PI) / 360);
    const b = getBend();
    u.get('uBendCenter').value.set(b.cx, b.cz);
    u.get('uBendK').value = b.k;
    const f = rt.flight;
    u.get('uGroundY').value = hazeGroundY(rt, f?.groundElev ?? 0);
    u.get('uMetricScale').value = 1 / Math.max(0.1, Math.cos(((f?.latDeg ?? 0) * Math.PI) / 180));
    const edge = getEdgeFade();
    u.get('uR25WorldFade').value.set(edge.startM * 0.6, edge.startM);
    if (LIVING_GROUND_ACTIVE) {
      _feed.camPos[0] = me[12];
      _feed.camPos[1] = me[13];
      _feed.camPos[2] = me[14];
      _feed.camZ[0] = me[8];
      _feed.camZ[1] = me[9];
      _feed.camZ[2] = me[10];
      _feed.tanHalfFov = u.get('uTanHalfFov').value;
      updateLivingGround(_feed, inputBuffer?.height);
    }
  }
}

export class OwExposureEffect extends Effect {
  constructor() {
    super(
      'OwExposureEffect',
      /* glsl */ `
uniform float uOwExposure;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  outputColor = vec4(inputColor.rgb * uOwExposure, inputColor.a);
}
`,
      { uniforms: new Map([['uOwExposure', OW_EXPOSURE]]) }
    );
  }
}

/**
 * The display finish on this path, after the curve: a fixed luma S around the
 * midtones and a vibrance that lifts unsaturated colour. Constants only
 * (LIGHT_CONFIG.display); nothing here reads the time of day or the weather.
 */
export class OwDisplayEffect extends Effect {
  constructor() {
    const d = LIGHT_CONFIG.display;
    super(
      'OwDisplayEffect',
      /* glsl */ `
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = clamp(inputColor.rgb, 0.0, 1.0);
  float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  float sat = (mx - mn) / max(mx, 1e-4);
  c = mix(vec3(y), c, 1.0 + ${d.vibrance.toFixed(4)} * (1.0 - sat));
  c += (c - 0.45) * c * (1.0 - c) * ${d.contrast.toFixed(4)};
  outputColor = vec4(clamp(c, 0.0, 1.0), inputColor.a);
}
`
    );
  }
}
