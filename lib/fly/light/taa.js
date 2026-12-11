/**
 * ONE WORLD LIGHT: temporal anti-aliasing (light report §5 step 7; the
 * reference's TAA resolve).
 *
 * The scene is drawn with its projection shifted by a sub-pixel Halton(2,3)
 * offset each frame (the light rig's frame callbacks either side of the
 * composer: jitterBegin / jitterEnd), and this pass, after the clouds and the
 * sky overlays and before bloom and the curve, folds each frame into an HDR
 * history:
 *   - the history is reprojected through the camera AND the world bend: a
 *     drawn point is unbent with this frame's bend and re-bent with the last
 *     frame's before the last frame's unjittered view-projection takes it, so
 *     the curvature that travels with the camera does not smear the ground;
 *   - the sky (no depth) is reprojected by direction;
 *   - a pixel nearer than `attachedM` belongs to the camera (the player's own
 *     aircraft in the chase view, the cockpit) and keeps its own place;
 *   - the history is read with a 5-tap Catmull-Rom filter and clipped toward
 *     the current 3x3 neighbourhood's mean in YCoCg (gamma sigma), on a
 *     luminance-compressed copy because scene-linear HDR comes in;
 *   - the current frame's share is `blend` at rest and rises toward
 *     `motionBlend` with the reprojected motion;
 *   - a warp, a resize, a re-anchored origin or a camera cut drops the
 *     history for one frame.
 * No velocity pass: another moving aircraft is held by the clip, not
 * reprojected. The canvas is not rescaled: render scale stays 1.
 */
