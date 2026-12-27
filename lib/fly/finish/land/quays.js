import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Group, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBuffer, InterleavedBufferAttribute, Mesh, MeshStandardMaterial, Vector3, Vector4 } from 'three';
import { GROUND_GLSL } from '../../wild/forest-ground.js';
import { LAND_UNIFORMS } from './canvas.js';
import { LAND_DECL, LAND_LAMPS } from './ground-shader.js';
import { DECK, DECK_M, POLY, QUAY, TILE_UNITS, whole } from './kit-format.js';

/**
 * What stands up at the water's edge: quay walls with the tide's green foot and
 * a coping stone, piers and docks with a deck of their own. The rows come from
 * the street kits; the vertex shader puts them on the ground that is drawn. Two
 * draws for all tiles; the main thread copies a tile's rows once, when it comes.
 */
const TILES = 12, WALLS = 12288, POINTS = 49152, REACH_M = 1700;
const EQUATOR = 2 * Math.PI * 6378137, SPAN = EQUATOR / 2 ** 14;
const LAMPS = LAND_LAMPS.replace('vEarthFlat', 'vPlan'); // the ground's line, at a quay's own place
const heights = `float[4](${DECK_M.map((v) => v.toFixed(2)).join(', ')})`;

const PLACE = /* glsl */ `
${GROUND_GLSL}
uniform vec4 uQuayTile[${TILES}], uQuayEye; uniform vec3 uQuayBend; // a tile's corner x z (scene), its unit, how far it has come; the eye, scene units a metre; bend: centre x z, strength
const float DECK_M[4] = ${heights};
// The water at p: the sea lies at 0, a lake where the ground does.
float quayLevel(vec2 p, float d) { float h = wfHeight(p, d); return h < -9e3 ? h : h < 6. ? 0. : h; }
vec3 quayPut(vec2 p, float y) { vec2 b = p - uQuayBend.xy; return vec3(p.x, y - dot(b, b) * uQuayBend.z, p.y); }
`;

