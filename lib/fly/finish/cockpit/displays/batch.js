import { AddEquation, BufferAttribute, CustomBlending, DynamicDrawUsage, GLSL3, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, MaxEquation, Mesh, OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, RawShaderMaterial, Scene, SrcAlphaFactor, Vector2 } from 'three';
import { FONT, layoutText, textUnits } from '../font.js';

/**
 * Symbols as instanced quads: lines, arcs, boxes, discs, glyphs. One draw call for everything a frame changed.
 * Pixels run right and down. 16 floats an instance: shape a, shape b, colour, clip box.
 * `symbols: true` writes coverage and halo with MAX blending instead of colour, for the HUD.
 */
const LINE = 0, BOX = 1, ARC = 2, GLYPH = 3, HALF = 4, MAP = 5;
const FLOATS = 16;

const VERT = /* glsl */ `
precision highp float;
in vec2 corner; in vec4 iA, iB, iC, iD;
uniform vec2 uSize; uniform float uPad;
flat out vec4 vA, vB, vC, vD; out vec2 vP;
void main() {
  vA = iA; vB = iB; vC = iC; vD = iD;
  float kind = iB.y; vec2 p;
  if (kind < .5) {
    vec2 d = iA.zw - iA.xy; float l = max(length(d), 1e-4); d /= l; float r = iB.x + uPad;
    p = mix(iA.xy - d * r, iA.zw + d * r, corner.x) + vec2(-d.y, d.x) * (corner.y * 2. - 1.) * r;
  } else if (kind < 1.5) { float r = length(iA.zw) * (iB.w == 0. ? 0. : 1.); vec2 h = (iB.w == 0. ? iA.zw : vec2(r)) + uPad; p = iA.xy + (corner * 2. - 1.) * h;
  } else if (kind < 2.5) p = iA.xy + (corner * 2. - 1.) * (iA.z + iB.x + uPad);
  else if (kind < 3.5) p = iA.xy + (corner * 2. - 1.) * iA.zw;
  else p = mix(iD.xy, iD.zw, corner);
  vP = p; vec2 n = p / uSize * 2. - 1.; gl_Position = vec4(n.x, -n.y, 0., 1.);
}`;
const FRAG = /* glsl */ `
precision highp float; precision highp sampler2D;
flat in vec4 vA, vB, vC, vD; in vec2 vP; uniform sampler2D uFont, uMap; uniform float uHalo; out vec4 outColor;
void main() {
  if (vP.x < vD.x || vP.y < vD.y || vP.x > vD.z || vP.y > vD.w) discard;
  float kind = vB.y, d; vec4 color = vC;
  if (kind < .5) { vec2 e = vA.zw - vA.xy, q = vP - vA.xy; float l = dot(e, e); d = length(q - e * clamp(l > 0. ? dot(q, e) / l : 0., 0., 1.)) - vB.x; }
  else if (kind < 1.5) { float c = cos(vB.w), s = sin(vB.w); vec2 q = vP - vA.xy; q = vec2(c * q.x + s * q.y, -s * q.x + c * q.y); q = abs(q) - vA.zw + vB.z; d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - vB.z; if (vB.x > 0.) d = abs(d + vB.x) - vB.x; }
  else if (kind < 2.5) { vec2 q = vP - vA.xy; float a = atan(q.x, -q.y), m = (vB.z + vB.w) * .5, h = (vB.w - vB.z) * .5; a = abs(mod(a - m + 3.14159265, 6.2831853) - 3.14159265);
    d = a <= h ? abs(length(q) - vA.z) - vB.x : length(q - vA.z * vec2(sin(m + h * sign(sin(atan(q.x, -q.y) - m))), -cos(m + h * sign(sin(atan(q.x, -q.y) - m))))) - vB.x; if (vA.w > 0.) d = length(q) - vA.z; }
  else if (kind < 3.5) { vec2 g = (vP - vA.xy) / vA.zw * .5 + .5; g = vec2(mix(vB.z, vB.z + vA.z / vA.w * ${(8.4 / FONT.span / FONT.cols).toFixed(8)}, g.x), mix(vB.w + ${(8.4 / FONT.span / FONT.rows).toFixed(8)}, vB.w, g.y));
    float px = vA.w * 2. / 8.4; d = (1. - texture(uFont, g).r) * ${FONT.reach.toFixed(1)} * px - vB.x; }
  else if (kind < 4.5) { d = dot(vP - vA.xy, vec2(-sin(vA.z), cos(vA.z))); color.rgb *= 1. - .42 * clamp(d / vA.w, 0., 1.); d = -d; }
#ifndef SYMBOLS
  else { // the chart, turned so that the heading is up
    vec2 q = (vP - vA.xy) / vA.z; float c = cos(vA.w), s = sin(vA.w); q = vec2(c * q.x - s * q.y, -s * q.x - c * q.y) + vB.xz;
    color.rgb *= any(greaterThan(abs(q), vec2(1.))) ? vec3(0.) : textureLod(uMap, q * .5 + .5, log2(float(textureSize(uMap, 0).x) * .5 / vA.z)).rgb; d = -9.;
  }
#endif
#ifdef SYMBOLS
  float h = clamp(1. - max(d, 0.) / uHalo, 0., 1.); outColor = vec4(vec2(clamp(.5 - d, 0., 1.), h) * color.rg * color.a, 0., 1.);
#else
  outColor = vec4(color.rgb, color.a * clamp(.5 - d, 0., 1.));
#endif
}`;