import { Pass } from 'postprocessing';
import { HalfFloatType, LinearFilter, Matrix4, RGBAFormat, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { getBend } from '../toy-world/world-bend.js';
import { LIGHT_CONFIG } from './config.js';
import { useFlyStore } from '../../../stores/fly-store';

const VERTEX = 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

/** Pure: the Halton low-discrepancy value of index i (1-based) in base b. */
export function halton(i, b) {
  let f = 1;
  let r = 0;
  for (let n = i; n > 0; n = Math.floor(n / b)) {
    f /= b;
    r += f * (n % b);
  }
  return r;
}

/** Pure: the jitter (pixels, centred on 0) of frame n in a sequence of `len`. */
export function taaJitter(n, len = 8) {
  const i = (n % len) + 1;
  return [halton(i, 2) - 0.5, halton(i, 3) - 0.5];
}

/**
 * Pure (node-gated): where the last frame drew a point this frame drew at p.
 * bendNow / bendPrev: { cx, cz, k } (world-bend.js getBend; a drawn point is
 * y - ((x - cx)^2 + (z - cz)^2) k).
 */
export function rebend(p, bendNow, bendPrev) {
  const dn = (p[0] - bendNow.cx) ** 2 + (p[2] - bendNow.cz) ** 2;
  const dp = (p[0] - bendPrev.cx) ** 2 + (p[2] - bendPrev.cz) ** 2;
  return [p[0], p[1] + dn * bendNow.k - dp * bendPrev.k, p[2]];
}

export const TAA_RESOLVE_GLSL = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tColor, tHistory;
uniform highp sampler2D tDepth;
uniform mat4 uInvProj, uCamWorld, uPrevViewProj, uPrevView, uPrevProj;
uniform vec3 uBendNow, uBendPrev;
uniform vec2 uTexel;
uniform vec4 uTaa; // x current share at rest, y history valid, z attached metres, w clip gamma
uniform vec2 uTaaMotion; // x motion (pixels) at which the share reaches y
uniform float uReversed;
uniform vec2 uJitter; // this frame's projection offset (NDC): geometry drawn shifted by it

vec3 owYcc( vec3 c ) { return vec3( 0.25 * c.r + 0.5 * c.g + 0.25 * c.b, 0.5 * c.r - 0.5 * c.b, -0.25 * c.r + 0.5 * c.g - 0.25 * c.b ); }
vec3 owRgb( vec3 c ) { return vec3( c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z ); }
float owLuma( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
vec3 owTm( vec3 c ) { return c / ( 1.0 + owLuma( c ) ); }
vec3 owTmInv( vec3 c ) { return c / max( 1.0 - owLuma( c ), 1e-4 ); }

// 5-tap Catmull-Rom: bilinear taps at the weighted centres, corners dropped.
vec3 owHistory( vec2 uv ) {
  vec2 pos = uv / uTexel;
  vec2 c1 = floor( pos - 0.5 ) + 0.5;
  vec2 f = pos - c1;
  vec2 w0 = f * ( -0.5 + f * ( 1.0 - 0.5 * f ) );
  vec2 w1 = 1.0 + f * f * ( -2.5 + 1.5 * f );
  vec2 w2 = f * ( 0.5 + f * ( 2.0 - 1.5 * f ) );
  vec2 w3 = f * f * ( -0.5 + 0.5 * f );
  vec2 w12 = w1 + w2;
  vec2 t12 = ( c1 + w2 / w12 ) * uTexel;
  vec2 t0 = ( c1 - 1.0 ) * uTexel;
  vec2 t3 = ( c1 + 2.0 ) * uTexel;
  float a = w12.x * w0.y, b = w0.x * w12.y, c = w12.x * w12.y, d = w3.x * w12.y, e = w12.x * w3.y;
  vec3 s = texture2D( tHistory, vec2( t12.x, t0.y ) ).rgb * a + texture2D( tHistory, vec2( t0.x, t12.y ) ).rgb * b
    + texture2D( tHistory, t12 ).rgb * c + texture2D( tHistory, vec2( t3.x, t12.y ) ).rgb * d + texture2D( tHistory, vec2( t12.x, t3.y ) ).rgb * e;
  return max( s / ( a + b + c + d + e ), 0.0 );
}

void main() {
  vec3 cur = texture2D( tColor, vUv ).rgb;
  float dz = texture2D( tDepth, vUv ).r;
  bool sky = uReversed > 0.5 ? dz < 1e-7 : dz > 0.9999999;
  float ndcZ = uReversed > 0.5 ? ( sky ? 1e-5 : dz ) : ( sky ? 0.99999 : dz ) * 2.0 - 1.0;
  vec4 v = uInvProj * vec4( vUv * 2.0 - 1.0, ndcZ, 1.0 );
  vec3 view = v.xyz / v.w;
  vec2 prev;
  if ( sky ) {
    vec3 dir = mat3( uCamWorld ) * normalize( view );
    vec4 c = uPrevProj * ( uPrevView * vec4( dir, 0.0 ) );
    prev = c.xy / c.w * 0.5 + 0.5 + uJitter * 0.5;
  } else if ( length( view ) < uTaa.z ) {
    prev = vUv;
  } else {
    vec3 w = ( uCamWorld * vec4( view, 1.0 ) ).xyz;
    vec2 dn = w.xz - uBendNow.xy, dp = w.xz - uBendPrev.xy;
    w.y += dot( dn, dn ) * uBendNow.z - dot( dp, dp ) * uBendPrev.z;
    vec4 c = uPrevViewProj * vec4( w, 1.0 );
    // The point this pixel shows was drawn shifted by the jitter: the history
    // is read at the pixel's own centre, not at the jittered sample (a still
    // camera then reads its history in place; s2d read it jitter-shifted and
    // the image walked into a blur, sharpness 7.3 against 13.6 without TAA).
    prev = c.xy / c.w * 0.5 + 0.5 + uJitter * 0.5;
  }
  vec3 outc = cur;
  bool inside = all( greaterThanEqual( prev, vec2( 0.0 ) ) ) && all( lessThanEqual( prev, vec2( 1.0 ) ) );
  if ( uTaa.y > 0.5 && inside ) {
    // The neighbourhood (3x3, compressed, YCoCg): mean and spread.
    vec3 m1 = vec3( 0.0 ), m2 = vec3( 0.0 );
    for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) {
      vec3 s = owYcc( owTm( texture2D( tColor, vUv + vec2( float( x ), float( y ) ) * uTexel ).rgb ) );
      m1 += s;
      m2 += s * s;
    }
    m1 /= 9.0;
    vec3 ext = max( uTaa.w * sqrt( max( m2 / 9.0 - m1 * m1, 0.0 ) ), vec3( 1e-5 ) );
    // Clip toward the mean (keeps the history's own colour inside the box).
    vec3 h = owYcc( owTm( owHistory( prev ) ) );
    vec3 r = abs( h - m1 ) / ext;
    float k = max( r.x, max( r.y, r.z ) );
    if ( k > 1.0 ) h = m1 + ( h - m1 ) / k;
    vec3 hc = owTmInv( owRgb( h ) );
    float motion = length( ( prev - vUv ) / uTexel );
    float share = mix( uTaa.x, uTaaMotion.y, clamp( motion / uTaaMotion.x, 0.0, 1.0 ) );
    float wc = share / ( 1.0 + owLuma( cur ) ), wh = ( 1.0 - share ) / ( 1.0 + owLuma( hc ) );
    outc = ( cur * wc + hc * wh ) / max( wc + wh, 1e-6 );
  }
  if ( any( isnan( outc ) ) || any( isinf( outc ) ) ) outc = cur;
  gl_FragColor = vec4( outc, 1.0 );
}
`;

// The displayed copy of the resolved frame: a clamped unsharp mask against the
// softening of the history's resampling. The history itself is not sharpened
// (that would feed back).
export const TAA_OUTPUT_GLSL = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uSharp;
void main() {
  vec3 c = texture2D( tSrc, vUv ).rgb;
  vec3 n = texture2D( tSrc, vUv + vec2( 0.0, uTexel.y ) ).rgb;
  vec3 s = texture2D( tSrc, vUv - vec2( 0.0, uTexel.y ) ).rgb;
  vec3 e = texture2D( tSrc, vUv + vec2( uTexel.x, 0.0 ) ).rgb;
  vec3 w = texture2D( tSrc, vUv - vec2( uTexel.x, 0.0 ) ).rgb;
  vec3 lo = min( c, min( min( n, s ), min( e, w ) ) );
  vec3 hi = max( c, max( max( n, s ), max( e, w ) ) );
  gl_FragColor = vec4( clamp( c + uSharp * ( 4.0 * c - n - s - e - w ), lo, hi ), 1.0 );
}
`;

let _active = null;
/** The TAA pass in the live chain (the rig's jitter callbacks read it). */
export function activeTaa() {
  return _active;
}

const _fwd = new Vector3();
export class OwTaaPass extends Pass {
  constructor(camera, runtime) {
    super('OwTaa');
    this.needsDepthTexture = true;
    this.flightCamera = camera;
    this.runtime = runtime;
    const opts = { type: HalfFloatType, format: RGBAFormat, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false };
    this.history = [new WebGLRenderTarget(1, 1, opts), new WebGLRenderTarget(1, 1, opts)];
    for (const t of this.history) t.texture.name = 'ow-light-taa-history';
    this.cur = 0;
    this.valid = false;
    this.frame = 0;
    this.jitter = new Vector2(); // this frame's offset (NDC)
    this._saved = { e8: 0, e9: 0, on: false };
    this.prevView = new Matrix4();
    this.prevProj = new Matrix4();
    this.prevViewProj = new Matrix4();
    this.prevBend = new Vector3();
    this.prevPos = new Vector3();
    this.prevFwd = new Vector3(0, 0, -1);
    this.prevAnchor = { x: NaN, z: NaN };
    this.epoch = -1;
    const c = LIGHT_CONFIG.taa;
    this.uniforms = {
      tColor: { value: null },
      tHistory: { value: null },
      tDepth: { value: null },
      uInvProj: { value: new Matrix4() },
      uCamWorld: { value: new Matrix4() },
      uPrevViewProj: { value: this.prevViewProj },
      uPrevView: { value: this.prevView },
      uPrevProj: { value: this.prevProj },
      uBendNow: { value: new Vector3() },
      uBendPrev: { value: this.prevBend },
      uTexel: { value: new Vector2(1, 1) },
      uTaa: { value: new Vector4(c.blend, 0, c.attachedM, c.clipGamma) },
      uTaaMotion: { value: new Vector2(c.motionPx, c.motionBlend) },
      uReversed: { value: 0 },
      uJitter: { value: new Vector2() },
    };
    const mat = (name, fragmentShader, uniforms) => {
      const m = new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });
      m.name = name;
      return m;
    };
    this.resolveMaterial = mat('ow-light-taa-resolve', TAA_RESOLVE_GLSL, this.uniforms);
    this.copyUniforms = { tSrc: { value: null }, uTexel: this.uniforms.uTexel, uSharp: { value: c.sharpen ?? 0 } };
    this.copyMaterial = mat('ow-light-taa-copy', TAA_OUTPUT_GLSL, this.copyUniforms);
    this.fullscreenMaterial = this.resolveMaterial;
    this.ready = false;
    this.stats = { frames: 0, resets: 0, ready: false, valid: false, jitter: [0, 0] };
  }

  setDepthTexture(texture) {
    this.uniforms.tDepth.value = texture;
  }

  /** Compile off the frame where the driver can; pass through until linked. */
  initialize(renderer) {
    // The active pass is the one a composer took (React may build a memoised
    // pass twice in development and keep one; capture s2c published the
    // orphan's stats and jittered nothing).
    _active = this;
    if (this._warming) return;
    this._warming = true;
    const done = () => {
      this.ready = true;
      this.stats.ready = true;
    };
    try {
      const prev = this.fullscreenMaterial;
      const ps = [];
      for (const m of [this.resolveMaterial, this.copyMaterial]) {
        this.fullscreenMaterial = m;
        const p = renderer.compileAsync?.(this.scene, this.camera);
        if (p?.then) ps.push(p);
      }
      this.fullscreenMaterial = prev;
      if (ps.length) Promise.all(ps).then(done, done);
      else done();
    } catch {
      done();
    }
  }

  setSize(width, height) {
    for (const t of this.history) t.setSize(width, height);
    this.uniforms.uTexel.value.set(1 / Math.max(1, width), 1 / Math.max(1, height));
    this.valid = false;
  }

  /** Before the composer draws: shift the projection by this frame's jitter. */
  jitterBegin(camera, width, height) {
    if (!this.ready || !this.enabled || camera !== this.flightCamera || !camera.isPerspectiveCamera || this._saved.on) return;
    const [jx, jy] = taaJitter(this.frame, LIGHT_CONFIG.taa.sequence);
    this.jitter.set((2 * jx) / Math.max(1, width), (2 * jy) / Math.max(1, height));
    const e = camera.projectionMatrix.elements;
    this._saved.e8 = e[8];
    this._saved.e9 = e[9];
    this._saved.on = true;
    e[8] -= this.jitter.x;
    e[9] -= this.jitter.y;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    this.stats.jitter = [+jx.toFixed(3), +jy.toFixed(3)];
  }

  /** After the composer drew: the projection as it was. */
  jitterEnd(camera) {
    if (!this._saved.on || camera !== this.flightCamera) return;
    const e = camera.projectionMatrix.elements;
    e[8] = this._saved.e8;
    e[9] = this._saved.e9;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    this._saved.on = false;
  }

  render(renderer, input, output) {
    _active = this;
    if (!this.ready) {
      this.needsSwap = false;
      return;
    }
    this.needsSwap = true;
    const cam = this.flightCamera, u = this.uniforms, c = LIGHT_CONFIG.taa, rt = this.runtime;
    const epoch = useFlyStore.getState().warpEpoch ?? 0;
    const ax = rt?.origin?.anchor?.x ?? 0, az = rt?.origin?.anchor?.z ?? 0;
    cam.getWorldDirection(_fwd);
    const cut = cam.position.distanceTo(this.prevPos) > c.cutM || _fwd.dot(this.prevFwd) < Math.cos((c.cutDeg * Math.PI) / 180);
    // Dev pin for the TAA A/B (scripts/overhaul-capture.cjs --ab=owTaa): no history.
    const pinned = process.env.NODE_ENV === 'development' && typeof window !== 'undefined' && !!window.__owLightPin?.noTaa;
    const reset = !this.valid || epoch !== this.epoch || ax !== this.prevAnchor.x || az !== this.prevAnchor.z || cut || pinned;
    this.epoch = epoch;
    this.prevAnchor.x = ax;
    this.prevAnchor.z = az;
    const b = getBend();
    u.uBendNow.value.set(b.cx, b.cz, b.k);
    u.uInvProj.value.copy(cam.projectionMatrixInverse);
    u.uCamWorld.value.copy(cam.matrixWorld);
    u.uReversed.value = renderer.capabilities.reversedDepthBuffer ? 1 : 0;
    if (this._saved.on) u.uJitter.value.copy(this.jitter);
    else u.uJitter.value.set(0, 0);
    u.tColor.value = input.texture;
    const src = this.history[this.cur], dst = this.history[1 - this.cur];
    u.tHistory.value = src.texture;
    u.uTaa.value.set(c.blend, reset ? 0 : 1, c.attachedM, c.clipGamma);
    this.fullscreenMaterial = this.resolveMaterial;
    renderer.setRenderTarget(dst);
    renderer.render(this.scene, this.camera);
    this.copyUniforms.tSrc.value = dst.texture;
    this.fullscreenMaterial = this.copyMaterial;
    renderer.setRenderTarget(this.renderToScreen ? null : output);
    renderer.render(this.scene, this.camera);
    this.fullscreenMaterial = this.resolveMaterial;
    this.cur = 1 - this.cur;
    // This frame becomes the last one, unjittered.
    this.prevView.copy(cam.matrixWorldInverse);
    this.prevProj.copy(cam.projectionMatrix);
    if (this._saved.on) {
      this.prevProj.elements[8] = this._saved.e8;
      this.prevProj.elements[9] = this._saved.e9;
    }
    this.prevViewProj.multiplyMatrices(this.prevProj, this.prevView);
    this.prevBend.set(b.cx, b.cz, b.k);
    this.prevPos.copy(cam.position);
    this.prevFwd.copy(_fwd);
    this.valid = true;
    this.frame++;
    this.stats.frames++;
    if (reset) this.stats.resets++;
    this.stats.valid = !reset;
  }

  dispose() {
    for (const t of this.history) t.dispose();
    this.resolveMaterial.dispose();
    this.copyMaterial.dispose();
    if (_active === this) _active = null;
    super.dispose();
  }
}