/** Walls and the sides of piers: an instance is one straight piece, its corners [end, point of the profile, face]. */
function wallMaterial(uniforms) {
  const m = new MeshStandardMaterial({ roughness: 0.85, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, LAND_UNIFORMS);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${PLACE}\nattribute vec4 aLine, aWay, aMore;${whole('aLine', 'aWay', 'aMore')}varying vec4 vQuay; varying vec2 vPlan; flat varying vec3 vWhat; // along, above the water, across, height of the top (m); deck, dice, face`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `
vec4 tile_ = uQuayTile[int(aMore.w)]; vec2 from_ = tile_.xy + aLine.xy * tile_.z, to_ = tile_.xy + aLine.zw * tile_.z, sea_ = normalize(vec2(from_.y - to_.y, to_.x - from_.x) + vec2(1e-6, 0.));
vec3 objectNormal = position.z < .5 ? vec3(sea_.x, 0., sea_.y) : position.z < 1.5 ? vec3(0., 1., 0.) : vec3(-sea_.x, 0., -sea_.y);`)
      .replace('#include <begin_vertex>', /* glsl */ `
vec3 transformed = vec3(0., -1e6, 0.); int deck_ = int(aMore.y); vec2 at_ = position.x < .5 ? from_ : to_, way_ = (position.x < .5 ? aWay.xy : aWay.zw) / 4096.;
float k_ = uQuayEye.w, d_ = distance(at_, uQuayEye.xz), level_ = quayLevel(at_, d_), size_ = tile_.w * (1. - smoothstep(${(REACH_M * 0.72).toFixed(1)}, ${REACH_M}., d_ / k_)), long_ = distance(from_, to_) / k_;
vQuay = vec4(0.); vPlan = vec2(0.); vWhat = vec3(aMore.yz, position.z);
if (size_ > 0. && level_ > -9e3) {
  float high_ = DECK_M[deck_], wide_ = deck_ == 0 ? .95 : deck_ == ${DECK.dock} ? .16 : .42;
  if (deck_ == 0) { float back_ = wfHeight(at_ - way_ * 3.5 * k_, d_); high_ = max(high_, min(back_ - level_, 4.) + .3); }
  high_ = mix(-.6, high_, size_); bool top_ = position.y > .5 && position.y < 2.5, in_ = position.y > 1.5;
  float y_ = top_ ? high_ : in_ ? high_ - 1.4 : deck_ == ${DECK.dock} ? -.25 : -4.; vec2 p_ = at_ - way_ * (in_ ? wide_ : 0.) * k_;
  transformed = quayPut(p_, level_ + y_); vQuay = vec4(aMore.x * .1 + position.x * long_, y_, in_ ? wide_ : 0., high_); vPlan = at_ - way_ * k_;
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${LAND_DECL}varying vec4 vQuay; varying vec2 vPlan; flat varying vec3 vWhat; float quayWet = 0.;
float qHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float qNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(qHash(i), qHash(i + vec2(1., 0.)), f.x), mix(qHash(i + vec2(0., 1.)), qHash(i + 1.), f.x), f.y); }
float qLine(float x, float period, float wide, float px) { float d = abs(fract(x / period + .5) - .5) * period; return (1. - smoothstep(wide * .5, wide * .5 + px, d)) * clamp(wide / px, 0., 1.); }`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
{
  float x = vQuay.x, y = vQuay.y, px = max(fwidth(x) + fwidth(y), .02), dice = vWhat.y / 32767., tone = qNoise(vec2(x * .13, y * .5)) * .5 + qNoise(vec2(x * .7, y * 1.9)) * .3 + qNoise(vec2(x * 3.1, y * 5.)) * .2; int deck = int(vWhat.x + .5), face = int(vWhat.z + .5); vec3 c;
  bool stone = fract(dice * 7.3) < .45, sheet = !stone && fract(dice * 7.3) > .85;
  if (face != 0) { c = (deck == ${DECK.dock} ? vec3(.30, .295, .28) : vec3(.315, .305, .285)) * mix(.78, 1.12, tone) * (1. - .35 * qLine(x, 1.5, .03, px)); }
  else if (deck == ${DECK.dock}) c = vec3(.235, .23, .215) * mix(.7, 1.1, tone) * (1. - .5 * qLine(x, 3., .08, px));
  else if (deck != 0) { // a beam on piles, with the dark below the deck between them
    float beam = vQuay.w - .85, pile = qLine(x, deck == ${DECK.stilts} ? 6.4 : 3.2, deck == ${DECK.stilts} ? .55 : .42, px); if (deck == ${DECK.stilts} && y < beam && pile < .5) discard;
    c = y > beam ? vec3(.245, .235, .215) * mix(.72, 1.1, tone) * (1. - .55 * qLine(x + 1.6, 6.4, .34, px)) : mix(vec3(.006, .007, .008), vec3(.090, .074, .056) * mix(.6, 1.2, tone), pile);
  } else {
    c = sheet ? vec3(.120, .078, .052) * mix(.62, 1.15, smoothstep(-.4, .4, cos(x * 9.2))) : stone ? vec3(.235, .222, .200) : vec3(.275, .265, .245);
    if (stone) { float row = floor(y / .62); vec2 cell = vec2(floor(x / 1.7 + .5 * mod(row, 2.)), row); c *= mix(.80, 1.16, qHash(cell)) * (1. - .45 * max(qLine(y, .62, .035, px), qLine(x + .85 * mod(row, 2.), 1.7, .035, px))); }
    else if (!sheet) c *= (1. - .4 * qLine(x, 6., .05, px)) * (1. - .12 * qLine(y, 1.2, .04, px));
    c *= mix(.74, 1.10, tone) * (1. - .30 * smoothstep(.45, .9, qNoise(vec2(x * 1.7, y * .12 + 9.))) * smoothstep(vQuay.w, vQuay.w - 1.4, y)); // rain has run down it
    c = mix(c, vec3(.018), .9 * qLine(x + 2., 9.5, .34, px) * step(y, vQuay.w - .25) * step(.3, y) * step(.55, dice)); // fenders where ships come in
  }
  // The tide: green and black to its mark, a pale line of barnacles, darker stone where the spray reaches.
  if (face == 0) { float mark = .55 + .38 * qNoise(vec2(x * .8, 3.)) + .12 * qNoise(vec2(x * 4., 5.)); quayWet = smoothstep(mark + .5, mark - .1, y); c = mix(c * mix(1., .62, smoothstep(mark + .7, mark, y)), vec3(.026, .033, .018) * mix(.6, 1.3, tone), smoothstep(mark + .08, mark - .12, y) * .93); }
  diffuseColor.rgb = c; landSample(vPlan, dFdx(vPlan), dFdy(vPlan)); landReply.b = 0.; earthWater_ = 0.;
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .32, quayWet);')
      .replace('#include <opaque_fragment>', `${LAMPS.replaceAll('earthWater', 'earthWater_').replace('4. *', '(vWhat.z > .5 ? 4. : 1.4) *')}\n#include <opaque_fragment>`)
      .replace('void main() {', 'float earthWater_ = 0.;\nvoid main() {');
  };
  m.customProgramCacheKey = () => 'land-quay-walls-3';
  return m;
}