export class Batch {
  constructor(max, field, { symbols = false } = {}) {
    this.data = new Float32Array(max * FLOATS);
    this.max = max;
    this.count = 0;
    this.buffer = new InstancedInterleavedBuffer(this.data, FLOATS, 1);
    this.buffer.setUsage(DynamicDrawUsage);
    const g = (this.geometry = new InstancedBufferGeometry());
    g.setAttribute('corner', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    ['iA', 'iB', 'iC', 'iD'].forEach((n, i) => g.setAttribute(n, new InterleavedBufferAttribute(this.buffer, 4, i * 4)));
    this.uniforms = { uSize: { value: new Vector2() }, uPad: { value: 1 }, uHalo: { value: 0 }, uFont: { value: field }, uMap: { value: null } };
    this.material = new RawShaderMaterial({
      name: symbols ? 'cockpit-hud-symbols' : 'cockpit-displays', glslVersion: GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, defines: symbols ? { SYMBOLS: 1 } : {},
      depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, side: 2,
      ...(symbols ? { blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor } : { blendEquation: AddEquation, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor }),
    });
    const mesh = new Mesh(g, this.material);
    mesh.frustumCulled = false;
    this.scene = new Scene();
    this.scene.matrixWorldAutoUpdate = false;
    this.scene.add(mesh);
    this.camera = new OrthographicCamera();
    this.tint = null; // three factors, or none: a painted dial has the colour of the lamp that lights it
    this.origin(0, 0);
    this.clip(0, 0, 1e6, 1e6);
  }
  begin() { this.count = 0; }
  /** How far the halo of a symbol reaches, pixels. */
  halo(px) { this.uniforms.uHalo.value = px; this.uniforms.uPad.value = px + 1; }
  origin(x, y) { this.ox = x; this.oy = y; }
  clip(x, y, w, h) { this.cx = this.ox + x; this.cy = this.oy + y; this.cz = this.cx + w; this.cw = this.cy + h; }
  put(a0, a1, a2, a3, b0, b1, b2, b3, c) {
    if (this.count >= this.max) return;
    const d = this.data;
    const i = this.count++ * FLOATS;
    d[i] = a0 + this.ox; d[i + 1] = a1 + this.oy; d[i + 2] = a2; d[i + 3] = a3; d[i + 4] = b0; d[i + 5] = b1; d[i + 6] = b2; d[i + 7] = b3;
    const t = this.tint;
    d[i + 8] = t ? c[0] * t[0] : c[0]; d[i + 9] = t ? c[1] * t[1] : c[1]; d[i + 10] = t ? c[2] * t[2] : c[2]; d[i + 11] = c[3] ?? 1; d[i + 12] = this.cx; d[i + 13] = this.cy; d[i + 14] = this.cz; d[i + 15] = this.cw;
  }
  line(x, y, x2, y2, w, c) { this.put(x, y, x2 + this.ox, y2 + this.oy, w / 2, LINE, 0, 0, c); }
  /** Filled box from its top left corner; `edge` draws only an outline of that width. */
  box(x, y, w, h, c, radius = 0, edge = 0) { this.put(x + w / 2, y + h / 2, w / 2, h / 2, edge / 2, BOX, radius, 0, c); }
  tilted(x, y, w, h, angle, c) { this.put(x, y, w / 2, h / 2, 0, BOX, 0, angle, c); }
  disc(x, y, r, c) { this.put(x, y, r, 1, 0, ARC, 0, 0, c); }
  /** Angles in radians, clockwise from the top. */
  arc(x, y, r, a, b, w, c) { this.put(x, y, r, 0, w / 2, ARC, a, b, c); }
  /** Fills the clip box on the lower side of a line through x, y; darkens to 58 % over `fade` pixels. */
  half(x, y, angle, fade, c) { this.put(x, y, angle, fade, 0, HALF, 0, 0, c); }
  /** Fills the clip box with the moving map: the aircraft at x, y, half the map's width in pixels, heading up. c: its tone. */
  map(x, y, half, heading, chart, c) { this.put(x, y, half, heading, chart.x, MAP, chart.y, 0, c); }
  /** h: height of the capitals; y: their middle. weight: stroke width as a share of the usual. */
  text(s, x, y, h, c, align = 0, weight = 1) {
    const k = h / 6;
    const left = x - (align === 0 ? textUnits(s) * k * 0.5 : align > 0 ? textUnits(s) * k : 0);
    layoutText(s, (cell, gx) => {
      const half = 4 * k; // every glyph quad is 8 units wide: the widest letter and its halo
      const u = ((cell % FONT.cols) + (-1 - FONT.x0) / FONT.span) / FONT.cols;
      const v = (Math.floor(cell / FONT.cols) + (-1.2 - FONT.y0) / FONT.span) / FONT.rows;
      this.put(left + gx * k + half - k, y, half, 4.2 * k, 0.33 * k * weight, GLYPH, u, v, c);
    });
  }
  render(gl, target, width, height) {
    if (!this.count) return;
    this.uniforms.uSize.value.set(width, height);
    this.geometry.instanceCount = this.count;
    this.buffer.clearUpdateRanges();
    this.buffer.addUpdateRange(0, this.count * FLOATS);
    this.buffer.needsUpdate = true;
    const old = gl.getRenderTarget();
    const auto = gl.autoClear;
    gl.autoClear = false;
    gl.setRenderTarget(target);
    gl.render(this.scene, this.camera);
    gl.setRenderTarget(old);
    gl.autoClear = auto;
  }
  dispose() { this.geometry.dispose(); this.material.dispose(); }
}
