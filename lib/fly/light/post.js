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
 * OwToneEffect — exposure in one place and the display curve: one multiply,
 * after bloom (bloom's threshold is divided by it), then AgX with its look.
 */
import { Effect, EffectAttribute } from 'postprocessing';
import { Uniform, Vector2, Vector3 } from 'three';
import { CINEMA_GLSL, CINEMA_UNIFORMS } from '../cinema-frame.js';
import { PSKY_AERIAL_LOOKUP_GLSL } from '../sky-lite.js';
import { LIGHT_CONFIG } from './config.js';
import { LIVING_GROUND_ACTIVE, LIVING_GROUND_UNIFORMS, livingGroundAerial, updateLivingGround } from '../living-ground.js';
import { getEdgeFade, getBend } from '../toy-world/world-bend.js';
import { hazeGroundY } from '../cloud-calm.js';

/** The exposure the law asks for (written by the rig, read by OwToneEffect). */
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

/**
 * OwToneEffect — exposure and the display curve in ONE place (light report
 * §4.7; the reference's tone stage, post.wgsl `finish` / `agx`): the frame is
 * multiplied by the law's exposure once, then AgX (three's Filament port,
 * Rec.2020 working space) with the reference's fixed look applied where the
 * AgX look belongs, between the sigmoid and the outset: a mid-grey-pivoted
 * S-curve (contrast) and a saturation about the luma. Constants only
 * (LIGHT_CONFIG.display); nothing here reads the clock or the weather.
 * Output is linear sRGB in [0,1], as postprocessing's AgX returns it.
 */
export class OwToneEffect extends Effect {
  constructor() {
    const d = LIGHT_CONFIG.display;
    super(
      'OwToneEffect',
      /* glsl */ `
uniform float uOwExposure;
const mat3 OW_SRGB_TO_2020 = mat3( vec3( 0.6274, 0.0691, 0.0164 ), vec3( 0.3293, 0.9195, 0.0880 ), vec3( 0.0433, 0.0113, 0.8956 ) );
const mat3 OW_2020_TO_SRGB = mat3( vec3( 1.6605, -0.1246, -0.0182 ), vec3( -0.5876, 1.1329, -0.1006 ), vec3( -0.0728, -0.0083, 1.1187 ) );
const mat3 OW_AGX_IN = mat3(
  vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
  vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
  vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 ) );
const mat3 OW_AGX_OUT = mat3(
  vec3( 1.1271005818144368, -0.1413297634984383, -0.14132976349843826 ),
  vec3( -0.11060664309660323, 1.157823702216272, -0.11060664309660294 ),
  vec3( -0.016493938717834573, -0.016493938717834257, 1.2519364065950405 ) );
vec3 owAgx( vec3 c ) {
  c = OW_AGX_IN * ( OW_SRGB_TO_2020 * c );
  c = ( clamp( log2( max( c, 1e-10 ) ), -12.47393, 4.026069 ) + 12.47393 ) / 16.500999;
  vec3 c2 = c * c, c4 = c2 * c2;
  c = 15.5 * c4 * c2 - 40.14 * c4 * c + 31.96 * c4 - 6.868 * c2 * c + 0.4298 * c2 + 0.1191 * c - 0.00232;
  // The look: an S-curve pivoted on mid-grey, then saturation about the luma.
  c = clamp( c, 0.0, 1.0 );
  c = mix( c, c * c * ( 3.0 - 2.0 * c ), ${d.contrast.toFixed(4)} );
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c = l + ( c - l ) * ${d.saturation.toFixed(4)};
  c = OW_AGX_OUT * c;
  c = pow( max( c, 0.0 ), vec3( 2.2 ) );
  return clamp( OW_2020_TO_SRGB * c, 0.0, 1.0 );
}
void mainImage( const in vec4 inputColor, const in vec2 uv, out vec4 outputColor ) {
  outputColor = vec4( owAgx( inputColor.rgb * uOwExposure ), inputColor.a );
}
`,
      { uniforms: new Map([['uOwExposure', OW_EXPOSURE]]) }
    );
  }
}
