import { CustomBlending, GLSL3, LinearFilter, LinearMipmapLinearFilter, Mesh, OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, PlaneGeometry, RawShaderMaterial, RGFormat, Scene, UnsignedByteType, Vector2, Vector4, WebGLRenderTarget } from 'three';
import { project, projectSky } from './attitude.js';
import { Batch } from './displays/batch.js';
import { textUnits } from './font.js';
import { DEPTH_MIN } from './scene-pass.js';

/**
 * Head-up display: symbols stand on directions of the real world, drawn last at native size.
 * Symbols go into a small coverage + halo picture first (MAX), then once onto the screen, so strokes that
 * meet never darken twice. A screen has nothing brighter than a white cloud, so the glass smokes over round the
 * strokes as far as what lies behind them is bright (a copy of the finished canvas, blurred), and every stroke keeps
 * a dark edge of one pixel: green stays green.
 */
const DEG = Math.PI / 180;
/** The helmet's field, degrees from where the pilot looks when the nose is ahead; `rest` is how far that is above the middle of the screen. */
const HELMET = { side: 13.5, top: 7.8, bottom: -10.5, rest: 6.6, away: 20 };
const ON = [1, 1, 1, 1];
const PLATE = [0, 1, 1, 0.62]; // only smoke, too thin for the dark stroke: the ground the figures stand on
const SMALL = 0.89; // degrees: height of every figure outside the two boxes
const SHOWS = { speed: true, height: true, heading: true, ring: true, ladder: true, map: true };
const comma = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',');
const three = (d) => String(((Math.round(d) % 360) + 360) % 360).padStart(3, '0');

/** Feet a minute: hundreds, from ten thousand up only the thousands. */
const climb = (fpm) => (Math.abs(fpm) <= 100 ? '' : (fpm > 0 ? '+' : '-') + (Math.abs(fpm) < 9950 ? comma(Math.round(Math.abs(fpm) / 100) * 100) : `${Math.round(Math.abs(fpm) / 1000)}K`));

const FRAG = /* glsl */ `
precision highp float; precision highp sampler2D;
in vec2 vUv; uniform sampler2D uMask, uDepth, uBehind; uniform vec4 uRect, uEdge[4]; uniform vec3 uInk; uniform float uDay, uReversed, uReach, uRim, uPale, uSoft; uniform vec2 uScreen, uFrom, uSize; out vec4 outColor;
void main() {
  vec2 p = uRect.xy + vUv * uRect.zw; // screen pixels, y up
  float inside = 1.; for (int i = 0; i < 4; i++) inside *= smoothstep(0., uSoft, dot(uEdge[i].xy, p) - uEdge[i].z);
  vec2 o = .5 / vec2(textureSize(uDepth, 0)), c = p / uScreen; // the four depths round this pixel: a soft edge where cockpit stands in front
  vec4 d = vec4(texture(uDepth, c + o).r, texture(uDepth, c - o).r, texture(uDepth, c + vec2(o.x, -o.y)).r, texture(uDepth, c - vec2(o.x, -o.y)).r); if (uReversed < .5) d = 1. - d;
  inside *= 1. - dot(step(${DEPTH_MIN.toFixed(3)}, d), vec4(.25));
  vec2 m = texelFetch(uMask, ivec2(p.x - uRect.x, uSize.y - uRect.w + p.y - uRect.y), 0).rg * inside; if (m.y < .003) discard;
  // By night a lit window beside a dark one is what eats a figure: the glass smokes over much sooner.
  vec2 b = (p - uFrom) / uSize; float behind = dot(textureLod(uBehind, b, 4.).rgb * .6 + textureLod(uBehind, b, 2.).rgb * .4, vec3(.2126, .7152, .0722));
  float glare = (.92 + .08 * uDay) * smoothstep(mix(.06, .36, uDay), mix(.34, .88, uDay), behind), rim = clamp(uRim + .5 - (1. - m.y) * uReach, 0., 1.);
  float keep = (1. - (.28 * uDay + mix(.95, .60, uDay) * glare) * m.y * mix(1., m.y, uDay)) * (1. - (.35 + .30 * uDay + .22 * glare) * rim) * (1. - .96 * m.x);
  outColor = vec4(mix(uInk, vec3(1.), (.26 * uDay + .16 * glare) * uPale) * m.x + uInk * .07 * (1. - uDay) * m.y * m.y * m.y, 1. - keep);
}`;
const VERT = 'in vec3 position; in vec2 uv; out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy * 2., 0., 1.); }';

