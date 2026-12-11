/**
 * ONE WORLD LIGHT: the cloud shadow map (light report §4.4 and §5 step 6; the
 * reference's `cloud_sun_at`, common.wgsl).
 *
 * One square map in the plane through the middle of the cloud layer, centred
 * where the sun's rays through the camera's ground cross that plane and
 * snapped to its own texel. Each texel holds the optical depth of the cloud
 * field along the SUN's ray through that plane point, integrated across the
 * layer with the very density the cloud march draws (immersive-cloud-pass.js
 * `density`, the same uniforms by reference, the same drift) and faded by the
 * same caster range the march ends at. The light core reads it for the sun
 * term only (core-glsl.js `lcCloudSun`): a shadowed field keeps its sky light,
 * and nothing is darkened after the haze.
 *
 * OwCloudPass is the cloud pass on the ONE WORLD light path: the same pass,
 * with the screen-space multiply this map replaces taken out of its composite
 * (the composite darkened the whole pixel, sky light and haze included, by a
 * fixed share of one density sample), and the map drawn after the composite
 * so the next frame's world reads it.
 *
 * Frames: the map lives in METRIC metres (scene X/Z over the Mercator scale,
 * scene Y), the cloud pass's own `metric()` frame for an unbent point; the
 * sun direction is the TRUE one, which is a metric direction as it stands.
 */
import { HalfFloatType, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, RedFormat, Scene, ShaderMaterial, Vector4, WebGLRenderTarget } from 'three';
import { ImmersiveCloudPass } from '../immersive-cloud-pass.js';
import { CLOUD_FILTER_GLSL } from '../cloud-reconstruction.js';
import { CLOUD_SHADOW_RANGE_GLSL } from '../cloud-shadow-range.mjs';
import { LIGHT_CONFIG } from './config.js';
import { LIGHT_STATE, LIGHT_UNIFORMS } from './uniforms.js';
import { lookShadowCloudShape } from '../look-shadow.js';

const VERTEX = 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

/** The composite's screen-space cloud shadow (classic and Enhanced, and look-shadow's kept else-branch). */
export const SCREEN_CLOUD_SHADOW = 'scene*=1.-clamp(shade*.32,0.,.23)*day*cloudMix;';

/** Take the screen-space cloud shadow out of a composite text: exactly one occurrence, or throw. */
export function stripScreenCloudShadow(src, what = 'composite') {
  const at = src.indexOf(SCREEN_CLOUD_SHADOW);
  if (at < 0) throw new Error(`ow-light cloud pass: ${what}: screen cloud shadow anchor missing`);
  if (src.indexOf(SCREEN_CLOUD_SHADOW, at + 1) >= 0) throw new Error(`ow-light cloud pass: ${what}: screen cloud shadow anchor repeated`);
  return src.slice(0, at) + '{}' + src.slice(at + SCREEN_CLOUD_SHADOW.length);
}

/** Pure: the snapped centre (metric x, z) of a map of `half` metres at `size` texels. */
export function cloudMapCentre(x, z, half, size) {
  const t = (2 * half) / size;
  return [Math.round(x / t) * t, Math.round(z / t) * t];
}

/**
 * Pure: where the sun's ray through a receiver at metric (x, y, z) crosses the
 * plane at height `plane`, sun the real unit direction toward the sun.
 */
export function cloudPlaneHit(x, y, z, sun, plane) {
  const s = (plane - y) / Math.max(sun[1], 1e-3);
  return [x + sun[0] * s, z + sun[2] * s];
}

/**
 * Pure, the core's arithmetic (node-gated): sun visibility under an optical
 * depth, the reference's transmittance plus forward-scattered glow, faded to
 * 1 over the last share of the map's half-width.
 */
export function cloudSunVisibility(od, edge = 0, cfg = LIGHT_CONFIG.cloudShadow) {
  const d = Math.max(0, od);
  const t = Math.exp(-d);
  const [g, a, b] = cfg.glow;
  const v = t + ((1 - t) * g) / (1 + a * d + b * d * d);
  const f = Math.min(1, Math.max(0, (edge - cfg.edgeFade) / (1 - cfg.edgeFade)));
  return v + (1 - v) * f * f * (3 - 2 * f);
}

