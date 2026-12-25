import { again, fetchAgain } from '../fetch-again.js';
import { linked } from '../pace/when-linked.js';
import {
  CustomBlending, DynamicDrawUsage, AddEquation, InstancedBufferGeometry, InstancedInterleavedBuffer,
  InterleavedBufferAttribute, Float32BufferAttribute, LinearFilter, Mesh, NoColorSpace, OneFactor,
  OneMinusSrcAlphaFactor, OrthographicCamera, RedFormat, Scene, ShaderMaterial, TextureLoader, Vector2,
} from 'three';
import { INK, Ink, lumaUnder } from './hud-ink.js';

/**
 * Everything drawn over the flight, in one instanced batch of quads: the dark edges first, then the
 * ink. Lengths are CSS pixels, y down, angles in radians with 0 to the right and a quarter turn down.
 */
const MAX = 1400;
const FLOATS = 16;
const KIND = { glyph: 0, line: 1, ring: 2, tri: 3, bracket: 4, box: 5 };
export const PAINT = [0.965, 0.969, 0.953];
export const AMBER = [1, 0.761, 0.122];
export const CONCRETE = [0.745, 0.773, 0.776];
export const RESCUE = [1, 0.357, 0.227];
export const ASPHALT = [0.141, 0.157, 0.169];
export const NIGHT = [0.071, 0.094, 0.11];

const VERT = `
attribute vec4 iBox;
attribute vec4 iUv;
attribute vec4 iInk;
attribute vec4 iMisc;
uniform vec2 uView;
uniform float uPx;
varying vec2 vP;
varying vec2 vUv;
flat varying vec4 vPar;
flat varying vec4 vInk;
flat varying vec4 vMisc;
flat varying vec2 vHalf;
void main() {
  float grow = iMisc.y + 1.5 / uPx;
  vec2 h = iBox.zw + grow;
  vP = position.xy * h;
  vHalf = iBox.zw;
  vUv = mix(iUv.xy, iUv.zw, .5 + .5 * position.xy * h / max(iBox.zw, vec2(1e-3)));
  vPar = iUv; vInk = iInk; vMisc = iMisc;
  float turn = iMisc.x < 1. ? 0. : iMisc.w;
  float c = cos(turn), s = sin(turn);
  vec2 p = iBox.xy + mat2(c, s, -s, c) * vP;
  gl_Position = vec4(p.x / uView.x * 2. - 1., 1. - p.y / uView.y * 2., 0., 1.);
}`;