export class Hud {
  /** outline: the combiner's corners in cabin metres, counter-clockwise from the lower left. None: the symbols ride in the helmet. sight: only the ring and dot of a reflector sight. */
  constructor(field, outline, sight = false) {
    this.sight = sight;
    this.batch = new Batch(700, field, { symbols: true });
    this.outline = outline;
    this.target = new WebGLRenderTarget(8, 8, { format: RGFormat, type: UnsignedByteType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
    this.behind = new WebGLRenderTarget(8, 8, { minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false }); // the finished canvas under the glass
    // uPale: figures go paler before a bright sky; the lamp of a reflector sight outshines even an orange one.
    this.uniforms = { uMask: { value: this.target.texture }, uDepth: { value: null }, uBehind: { value: this.behind.texture }, uFrom: { value: new Vector2() }, uSize: { value: new Vector2() }, uRect: { value: new Vector4() }, uEdge: { value: Array.from({ length: 4 }, () => new Vector4()) }, uInk: { value: sight ? [1, 0.74, 0.22] : [0.22, 1, 0.46] }, uPale: { value: sight ? 1.7 : 1 }, uDay: { value: 1 }, uReach: { value: 1 }, uRim: { value: 1 }, uSoft: { value: 14 }, uReversed: { value: 1 }, uScreen: { value: new Vector2() } };
    this.material = new RawShaderMaterial({ name: 'cockpit-hud', glslVersion: GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
    this.scene = new Scene();
    const quad = new Mesh(new PlaneGeometry(1, 1), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.camera = new OrthographicCamera();
    this.size = new Vector2();
    this.corner = Array.from({ length: 4 }, () => new Vector2());
    this.rect = { x: 0, y: 0, w: 0, h: 0 };
  }

  /** Draws for this frame and tells the rest of the game what is on the glass (CSS pixels). depth: the scene's depth texture. */
  show(gl, runtime, readings, viewProj, depth, night) {
    const { seat, cockpit } = runtime;
    gl.getDrawingBufferSize(this.size);
    const drawn = this.draw(gl, readings, seat.body, viewProj, this.size.y / 2 / Math.tan((seat.fovDeg * Math.PI) / 360), depth, night);
    const k = 1 / gl.getPixelRatio();
    const { x, y, w, h } = this.rect;
    cockpit.glassRect = drawn ? { x: x * k, y: y * k, w: w * k, h: h * k } : null;
    cockpit.shows = drawn && !this.sight ? SHOWS : null;
    cockpit.viewProj = viewProj;
  }

  draw(gl, m, body, viewProj, pxPerRad, depth, night) {
    const { size, corner, rect, uniforms, batch: b } = this;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < 4; i++) {
      if (!this.outline) corner[i].set(size.x / 2 + (i % 3 ? 1 : -1) * Math.tan(HELMET.side * DEG) * pxPerRad, size.y / 2 + Math.tan(((i < 2 ? HELMET.bottom : HELMET.top) + HELMET.rest) * DEG) * pxPerRad);
      else if (!project(corner[i], ...this.outline[i], 1, viewProj)) return false;
      else corner[i].set((corner[i].x * 0.5 + 0.5) * size.x, (corner[i].y * 0.5 + 0.5) * size.y);
      x0 = Math.min(x0, corner[i].x); x1 = Math.max(x1, corner[i].x); y0 = Math.min(y0, corner[i].y); y1 = Math.max(y1, corner[i].y);
    }
    x0 = Math.floor(Math.max(0, x0)); y0 = Math.floor(Math.max(0, y0)); x1 = Math.ceil(Math.min(size.x, x1)); y1 = Math.ceil(Math.min(size.y, y1));
    const w = x1 - x0;
    const h = y1 - y0;
    if (w < 40 || h < 40) return false;
    Object.assign(rect, { x: x0, y: size.y - y1, w, h });
    for (let i = 0; i < 4; i++) {
      const p = corner[i];
      const q = corner[(i + 1) % 4];
      const l = Math.hypot(q.x - p.x, q.y - p.y);
      const nx = -(q.y - p.y) / l;
      const ny = (q.x - p.x) / l;
      uniforms.uEdge.value[i].set(nx, ny, nx * p.x + ny * p.y, 0);
    }
    this.symbols(b, m, body, viewProj, pxPerRad * DEG, size);
    const old = gl.getRenderTarget();
    this.look(gl, x0, y0, w, h);
    const auto = gl.autoClear;
    const color = gl.getClearAlpha();
    gl.autoClear = false;
    gl.setClearAlpha(0);
    gl.setRenderTarget(this.target);
    gl.clear(true, false, false);
    gl.setClearAlpha(color);
    b.render(gl, this.target, this.target.width, this.target.height);
    uniforms.uRect.value.set(x0, y0, w, h);
    uniforms.uScreen.value.copy(size);
    uniforms.uDepth.value = depth;
    uniforms.uReversed.value = gl.capabilities.reversedDepthBuffer ? 1 : 0;
    uniforms.uDay.value = 1 - night;
    gl.setRenderTarget(null);
    gl.setViewport(x0 / gl.getPixelRatio(), y0 / gl.getPixelRatio(), w / gl.getPixelRatio(), h / gl.getPixelRatio());
    gl.render(this.scene, this.camera);
    gl.setViewport(0, 0, size.x / gl.getPixelRatio(), size.y / gl.getPixelRatio());
    gl.setRenderTarget(old);
    gl.autoClear = auto;
    return true;
  }

  /** Copies what the frame shows under the glass, at half size. Pictures grow in steps of 128 pixels: the glass changes its size with every nod. */
  look(gl, x, y, w, h) {
    const { size, target, behind, uniforms: u } = this;
    if (target.width < w || target.height < h || target.width > size.x || target.height > size.y) {
      const [W, H] = [[w, target.width, size.x], [h, target.height, size.y]].map(([need, now, most]) => Math.min(most, Math.max(Math.ceil(need / 128) * 128, now)));
      target.setSize(W, H);
      behind.setSize(W >> 1, H >> 1);
    }
    u.uSize.value.set(target.width, target.height);
    u.uFrom.value.set(Math.min(x, size.x - target.width), Math.min(y, size.y - target.height));
    const { state, properties } = gl;
    const ctx = gl.getContext();
    gl.initRenderTarget(behind);
    gl.setRenderTarget(null);
    state.setScissorTest(false);
    state.bindFramebuffer(ctx.READ_FRAMEBUFFER, null);
    state.bindFramebuffer(ctx.DRAW_FRAMEBUFFER, properties.get(behind).__webglFramebuffer);
    ctx.blitFramebuffer(u.uFrom.value.x, u.uFrom.value.y, u.uFrom.value.x + target.width, u.uFrom.value.y + target.height, 0, 0, behind.width, behind.height, ctx.COLOR_BUFFER_BIT, ctx.LINEAR);
    state.bindFramebuffer(ctx.DRAW_FRAMEBUFFER, null);
    state.bindTexture(ctx.TEXTURE_2D, properties.get(behind.texture).__webglTexture);
    ctx.generateMipmap(ctx.TEXTURE_2D);
    state.unbindTexture();
  }

  /** px: native pixels a degree at the centre of the screen. */
  symbols(b, m, body, viewProj, px, size) {
    const { rect } = this;
    const p = new Vector2();
    const q = new Vector2();
    const w = Math.max(1.6, px * 0.104); // three pixels on the owner's screen
    b.begin();
    b.halo(2.6 * w);
    this.uniforms.uReach.value = 2.6 * w;
    this.uniforms.uSoft.value = Math.max(3, 0.45 * px); // figures fade towards the edge of the glass, by the same angle on every screen
    this.uniforms.uRim.value = Math.max(1, w * (this.sight ? 0.4 : 0.72));
    b.origin(0, 0);
    b.clip(0, 0, rect.w, rect.h);
    const to = (v) => v.set((v.x * 0.5 + 0.5) * size.x - rect.x, (0.5 - v.y * 0.5) * size.y - rect.y);
    const sky = (out, heading, elevation) => projectSky(out, heading, elevation, body, viewProj) && to(out);
    const small = (t, x, y) => {
      const half = (textUnits(t) * SMALL * px) / 12 + 0.34 * px;
      b.box(x - half, y - 0.78 * SMALL * px, 2 * half, 1.56 * SMALL * px, PLATE, 0.16 * px);
      b.text(t, x, y, SMALL * px, ON, 0, 1.7);
    };
    const nose = (out) => project(out, 0, 0, -1, 0, viewProj) && to(out);
    // Boxes and tape stand still on the glass, or in the helmet.
    const cabin = this.outline ? (out, az, el) => project(out, Math.sin(az * DEG), Math.tan(el * DEG), -Math.cos(az * DEG), 0, viewProj) && to(out)
      : (out, az, el) => out.set(size.x / 2 - rect.x + Math.tan(az * DEG) * (px / DEG), size.y / 2 - rect.y - Math.tan((el + HELMET.rest) * DEG) * (px / DEG));
    if (!this.outline) {
      // Looking well away from the nose: only what matters there, and the way back.
      const e = viewProj.elements;
      const ahead = nose(q);
      const x = ahead ? q.x : -e[8] * size.x + rect.w / 2;
      const y = ahead ? q.y : e[9] * size.y + rect.h / 2;
      cabin(p, 0, 0);
      const off = Math.hypot(x - p.x, y - p.y);
      if (!ahead || off > Math.tan(HELMET.away * DEG) * (px / DEG)) { this.aside(b, m, p, px, w, Math.atan2(y - p.y, x - p.x)); return; }
    }
    if (this.sight) { // 70 mils of dashed ring round a dot, where the nose points
      if (!nose(p)) return;
      const r = 2 * px;
      for (let i = 0; i < 6; i++) b.arc(p.x, p.y, r, (i + 0.12) * (Math.PI / 3), (i + 0.88) * (Math.PI / 3), w * 1.35, ON);
      b.disc(p.x, p.y, 0.12 * px, ON);
      return;
    }
    // The figures come first: where a field stands, the bars of the ladder and their numbers step back.
    const tall = 0.98 * px; // capitals in the boxes; half their height again stays free above and below them
    const fields = [[-7.2, comma(m.kt), [`M ${m.mach.toFixed(2)}`, `G ${m.g.toFixed(1)}`]], [7.2, comma(m.ft), [m.agl < 5000 ? `R ${comma(Math.round(m.agl / 10) * 10)}` : '', climb(m.vsFpm)]]].flatMap(([az, value, rows]) => {
      if (!cabin(p, az, 1.65)) return [];
      const lines = rows.findLastIndex(Boolean) + 1;
      return [{ x: p.x, y: p.y, value, rows, half: Math.max(2.35 * px, (textUnits(value) * tall) / 12 + 0.42 * px), down: (lines ? 1.20 + lines * 1.40 : 0.98) * px }]; // five figures and a comma need more
    });
    const room = (x, y, half) => fields.reduce((k, f) => Math.min(k, 1 + Math.max(Math.abs(x - f.x) - f.half - half, f.y - 1.50 * px - y, y - f.y - f.down - 0.52 * px) / (0.25 * px)), 1); // half: of what wants to stand there
    const faded = (k) => (k < 1 ? [1, 1, 1, Math.max(0, k)] : ON);
    // Ladder: true elevations either side of the flight path's heading, so it stays under the ring in a crosswind.
    const mid = m.track;
    const tape = cabin(p, 0, 4.0) ? p.y : 0;
    b.clip(0, tape, rect.w, rect.h - tape); // nothing of the ladder runs through the heading tape
    for (let d = -90; d <= 90; d += 5) {
      const span = d ? [1.6, 3.3] : [1.7, 4.5]; // the horizon ends short of the figures: it would fade in level flight
      const el = d * DEG;
      if (!sky(p, mid, el) || p.y < -80 || p.y > rect.h + 80 || p.x < -500 || p.x > rect.w + 500) continue;
      for (const s of [-1, 1]) {
        // Bars are straight on the glass: take the slope of the horizon where the bar stands.
        if (!sky(p, mid, el) || !sky(q, mid + s * 0.02, el)) continue;
        const l = Math.hypot(q.x - p.x, q.y - p.y);
        const ux = (q.x - p.x) / l;
        const uy = (q.y - p.y) / l;
        const at = (deg, off = 0) => [p.x + ux * deg * px - uy * s * off, p.y + uy * deg * px + ux * s * off];
        const [ax, ay] = at(span[0]);
        const [bx, by] = at(span[1]);
        const ink = faded(Math.min(...[0, 0.5, 1].map((t) => room(ax + (bx - ax) * t, ay + (by - ay) * t, 0.15 * px))));
        if (ink[3] > 0) {
          if (d >= 0) b.line(ax, ay, bx, by, d ? w : w * 1.15, ink);
          else for (let i = 0; i < 4; i++) { const u = at(span[0] + i * 0.465); const v = at(span[0] + i * 0.465 + 0.305); b.line(u[0], u[1], v[0], v[1], w, ink); }
        }
        if (!d) continue;
        const tick = at(span[1], (d > 0 ? 1 : -1) * 0.36 * px);
        if (ink[3] > 0) b.line(bx, by, tick[0], tick[1], w, ink);
        const label = at(span[1] + 0.70);
        const degrees = String(Math.abs(d));
        const figure = faded(Math.min(room(label[0], label[1], (textUnits(degrees) * 0.84 * px) / 12 + 0.18 * px), (label[1] - tape - 0.5 * px) / (0.25 * px)));
        if (figure[3] > 0) b.text(degrees, label[0], label[1], 0.84 * px, figure, 0, 1.6);
      }
    }
    b.clip(0, 0, rect.w, rect.h);
    // Closing on the ground: an arrow up and two words, blinking, until the pilot has answered.
    if (m.impact < 4.5 && m.time % 0.4 < 0.26 && nose(p)) {
      const y = p.y + 3.4 * px;
      b.text('PULL UP', p.x, y, 0.98 * px, ON, 0, 1.25);
      for (const s of [-1, 1]) b.line(p.x, y - 2.5 * px, p.x + s * 1.1 * px, y - 1.4 * px, w * 1.6, ON);
      b.line(p.x, y - 2.5 * px, p.x, y - 1.0 * px, w * 1.6, ON);
    }
    // Flight path ring
    if (m.kt > 30 && sky(p, m.track, m.path)) {
      const { x, y } = p;
      const r = 0.42 * px;
      b.arc(x, y, r, 0, 6.2832, w * 1.15, ON);
      b.line(x - 3 * r, y, x - r, y, w * 1.15, ON); b.line(x + r, y, x + 3 * r, y, w * 1.15, ON); b.line(x, y - r, x, y - 2.3 * r, w * 1.15, ON);
    }
    // Fixed to the aircraft: boresight, speed, height, heading, load
    if (!nose(p)) return;
    b.line(p.x - 0.34 * px, p.y, p.x + 0.34 * px, p.y, w * 0.9, ON); b.line(p.x, p.y - 0.34 * px, p.x, p.y + 0.34 * px, w * 0.9, ON);
    for (const { x, y, value, rows, half } of fields) {
      b.box(x - half, y - tall, 2 * half, 2 * tall, PLATE, 0.16 * px);
      b.box(x - half, y - tall, 2 * half, 2 * tall, ON, 0.16 * px, w);
      b.text(value, x, y, tall, ON, 0, 1.75);
      rows.forEach((t, i) => t && small(t, x, y + (1.90 + i * 1.40) * px));
    }
    if (!cabin(p, 0, 4.2)) return;
    const { x, y } = p;
    const step = 0.42 * px; // pixels a degree of heading on the tape
    for (let i = -3; i <= 3; i++) {
      const d = (Math.round(m.hdg / 5) + i) * 5;
      const u = x + (d - m.hdg) * step;
      if (Math.abs(u - x) > 6 * px) continue;
      b.line(u, y, u, y - (d % 10 ? 0.28 : 0.46) * px, w, ON);
      if (d % 10 === 0) small(three(d), u, y - 1.20 * px);
    }
    b.line(x, y + 0.14 * px, x - 0.3 * px, y + 0.52 * px, w, ON); b.line(x, y + 0.14 * px, x + 0.3 * px, y + 0.52 * px, w, ON);
  }

  /** The helmet's short form. way: angle on the screen towards the nose. */
  aside(b, m, p, px, w, way) {
    b.text(comma(m.kt), p.x - 3.4 * px, p.y, 0.8 * px, ON, 0, 1.6);
    b.text(comma(m.ft), p.x + 3.4 * px, p.y, 0.8 * px, ON, 0, 1.6);
    b.text(three(m.hdg), p.x, p.y - 1.7 * px, 0.8 * px, ON, 0, 1.6);
    const [c, s] = [Math.cos(way), Math.sin(way)];
    const at = (u, v) => [p.x + (c * u - s * v) * px, p.y + (s * u + c * v) * px];
    for (const [a, z] of [[at(-0.9, 0), at(1.1, 0)], [at(1.1, 0), at(0.45, 0.45)], [at(1.1, 0), at(0.45, -0.45)]]) b.line(a[0], a[1], z[0], z[1], w * 1.15, ON);
  }

  dispose() { this.batch.dispose(); this.target.dispose(); this.behind.dispose(); this.material.dispose(); }
}