/** The cloud program's common text (density(vec3) and its uniforms), read off the built filter program. */
function densityText(pass) {
  const f = pass.filterMaterial?.fragmentShader ?? '';
  if (!f.endsWith(CLOUD_FILTER_GLSL)) throw new Error('ow-light cloud pass: filter text does not end with CLOUD_FILTER_GLSL');
  const common = f.slice(0, f.length - CLOUD_FILTER_GLSL.length);
  if (!/float density\(vec3 p\)/.test(common)) throw new Error('ow-light cloud pass: density(vec3) missing from the common text');
  return common;
}

export class CloudShadowMap {
  /** common: the cloud program's common text; uniforms: the cloud pass's (shared by reference). */
  constructor(common, uniforms, size, halfM) {
    const cfg = LIGHT_CONFIG.cloudShadow;
    this.size = size;
    this.half = halfM;
    this.target = new WebGLRenderTarget(size, size, { type: HalfFloatType, format: RedFormat, depthBuffer: false });
    this.target.texture.minFilter = LinearFilter;
    this.target.texture.magFilter = LinearFilter;
    this.target.texture.generateMipmaps = false;
    this.target.texture.name = 'ow-light-cloud-shadow';
    this.uCs = { value: new Vector4() }; // centre x, z (metric), half-width, plane height
    this.uCsSun = { value: new Vector4(0, 1, 0, cfg.sigma) }; // real sun direction, extinction per metre per density
    const n = Math.max(1, Math.round(cfg.steps));
    this.material = new ShaderMaterial({
      defines: { CINEMA_BANK_LUT: 1 },
      uniforms: { ...uniforms, uCs: this.uCs, uCsSun: this.uCsSun },
      vertexShader: VERTEX,
      fragmentShader: `${common}
${CLOUD_SHADOW_RANGE_GLSL}
// The march's caster range (declared by the march and composite programs, not
// by the filter text this program starts from).
uniform float rangeM;
uniform vec4 uCs, uCsSun;
// ONE WORLD LIGHT: optical depth of the cloud layer along the sun's ray
// through this plane point (lib/fly/light/cloud-pass.js).
void main(){
 vec2 xz = uCs.xy + ( vUv * 2. - 1. ) * uCs.z;
 vec3 s = uCsSun.xyz;
 float sy = max( s.y, 0.05 );
 vec3 c = vec3( xz.x, uCs.w, xz.y );
 float od = 0.;
 for ( int i = 0; i < ${n}; i ++ ) {
  float y = base + thickness * ( float( i ) + 0.5 ) / ${n.toFixed(1)};
  od += density( c + s * ( ( y - uCs.w ) / sy ) );
 }
 od *= thickness / sy / ${n.toFixed(1)} * uCsSun.w;
 od *= cloudShadowVisibility( c, metric( eye ), rangeM );
 gl_FragColor = vec4( od, 0., 0., 1. );
}`,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.material.name = 'ow-light-cloud-shadow';
    this.scene = new Scene();
    this.quad = new Mesh(new PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.frame = 0;
    this.drawn = false;
    this.ready = false;
    this.xf = new Vector4(); // what the core reads: centre x, z, 1 / (2 half), plane height
  }

  /** Compile off the frame where the driver can; draw only once it is linked. */
  warm(renderer) {
    if (this._warming) return;
    this._warming = true;
    const done = () => {
      this.ready = true;
    };
    try {
      const p = renderer.compileAsync?.(this.scene, this.camera);
      if (p?.then) p.then(done, done);
      else done();
    } catch {
      done();
    }
  }

  /**
   * Draw the map (every `every` frames). centre: metric x, z the map is
   * centred on; sun: real unit vector toward the sun; base / thickness: the
   * layer. Returns true when drawn this frame.
   */
  render(renderer, cx0, cz0, sun, base, thickness, every) {
    if (!this.ready) return false;
    if (this.drawn && this.frame++ % every !== 0) return false;
    const [cx, cz] = cloudMapCentre(cx0, cz0, this.half, this.size);
    const plane = base + thickness * 0.5;
    this.uCs.value.set(cx, cz, this.half, plane);
    this.uCsSun.value.set(sun[0], sun[1], sun[2], LIGHT_CONFIG.cloudShadow.sigma);
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(prev);
    this.xf.set(cx, cz, 1 / (2 * this.half), plane);
    this.drawn = true;
    return true;
  }

  dispose() {
    this.target.dispose();
    this.material.dispose();
    this.quad.geometry.dispose();
  }
}

export class OwCloudPass extends ImmersiveCloudPass {
  constructor(camera, runtime, { size, halfM } = {}) {
    super(camera, runtime);
    this.compositeMaterial.fragmentShader = stripScreenCloudShadow(this.compositeMaterial.fragmentShader, 'classic composite');
    const cfg = LIGHT_CONFIG.cloudShadow;
    this.owCloud = new CloudShadowMap(densityText(this), this.uniforms, size ?? cfg.size, halfM ?? cfg.halfM);
    this._sun = [0, 1, 0];
  }
  ensureR25() {
    const fresh = !this.r25;
    const r = super.ensureR25();
    if (fresh && r && !r.owCloudShadow) {
      r.composite.fragmentShader = stripScreenCloudShadow(r.composite.fragmentShader, 'Enhanced composite');
      r.owCloudShadow = true;
    }
    return r;
  }
  initialize(renderer, alpha, frameBufferType) {
    super.initialize(renderer, alpha, frameBufferType);
    this.owCloud.warm(renderer);
  }
  render(renderer, input, output, delta = 0) {
    // The look pass's cloud-shadow branch darkens the composite too; its gate
    // is CinemaShadowRig's, which this path does not mount. Held shut here.
    lookShadowCloudShape.value.x = 0;
    super.render(renderer, input, output, delta);
    const U = LIGHT_UNIFORMS, u = this.uniforms, cfg = LIGHT_CONFIG.cloudShadow;
    const d = U.uLcSunDir.value;
    const info = U.uLcCloudInfo.value;
    if (!(d.y > cfg.minSunY) || !(u.cloudMix.value > 0)) {
      info.x = 0;
      return;
    }
    this._sun[0] = d.x;
    this._sun[1] = d.y;
    this._sun[2] = d.z;
    // Centre: where the sun's rays through the ground under the camera cross
    // the layer's middle (every receiver near the player casts up through there).
    const k = Math.max(1e-6, u.metricScale.value);
    const eye = u.eye.value;
    const groundY = this.runtime.flight?.groundElev ?? 0;
    const plane = u.base.value + u.thickness.value * 0.5;
    const [hx, hz] = cloudPlaneHit(eye.x / k, groundY, eye.z / k, this._sun, plane);
    const map = this.owCloud;
    if (map.render(renderer, hx, hz, this._sun, u.base.value, u.thickness.value, cfg.every)) {
      U.uLcCloudXf.value.copy(map.xf);
      U.uLcCloudMap.value = map.target.texture;
    }
    if (!map.drawn) {
      info.x = 0;
      return;
    }
    info.set(1, k, u.base.value + u.thickness.value, u.cloudMix.value);
    // Dev pin for the cloud-shadow A/B (scripts/overhaul-capture.cjs --ab=owCloud).
    if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined' && window.__owLightPin?.noCloud) info.x = 0;
    LIGHT_STATE.cloudFrame = LIGHT_STATE.frame;
  }
  dispose() {
    LIGHT_UNIFORMS.uLcCloudInfo.value.x = 0;
    if (LIGHT_UNIFORMS.uLcCloudMap.value === this.owCloud.target.texture) LIGHT_UNIFORMS.uLcCloudMap.value = null;
    this.owCloud.dispose();
    super.dispose();
  }
}