const FRAG = `
uniform sampler2D uAtlas;
uniform float uPass, uPx, uSize;
varying vec2 vP;
varying vec2 vUv;
flat varying vec4 vPar;
flat varying vec4 vInk;
flat varying vec4 vMisc;
flat varying vec2 vHalf;
float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
float roundBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
void main() {
  int kind = int(vMisc.x + .5);
  float d; // CSS pixels, negative inside
  float reach = 0.; // how far out the atlas still knows the distance to a glyph
  if (kind == 0) {
    float cell = (vPar.z - vPar.x) * uSize / (2. * vHalf.x); // atlas texels a CSS pixel
    vec2 uv = clamp(vUv, vPar.xy + .5 / uSize, vPar.zw - .5 / uSize);
    reach = vMisc.w / cell;
    d = (.5 - texture2D(uAtlas, uv).r) * 2. * reach;
  } else if (kind == 1) d = max(abs(vP.x) - vHalf.x, abs(vP.y) - vHalf.y);
  else if (kind == 2) d = abs(length(vP) - vPar.x) - vPar.y;
  else if (kind == 3) {
    // pointing along +x; vPar.x tip to base, vPar.y half base, vPar.z half stroke (0 = filled)
    vec2 p = vec2(vP.x + vPar.x * .4, abs(vP.y));
    vec2 n = normalize(vec2(vPar.y, vPar.x));
    float t = max(dot(p - vec2(vPar.x, 0.), n), -p.x);
    d = vPar.z > 0. ? abs(t) - vPar.z : t;
  } else if (kind == 4) {
    vec2 p = abs(vP), c = vPar.xy;
    d = min(seg(p, c, vec2(c.x - vPar.z, c.y)), seg(p, c, vec2(c.x, c.y - vPar.z))) - vPar.w;
  } else d = roundBox(vP, vHalf, vPar.y);
  float flip = vMisc.z;
  if (uPass < .5) {
    float w = vMisc.y * mix(1., 1.6, flip), soft = mix(1.2, 3.2, flip);
    if (reach > 0.) { w = min(w, .6 * reach); soft = min(soft, 2. * (reach - w) * uPx); } // small type: past this the atlas knows no distance, and the edge would fill the letter's box
    float a = clamp(.5 + (w - d) * uPx / soft, 0., 1.) * vInk.a * vMisc.y / max(vMisc.y, 1e-4);
    vec3 edge = mix(vec3(.035, .047, .055), vec3(.98), flip);
    a *= mix(EDGE, kind == 1 ? 0. : .32, flip);
    // Past its edge a figure carries a soft glow of dark that hugs it: a wide pool would show on an even sky.
    if (reach > 0. && vMisc.y > 0.) {
      float t = clamp((reach - d) / max(reach - w, 1e-3), 0., 1.);
      a = max(a, .62 * t * t * vInk.a * (1. - flip));
    }
    gl_FragColor = vec4(edge * a, a);
    return;
  }
  float a = clamp(.5 - d * uPx, 0., 1.) * vInk.a;
  gl_FragColor = vec4(mix(vInk.rgb, vec3(.071, .094, .11), flip) * a, a);
}`;