/** Decks: the pier's own polygon, lifted, painted by the ground canvas. */
function deckMaterial(uniforms) {
  const m = new MeshStandardMaterial({ roughness: 0.86, metalness: 0, side: DoubleSide });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, LAND_UNIFORMS);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${PLACE}\nattribute vec4 aPoint;${whole('aPoint')}varying vec2 vPlan;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
      .replace('#include <begin_vertex>', /* glsl */ `
vec4 tile_ = uQuayTile[int(aPoint.z)]; vec2 at_ = tile_.xy + aPoint.xy * tile_.z; float d_ = distance(at_, uQuayEye.xz), level_ = quayLevel(at_, d_), size_ = tile_.w * (1. - smoothstep(${(REACH_M * 0.72).toFixed(1)}, ${REACH_M}., d_ / uQuayEye.w));
vPlan = at_; vec3 transformed = size_ > 0. && level_ > -9e3 ? quayPut(at_, level_ + mix(-.8, DECK_M[int(aPoint.w)] - .14, size_)) : vec3(0., -1e6, 0.);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${LAND_DECL}varying vec2 vPlan;`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
landSample(vPlan, dFdx(vPlan), dFdy(vPlan)); { vec3 paint = landColour.rgb / max(landColour.a, .004); diffuseColor.rgb = mix(vec3(.17, .155, .13), paint * paint, smoothstep(.1, .5, landColour.a) * landGot) * mix(1., landReply.g, landGot); }`)
      .replace('#include <opaque_fragment>', `${LAMPS.replace(' * (1. - earthWater)', '')}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'land-quay-decks-3';
  return m;
}

export class Quays {
  constructor() {
    this.uniforms = {
      uQuayTile: { value: Array.from({ length: TILES }, () => new Vector4()) }, uQuayEye: { value: new Vector4() }, uQuayBend: { value: new Vector3() },
      uWfHeights: { value: null }, uWfNowAt: { value: [] }, uWfWasAt: { value: [] }, uWfGround: { value: new Vector4() }, uWfReach: { value: new Vector3() },
    };
    const corners = [], index = [];
    for (let face = 0; face < 3; face++) { const at = corners.length / 3; for (const [end, point] of [[0, 0], [1, 0], [1, 1], [0, 1]]) corners.push(end, face + point, face); index.push(at, at + 1, at + 2, at, at + 2, at + 3); }
    this.rows = new InstancedInterleavedBuffer(new Int16Array(WALLS * QUAY), QUAY); this.rows.setUsage(DynamicDrawUsage);
    const g = new InstancedBufferGeometry(); g.setIndex(index); g.setAttribute('position', new BufferAttribute(new Float32Array(corners), 3));
    ['aLine', 'aWay', 'aMore'].forEach((n, i) => g.setAttribute(n, new InterleavedBufferAttribute(this.rows, 4, i * 4, true))); g.instanceCount = 0;
    this.points = new InterleavedBuffer(new Int16Array(POINTS * POLY), POLY); this.points.setUsage(DynamicDrawUsage);
    const at = new InterleavedBufferAttribute(this.points, POLY, 0, true), d = new BufferGeometry(); d.setAttribute('aPoint', at); d.setAttribute('position', at); d.setDrawRange(0, 0);
    this.group = new Group(); this.group.name = 'land-quays';
    // update() supplies the three ground layers once the land kits have mounted.
    this.group.visible = false;
    this.walls = new Mesh(g, wallMaterial(this.uniforms)); this.decks = new Mesh(d, deckMaterial(this.uniforms));
    for (const [o, name] of [[this.walls, 'land-quay-walls'], [this.decks, 'land-quay-decks']]) { o.name = name; o.frustumCulled = false; o.matrixAutoUpdate = false; o.receiveShadow = true; o.userData.paceRange = true; this.group.add(o); }
    this.slots = Array.from({ length: TILES }, () => ({ key: '', x: 0, z: 0, ease: 0 })); this.checked = -9; this.stats = { tiles: 0, walls: 0, points: 0 };
  }

