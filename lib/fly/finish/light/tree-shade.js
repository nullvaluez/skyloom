import { AddEquation, BufferAttribute, BufferGeometry, Color, CustomBlending, GLSL3, Mesh, OneFactor, OrthographicCamera, RawShaderMaterial, Scene, Sphere, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { MAX_TILES } from '../../wild/forest-engine.js';
import { frameData } from '../image/frame-block.js';
import { COW, CYPRESS, FIR, FORMS, HAZE, HEDGE, JUNIPER, LOG, PINE, SCRUB, SHRUB, SNAG, SPRUCE, STAND, STAND_BARE, STAND_CONIFER, STAND_MIXED, STONE_PINE, THICKET_BARE, YOUNG } from '../nature/species.js';
import { LONE } from '../nature/forest-config.js';
import { linked } from '../pace/when-linked.js';
import { TREE_SHADE_M, TREE_UNIT } from './sun-glsl.js';

/**
 * The shade of trees from four hundred metres on. The sun maps hold those near by; past them no tree threw any,
 * and at two thousand feet with the sun behind one a whole country lay there without a shadow: flat. Seen along the
 * light every point of the land lies in one place of a picture, whatever its height: here each crown leaves how much light
 * it takes and how high above its own foot the light passes through it, so that a tree behind a house does not shade
 * the wall before it. Drawn from NATURE's rows, a few tiles a frame, into a picture nobody reads yet; then it passes over.
 */
const WIDE = 4096, LONG = 2048, ACROSS_M = 9200, ALONG_M = 9200; // finer across the light than along it: there every shadow is long
const AHEAD = 0.2, MOVE_M = 650, OLD_S = 9, SOON_S = 1.1, EASE_S = 0.7, LINES_A_FRAME = 90, TURNED = Math.cos((0.3 * Math.PI) / 180), LOWEST = Math.tan((5.5 * Math.PI) / 180);
/** What a crown takes of the light through its middle, as optical depth: needles nearly all, a bare oak a little over half. */
const NEEDLES = [SPRUCE, FIR, PINE, CYPRESS, JUNIPER, STONE_PINE, YOUNG], THIN = { [THICKET_BARE]: 0.6, [SNAG]: 0.45, [SHRUB]: 1.1, [SCRUB]: 0.8, [HEDGE]: 1.6, [COW]: 0, [LOG]: 0, [STAND_BARE]: 1.15, [STAND_CONIFER]: 3, [STAND_MIXED]: 2.1 };
const DARK = FORMS.map((_, i) => THIN[i] ?? (HAZE.includes(i) ? 0.85 : NEEDLES.includes(i) ? 2.6 : i >= STAND ? 2.8 : 2.1));

const VERTEX = /* glsl */ `precision highp float; precision highp int; precision highp usampler2D;
in vec3 position; uniform highp usampler2D uWfRows, uWfTable; uniform highp sampler2D uWfCover; uniform vec4 uWfTile[${MAX_TILES}], uWfTileB[${MAX_TILES}], uWfHand, uWfCoverAt, uU, uV, uSlant; // along the picture and up it, of the scene; how far a point moves on its way down to the picture's plane a metre of height, that plane, the sun's height (tangent)
uniform vec3 uFrom;
const float DARK[${FORMS.length}] = float[${FORMS.length}](${DARK.map((v) => v.toFixed(2)).join(',')});
out vec2 vQ; flat out vec4 vHow;
void main() {
  int c = gl_VertexID % 6, id = gl_VertexID / 6; vQ = vec2(c == 1 || c == 2 || c == 4 ? 1. : -1., c == 2 || c == 4 || c == 5 ? 1. : -1.); vHow = vec4(0.); gl_Position = vec4(2., 2., 2., 1.);
  ivec2 at = ivec2(id & 2047, id >> 11); uvec4 m = texelFetch(uWfTable, at, 0); if ((m.y & 64u) == 0u) return;
  int form = int(m.y & 63u); float dark = DARK[form]; if (dark <= 0.) return;
  uvec4 t = texelFetch(uWfRows, at, 0); int line = 2048 + at.y, slot = int(texelFetch(uWfCover, ivec2(line & 63, line >> 6), 0).r * 255. + .5); vec4 A = uWfTile[slot], B = uWfTileB[slot]; if (A.w <= 0.) return;
  float k = B.z, r = float(t.y & 255u) * .12, h = float(t.y >> 8 & 255u) * .25, closed = float(t.z >> 16 & 255u) / 255., thinned = float(m.y >> 16 & 255u) / 255.;
  vec2 p = A.xy + vec2(float(t.x & 65535u), float(t.x >> 16)) / 65536. * A.z;
  // Single trees near by, stands of them farther off: as they are drawn (tree-material.js, wfTree).
  float d = distance(p, uFrom.xz) / k, hand = smoothstep(uWfHand.x, uWfHand.y, d), part = A.w; bool stand = form >= ${STAND} || A.z > 5e3 * k;
  if (stand) { if (form < ${STAND}) hand = smoothstep(${LONE[0].toFixed(2)} * uWfHand.x, ${LONE[1].toFixed(2)} * uWfHand.y, d); ivec2 q = ivec2(floor((p - uWfCoverAt.xy) * uWfCoverAt.z)); float near = all(greaterThanEqual(q, ivec2(0))) && all(lessThan(q, ivec2(32))) ? texelFetch(uWfCover, q, 0).r : 0.; part *= 1. - near * (1. - hand); } else part *= 1. - hand;
  if (part < .02) return;
  // Seen along the light a crown is an ellipse: as wide as it is, as long as it is high and low the sun.
  float up = .56 * h, tall = .44 * h, reach = sqrt(r * r + tall * tall / (uSlant.w * uSlant.w)); vec2 way = normalize(uSlant.xy), side = vec2(-way.y, way.x), mid = p + uSlant.xy * (uintBitsToFloat(m.x) + up - uSlant.z) + (side * vQ.x * r + way * vQ.y * reach) * k;
  gl_Position = vec4(vec2(dot(mid, uU.xy) + uU.z, dot(mid, uV.xy) + uV.z) * 2. - 1., 0., 1.);
  vHow = vec4(dark * part * mix(1., .66, closed) * (1. - .55 * thinned) * (.75 + .5 * float(t.y >> 24) / 255.), up, reach * uSlant.w, float(t.z >> 24) / 255. * 40.); // in a wood each stands with half its crown in the next
}`;
const FRAGMENT = /* glsl */ `precision highp float; in vec2 vQ; flat in vec4 vHow; layout(location = 0) out vec4 oC;
void main() {
  float q = dot(vQ, vQ); if (q >= 1.) discard;
  float boughs = 1. + .55 * sin(vQ.x * 5.3 + vHow.w) * sin(vQ.y * 7.7 + vHow.w * 1.7), a = clamp(vHow.x * sqrt(1. - q) * boughs * .25, 0., 1.);
  oC = vec4(a, a * clamp((vHow.y + vQ.y * vHow.z) / ${TREE_SHADE_M.toFixed(1)}, 0., 1.), 0., 0.);
}`;

export class TreeShade {
  /** uniforms: those of the forest (nature/tree-material.js). */
  constructor(uniforms) {
    const { uWfRows, uWfTable, uWfCover, uWfTile, uWfTileB, uWfHand, uWfCoverAt } = uniforms;
    this.own = { uU: { value: new Vector4() }, uV: { value: new Vector4() }, uSlant: { value: new Vector4() }, uFrom: { value: new Vector3() } };
    this.material = new RawShaderMaterial({ name: 'light-tree-shade', glslVersion: GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { uWfRows, uWfTable, uWfCover, uWfTile, uWfTileB, uWfHand, uWfCoverAt, ...this.own }, depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor });
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3)); g.setDrawRange(0, 3); g.boundingSphere = new Sphere(new Vector3(), Infinity);
    const m = (this.mesh = new Mesh(g, this.material)); m.frustumCulled = false; m.isBatchedMesh = true; m._matricesTexture = m._indirectTexture = m._colorsTexture = m.colorTexture = null; m._multiDrawStarts = new Int32Array(MAX_TILES); m._multiDrawCounts = new Int32Array(MAX_TILES); m._multiDrawCount = 0;
    this.scene = new Scene(); this.scene.matrixWorldAutoUpdate = false; this.scene.add(m); this.camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1); this.clear = new Color();
    this.layers = null; this.states = [null, null]; this.work = null; this.ease = 1; this.stats = { drawn: 0, lines: 0 };
  }

  /** One texture of two layers with their small sizes, on a unit of its own that three never touches. */
  _create(renderer) {
    const gl = renderer.getContext(), { state, properties } = renderer, levels = Math.floor(Math.log2(WIDE)) + 1; this.gl = gl; this.state = state; this.texture = gl.createTexture();
    state.activeTexture(gl.TEXTURE0 + TREE_UNIT); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texture); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RG8, WIDE, LONG, 2);
    for (const [name, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, name, v);
    this.layers = [0, 1].map((i) => {
      const target = new WebGLRenderTarget(WIDE, LONG, { depthBuffer: false }), buffer = gl.createFramebuffer(); state.bindFramebuffer(gl.FRAMEBUFFER, buffer); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.texture, 0, i);
      Object.assign(properties.get(target), { __webglFramebuffer: buffer, __useDefaultFramebuffer: false }); return target;
    });
    state.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /**
   * After NATURE's table is drawn. tiles: the forest's; eye: scene; ax, az: the origin's anchor; k: scene units a metre; way: where one flies (scene x, z, unit); ground: metres under the eye;
   * weight: how much of the forest stands; hurry: nobody sees the world yet; cast: how far the sun maps hold the trees (m).
   */
  update(renderer, { tiles, eye, ax, az, k, way, ground, weight, hurry, now, dt, cast }) {
    const { tree, sunE, sunDir } = frameData, x = eye.x + ax, z = eye.z + az, on = weight > 0.5 && sunE[1] > 0.004 && sunDir[1] > 0.02;
    if (this.ease < 1) this.ease = Math.min(1, this.ease + dt / EASE_S);
    if (!on) { tree[25] = 0; this.states[0] = this.states[1] = this.work = null; return; }
    if (!this.layers) { if (!(this.known ||= linked(renderer, this.scene, this.camera, null))) return; this._create(renderer); }
    if (!this.work) this._begin(tiles, { x, z, k, way, ground, hurry, now });
    if (this.work) this._go(renderer, eye, ax, az, hurry ? Infinity : LINES_A_FRAME, now);
    this._tell(tree, ax, az, cast);
  }

  /** Is there a reason to draw it anew? Then lay out where it lies. */
  _begin(tiles, { x, z, k, way, ground, hurry, now }) {
    const s = this.states[0], cx = x + way[0] * AHEAD * ACROSS_M * k, cz = z + way[1] * AHEAD * ALONG_M * k; let { sunDir } = frameData, sig = 0;
    for (const t of tiles.values()) if (t.slot >= 0 && t.state === 'live' && t.birth > 0) sig = (Math.imul(sig, 31) + t.slot * 977 + Math.round(t.birth * 6) + t.line) | 0;
    if (s) {
      const age = now - s.when, moved = Math.hypot(cx - s.over[0], cz - s.over[1]) > MOVE_M * k, turned = s.dir[0] * sunDir[0] + s.dir[1] * sunDir[1] + s.dir[2] * sunDir[2] < TURNED;
      if (this.ease < 1 || !(moved || turned || age > OLD_S || (sig !== s.sig && age > (hurry ? 0.2 : SOON_S)))) return;
      if (!turned) sunDir = s.dir;
    }
    const flat = Math.hypot(sunDir[0], sunDir[2]) || 1, tan = Math.max(LOWEST, sunDir[1] / flat), wx = -sunDir[0] / flat, wz = -sunDir[2] / flat, size = Math.round(k * 200) / 200, u = 1 / (ACROSS_M * size), v = 1 / (ALONG_M * size), slant = [(wx / tan) * k, (wz / tan) * k]; // away from the sun: up the picture
    // Its grid stands still: the next picture lies whole texels beside the last, on a plane at the height of the sea, or the shade of the whole land would breathe each time one passes over.
    const onto = (v, texel) => Math.round(v / texel) * texel, px = cx + slant[0] * ground, pz = cz + slant[1] * ground, a = onto(pz * wx - px * wz, 1 / (u * WIDE)), b = onto(px * wx + pz * wz, 1 / (v * LONG));
    const list = []; for (const t of tiles.values()) if (t.slot >= 0 && t.state === 'live' && t.birth > 0 && Math.max(Math.abs(t.cx - cx), Math.abs(t.cz - cz)) < 0.75 * ACROSS_M * k + t.span / 2) list.push([t, t.slot, 0]);
    this.work = { layer: s ? 1 - s.layer : 0, list, at: 0, first: true, over: [cx, cz], x: b * wx - a * wz, z: b * wz + a * wx, when: now, sig, dir: [...sunDir.slice(0, 3)], u: [-wz * u, wx * u], v: [wx * v, wz * v], slant, plane: 0, tan };
  }

  /** Some of its lines; when all are in it, it is what everybody reads. */
  _go(renderer, eye, ax, az, lines, now) {
    const w = this.work, M = this.mesh, gl = this.gl; let n = 0;
    while (w.at < w.list.length && lines > 0 && n < MAX_TILES) {
      const q = w.list[w.at], [t, slot, from] = q; if (t.slot !== slot) { w.at++; continue; }
      const most = Math.min(lines, t.nLines - from); M._multiDrawStarts[n] = (t.start + from * 2048) * 6; M._multiDrawCounts[n++] = most * 2048 * 6; lines -= most; q[2] += most; if (q[2] >= t.nLines) w.at++;
    }
    M._multiDrawCount = n; const { uU, uV, uSlant, uFrom } = this.own, X = w.x - ax, Z = w.z - az; // the scene moves with its origin
    uU.value.set(...w.u, 0.5 - w.u[0] * X - w.u[1] * Z, 0); uV.value.set(...w.v, 0.5 - w.v[0] * X - w.v[1] * Z, 0); uSlant.value.set(...w.slant, w.plane, w.tan); uFrom.value.copy(eye);
    const target = renderer.getRenderTarget(), auto = renderer.autoClear, color = renderer.getClearColor(this.clear), alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(this.layers[w.layer]); if (w.first) { renderer.setClearColor(0x000000, 0); renderer.clear(true, false, false); w.first = false; } renderer.autoClear = false;
    try { if (n) renderer.render(this.scene, this.camera); } finally { renderer.setRenderTarget(target); renderer.autoClear = auto; renderer.setClearColor(color, alpha); }
    this.stats.lines += M._multiDrawCounts.subarray(0, n).reduce((a, c) => a + c, 0) / 12288;
    if (w.at < w.list.length) return;
    renderer.state.activeTexture(gl.TEXTURE0 + TREE_UNIT); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texture); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    this.states = [w, this.states[0]]; this.ease = this.states[1] ? 0 : 1; this.work = null; this.stats.drawn++; this.states[0].when = now;
  }

  /** The two pictures for the shaders (sun-glsl.js, flyTreeSun): three numbers of four each, then how much of the new one shows, how strong, where they begin. */
  _tell(tree, ax, az, cast) {
    const gl = this.gl, [now, was] = this.states; if (!now) { tree[25] = 0; return; }
    [now, was ?? now].forEach((s, i) => { const o = i * 12, X = s.x - ax, Z = s.z - az; tree.set([s.u[0], s.u[1], 0.5 - s.u[0] * X - s.u[1] * Z, s.layer, s.v[0], s.v[1], 0.5 - s.v[0] * X - s.v[1] * Z, 0, s.slant[0], s.slant[1], s.plane, 0], o); });
    tree[24] = this.ease * this.ease * (3 - 2 * this.ease); tree[25] = 1; tree[26] = 0.72 * cast[0]; tree[27] = 0.75 * cast[1]; // it stands before the maps' own begin to shrink away
    this.state.activeTexture(gl.TEXTURE0 + TREE_UNIT); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texture);
  }

  reset() { this.states = [null, null]; this.work = null; frameData.tree[25] = 0; }
  dispose() { this.reset(); if (this.gl) this.gl.deleteTexture(this.texture); this.material.dispose(); this.mesh.geometry.dispose(); }
}