/** One instrument, one ink: dark only where every part of it stands on light. */
const ONE = new Set(['speed', 'height', 'heading', 'gear', 'hook']);
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export class HudBatch {
  constructor(renderer, url = '/finish/screens/hud-sdf') {
    this.renderer = renderer;
    this.data = new Float32Array(MAX * FLOATS);
    this.count = 0;
    this.inks = new Map();
    this.ink = new Ink();
    this.alpha = this.fade = 1;
    this.boxes = new Map(); // where this frame's instruments stand
    this.view = { w: 1, h: 1, u: 1 };
    this.buffer = new InstancedInterleavedBuffer(this.data, FLOATS, 1).setUsage(DynamicDrawUsage);
    const geo = new InstancedBufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geo.setIndex([0, 2, 1, 0, 3, 2, 0, 1, 2, 0, 2, 3]);
    ['iBox', 'iUv', 'iInk', 'iMisc'].forEach((n, i) => geo.setAttribute(n, new InterleavedBufferAttribute(this.buffer, 4, i * 4)));
    this.geo = geo;
    this.uniforms = { uAtlas: { value: null }, uView: { value: new Vector2(1, 1) }, uPx: { value: 1 }, uSize: { value: 1024 } };
    const make = (pass) => {
      const m = new ShaderMaterial({
        vertexShader: VERT, fragmentShader: FRAG.replace('EDGE', 'vMisc.y > 0. ? fract(vMisc.x) * 2. : 0.'),
        uniforms: { ...this.uniforms, uPass: { value: pass } },
        depthTest: false, depthWrite: false, transparent: true, toneMapped: false,
        blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      });
      const mesh = new Mesh(geo, m);
      mesh.frustumCulled = false;
      // three r185 reverses the sorted transparent list when the depth buffer is reversed, render order included.
      mesh.renderOrder = renderer.capabilities.reversedDepthBuffer ? -pass : pass;
      return mesh;
    };
    this.scene = new Scene();
    this.scene.matrixWorldAutoUpdate = false;
    this.scene.add(make(0), make(1));
    this.camera = new OrthographicCamera();
    this.ready = false;
    Promise.all([
      fetchAgain(`${url}.json`, 'json'),
      again(() => new TextureLoader().loadAsync(`${url}.png`)),
    ]).then(([meta, tex]) => {
      tex.format = RedFormat;
      tex.colorSpace = NoColorSpace;
      tex.flipY = false;
      tex.generateMipmaps = false;
      tex.minFilter = tex.magFilter = LinearFilter;
      this.uniforms.uAtlas.value = tex;
      this.uniforms.uSize.value = meta.size;
      this.meta = meta;
      this.ready = true;
      linked(renderer, this.scene, this.camera); // it is made behind the title, not when one takes the stick
    });
  }

  /** Start a frame. w, h: the canvas in CSS pixels; u: one interface unit; grid: brightness of the picture. */
  begin({ w, h, u, dt, grid, mode, fade = 1 }) {
    Object.assign(this.view, { w, h, u, dt, grid, mode });
    this.count = 0;
    this.boxes.clear();
    this.alpha = 1; // of the part being drawn
    this.fade = fade; // of the whole view
    // Its ink follows what lay under all its parts a frame ago; the very first look decides at once.
    const one = this.inks.get('one');
    if (!one?.under.length) return;
    if (one.fresh) { one.luma = null; one.fresh = false; }
    one.step(Math.min(...one.under), dt, mode, false, Math.max(...one.under));
    one.under.length = 0;
  }

  /** Everything drawn until the next group shares one ink, chosen by the light under this rectangle. small: text that takes dark ink sooner. */
  group(id, x0, y0, x1, y1, small = false) {
    const { w, h, dt, grid, mode } = this.view, luma = lumaUnder(grid, x0 / w, y0 / h, x1 / w, y1 / h), one = ONE.has(id);
    let ink = this.inks.get(one ? 'one' : id);
    if (one) {
      this.boxes.set(id, [x0, y0, x1, y1]);
      if (!ink) { this.inks.set('one', (ink = new Ink(INK.one))); Object.assign(ink, { under: [], fresh: true }).step(luma, dt, mode); }
      ink.under.push(luma);
    } else {
      if (!ink) this.inks.set(id, (ink = new Ink()));
      ink.step(luma, dt, mode, small);
    }
    ink.seen = true;
    return this.ink = ink;
  }

  /** 0..1: how far a place keeps from the instruments drawn before it, 1 from `margin` pixels on. */
  clear(x, y, margin) {
    let least = 1;
    for (const b of this.boxes.values()) least = Math.min(least, Math.hypot(Math.max(0, b[0] - x, x - b[2]), Math.max(0, b[1] - y, y - b[3])) / margin);
    return least;
  }

  quad(cx, cy, hx, hy, kind, par, color, alpha, edge, angle, flip = 0) {
    if (this.count >= MAX || alpha <= 0.004) return;
    const { data } = this;
    const o = this.count++ * FLOATS;
    data[o] = cx; data[o + 1] = cy; data[o + 2] = hx; data[o + 3] = hy;
    data[o + 4] = par[0]; data[o + 5] = par[1]; data[o + 6] = par[2]; data[o + 7] = par[3];
    data[o + 8] = color[0]; data[o + 9] = color[1]; data[o + 10] = color[2]; data[o + 11] = alpha;
    // The kind and the edge's strength share one float: strength/2 is the fraction.
    data[o + 12] = kind + Math.min(0.499, this.ink.edge * 0.5) * (edge > 0 ? 1 : 0); data[o + 13] = edge; data[o + 14] = flip; data[o + 15] = angle;
  }

  /** Only paint and concrete follow the light; amber and rescue keep their colour. */
  shape(cx, cy, hx, hy, kind, par, { color = PAINT, alpha = 1, edge = 1.5, angle = 0 } = {}) {
    this.quad(cx, cy, hx, hy, kind, par, color, alpha * this.alpha * this.fade, edge * this.view.u, angle, color === PAINT || color === CONCRETE ? this.ink.flip : 0);
  }

  width(str, size, font = 'ui') {
    const { glyphs } = this.meta.fonts[font];
    let w = 0;
    for (const ch of str) w += (glyphs[ch] ?? glyphs[plain(ch)[0]] ?? glyphs[' '])[0];
    return w * size;
  }

  /** `y` is the baseline. align: -1 left, 0 centre, 1 right. Returns the width. */
  text(str, x, y, size, { font = 'ui', align = -1, ...look } = {}) {
    const { glyphs, spread } = this.meta.fonts[font];
    const s = this.meta.size;
    look.angle = spread;
    const w = this.width(str, size, font);
    let at = x - (align + 1) * 0.5 * w;
    for (const ch of str) {
      const g = glyphs[ch] ?? glyphs[plain(ch)[0]] ?? glyphs[' '];
      if (g.length > 1) {
        const hx = (g[3] * size) / 2;
        const hy = (g[4] * size) / 2;
        this.shape(at + g[1] * size + hx, y - g[2] * size + hy, hx, hy, KIND.glyph, [g[5] / s, g[6] / s, (g[5] + g[7]) / s, (g[6] + g[8]) / s], look);
      }
      at += g[0] * size;
    }
    return w;
  }

  /** A sentence with its numbers in the runway figures. */
  phrase(str, x, y, size, { align = -1, ...look } = {}) {
    const parts = str.split(/(\d[\d.,]*)/).filter(Boolean);
    const font = (p) => (/^\d/.test(p) ? 'num' : 'ui');
    const w = parts.reduce((sum, p) => sum + this.width(p, size, font(p)), 0);
    let at = x - (align + 1) * 0.5 * w;
    for (const p of parts) at += this.text(p, at, y, size, { ...look, font: font(p) });
    return w;
  }

  line(x0, y0, x1, y1, width, look) {
    const l = Math.hypot(x1 - x0, y1 - y0);
    this.shape((x0 + x1) / 2, (y0 + y1) / 2, l / 2, width / 2, KIND.line, ZERO, { ...look, angle: Math.atan2(y1 - y0, x1 - x0) });
  }

  ring(x, y, r, width, look) {
    this.shape(x, y, r + width / 2, r + width / 2, KIND.ring, [r, width / 2, 0, 0], look);
  }

  /** A slim triangle flying along `angle`; width 0 fills it. */
  tri(x, y, length, base, width, angle, look) {
    this.shape(x, y, length, base, KIND.tri, [length, base / 2, width / 2, 0], { ...look, angle });
  }

  bracket(x, y, hx, hy, arm, width, look) {
    this.shape(x, y, hx + width / 2, hy + width / 2, KIND.bracket, [hx, hy, arm, width / 2], look);
  }

  box(x, y, hx, hy, r, look) {
    this.shape(x, y, hx, hy, KIND.box, [0, r, 0, 0], look);
  }

  /** Draw over whatever is in the canvas now. */
  draw() {
    // A group nobody drew this frame starts afresh when it returns.
    for (const [id, ink] of this.inks) {
      if (ink.seen) ink.seen = false;
      else this.inks.delete(id);
    }
    if (!this.ready || !this.count || !linked(this.renderer, this.scene, this.camera)) return;
    const { renderer, view } = this;
    this.geo.instanceCount = this.count;
    this.buffer.clearUpdateRanges();
    this.buffer.addUpdateRange(0, this.count * FLOATS);
    this.buffer.needsUpdate = true;
    this.uniforms.uView.value.set(view.w, view.h);
    this.uniforms.uPx.value = renderer.getPixelRatio();
    const clear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
    renderer.autoClear = clear;
  }

  dispose() {
    this.geo.dispose();
    this.uniforms.uAtlas.value?.dispose();
    for (const m of this.scene.children) m.material.dispose();
  }
}
const ZERO = [0, 0, 0, 0];