  /** Lays the rows of all tiles in memory behind one another. */
  _fill(tiles) {
    let n = 0, p = 0;
    for (const t of tiles) {
      const slot = this.slots.findIndex((s) => s.key === t.key), { rows, deck } = t.sea;
      if (slot < 0 || n + rows.length / QUAY > WALLS || p + deck.length / POLY > POINTS) continue;
      this.rows.array.set(rows, n * QUAY); for (let i = 0; i < rows.length; i += QUAY) this.rows.array[n * QUAY + i + 11] = slot; n += rows.length / QUAY;
      this.points.array.set(deck, p * POLY); for (let i = 0; i < deck.length; i += POLY) this.points.array[p * POLY + i + 2] = slot; p += deck.length / POLY;
    }
    this.rows.clearUpdateRanges(); this.rows.addUpdateRange(0, n * QUAY); this.rows.needsUpdate = true; this.points.clearUpdateRanges(); this.points.addUpdateRange(0, p * POLY); this.points.needsUpdate = true;
    this.walls.geometry.instanceCount = n; this.decks.geometry.setDrawRange(0, p); Object.assign(this.stats, { tiles: tiles.length, walls: n, points: p });
  }

  /** ctx: { renderer, kits, maps (runtime.groundMaps.uniforms), bend, anchor, eye, x, z (map place), k, dt, now } */
  update({ renderer, kits, maps, bend, anchor, eye, x, z, k, dt, now }) {
    const u = this.uniforms; this.group.visible = !!maps; if (!maps) return;
    if (now - this.checked > 0.5) {
      this.checked = now; const tiles = kits.seaside(x, z).slice(0, TILES), keys = new Set(tiles.map((t) => t.key)); let changed = false;
      for (const s of this.slots) if (s.key && !keys.has(s.key)) { s.key = ''; changed = true; }
      for (const t of tiles) if (!this.slots.some((s) => s.key === t.key)) { const s = this.slots.find((q) => !q.key); if (s) { Object.assign(s, { key: t.key, x: t.x * SPAN - EQUATOR / 2, z: t.y * SPAN - EQUATOR / 2, ease: 0 }); changed = true; } }
      if (changed) this._fill(tiles);
    }
    this.walls.visible = this.walls.geometry.instanceCount > 0; this.decks.visible = this.stats.points > 0;
    // They rise when they can be drawn: until its program is linked the picture leaves a thing out.
    const linked = this.group.children.every((o) => { const p = renderer.properties.get(o.material).currentProgram; return !o.visible || (p && (!p.isReady || p.isReady())); });
    this.slots.forEach((s, i) => { s.ease = !s.key ? 0 : linked ? Math.min(1, s.ease + dt / 0.8) : 0; u.uQuayTile.value[i].set(s.x - anchor.x, s.z - anchor.z, SPAN / TILE_UNITS, s.ease * s.ease * (3 - 2 * s.ease)); });
    u.uQuayEye.value.set(eye.x, eye.y, eye.z, k); u.uQuayBend.value.set(bend.uBendCenter.value.x, bend.uBendCenter.value.y, bend.uBendK.value);
    for (const n of ['uWfHeights', 'uWfNowAt', 'uWfWasAt', 'uWfGround', 'uWfReach']) u[n].value = maps[n].value;
  }

  dispose() { for (const o of this.group.children) { o.geometry.dispose(); o.material.dispose(); } }
}
