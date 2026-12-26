/**
 * NATURE: what a tree knows of its place, worked out for all of them in turn
 * and read by everybody who draws one: the forest's own passes, their depth,
 * the shadows. The corners of a hundred thousand trees asked the height maps,
 * the season, the photo and the noise anew in each pass, in every picture, and
 * that was most of their price. Every tree comes round ten times a second, and
 * thirty times while the drawn ground under them is moving.
 *
 * One texel a tree, at the address of its row (forest-engine.js), RGBA32UI:
 *   x  height of the drawn ground at its root, as a float
 *   y  its form today (6 bits), 64: it stands; leaves turned, leaves gone, snow on it (8 bits each)
 *   z  what its leaves or twigs reflect, 10 bits a colour, as a root
 *   w  the steepness of its slope (to 2.55), how the slope lies to the sun (to 4), snow on the ground, sun past the hills (8 bits each)
 */
import { NearestFilter, RGBAIntegerFormat, UnsignedIntType, WebGLRenderTarget } from 'three';
import { MAX_TILES, PHOTO_COLS, PHOTO_ROWS } from '../../wild/forest-engine.js';
import { PHOTO } from '../../wild/forest-photo.js';
import { lookShadowTerrainSoft, lookShadowTerrainSoftUniform } from '../../look-shadow.js';
import { TERRAIN_SHADOW_UNIFORMS, terrainShadowGLSL, terrainShadowMode } from '../../terrain-shadow.js';
import { HOMES_MASK_GLSL } from '../homes/mask.js';
import { FRAME_GLSL } from '../image/frame-block.js';
import { Quad } from '../image/quad.js';
import { linked } from '../pace/when-linked.js';
import { BARE_OF, COW, DECIDUOUS, FORMS, STAND, STAND_BARE, STAND_CONIFER, STAND_MIXED } from './species.js';
import { NEEDLES, PLACE_GLSL, TWIGS, leafOf, n3, table } from './tree-material.js';

const vec = (c) => `vec3(${c.map(n3).join(',')})`;
const fragment = (sun) => /* glsl */ `precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D; precision highp sampler2DArray;
layout(location = 0) out highp uvec4 oTree;
${FRAME_GLSL}
uniform highp usampler2D uWfRows; uniform sampler2D uWfPhoto, uWfCover; uniform vec4 uWfTile[${MAX_TILES}], uWfTileB[${MAX_TILES}]; uniform vec3 uWfEye;
${table('vec3', 'NAT_LEAF', FORMS.map((_, i) => leafOf(i, 0)), vec)}
${table('vec3', 'NAT_TURN', FORMS.map((_, i) => leafOf(i, 1)), vec)}
${table('vec3', 'NAT_LATE', FORMS.map((_, i) => leafOf(i, 2)), vec)}
${table('int', 'NAT_FALLS', DECIDUOUS, String)}
${table('int', 'NAT_BARE', BARE_OF, String)}
${table('float', 'NAT_TWIGS', FORMS.map((_, i) => (TWIGS[i] ? 1 : 0)), n3)}
${table('float', 'NAT_NEEDLE', FORMS.map((_, i) => (NEEDLES.includes(i) ? 1 : i === STAND_MIXED ? 0.5 : 0)), n3)}
${PLACE_GLSL}
${HOMES_MASK_GLSL}
${sun}
uint byte(float v, int at) { return uint(clamp(v, 0., 1.) * 255. + .5) << at; }
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); uvec4 t = texelFetch(uWfRows, at, 0); oTree = uvec4(0u);
  int line = 2048 + at.y, slot = int(texelFetch(uWfCover, ivec2(line & 63, line >> 6), 0).r * 255. + .5); vec4 A = uWfTile[slot];
  if (A.w <= 0. || A.z <= 0. || (t.y | t.z) == 0u) return;
  vec2 own2 = vec2(float(t.x & 65535u), float(t.x >> 16)) / 65536., p = A.xy + own2 * A.z;
  if (uWfTileB[slot].w < .5 && homeStands(p)) return; // HOMES: a home or its drive is here; whoever plants a garden knows that
  float hash = float(t.y >> 24) / 255., tone = float(t.z >> 24) / 255., k = uWfTileB[slot].z; int form = int(t.y >> 16 & 255u);
  float flatD = distance(p, uWfEye.xz), y = wfHeight(p, flatD); if (y < -9e3) return;
  // The season, by the height the tree stands at and by the tree itself: no two turn on one day.
  vec4 now = natSeason(y); float own = fract(tone * 7.31 + hash * 3.7), turned = 0., thinned = 0.;
  // Snow lies on the ground long before it stays on branches: those are white near the ridge, and bare in the valley under it.
  float snow = smoothstep(.45, 1.05, now.w + .24 * (own - .5));
  if (form == ${COW} && now.w > .3) return;
  if (NAT_FALLS[form] > 0) {
    // A mixed stand has no winter picture of its own: some patches of it are the firs, the others what stands bare between them.
    if (own < now.y * 1.12 - .06 && NAT_FALLS[form] == 1) form = form == ${STAND_MIXED} ? (hash < .45 ? ${STAND_CONIFER} : ${STAND_BARE}) : NAT_BARE[form];
    else { turned = clamp(now.x * 1.75 - .75 * fract(own * 5.7 + .3), 0., 1.); thinned = now.y * .62; }
  }
  float e = (flatD < uWfReach.x * .8 ? 7. : flatD < uWfReach.y * .8 ? 14. : 40.) * k;
  float gx = wfHeight(p + vec2(e, 0.), flatD), gz = wfHeight(p + vec2(0., e), flatD);
  vec2 fall = gx < -9e3 || gz < -9e3 ? vec2(0.) : (y - vec2(gx, gz)) / e * k;
  // How the hillside lies to the sun, against level ground: a wood on the far side of a hill stands in its own shade, and so does the floor under it.
  float sunny = max(0., dot(normalize(vec3(fall.x, 1., fall.y)), flyF.sunDir.xyz));

  // What the leaves reflect: the species in its season, a little of the place's own value and hue, the cast of its stand and its own. No two neighbours are of one tone; from far away they run together.
  vec2 cell = vec2(mod(float(slot), ${PHOTO_COLS}.), floor(float(slot) / ${PHOTO_COLS}.)), uv = (cell + clamp(own2, ${(0.5 / PHOTO).toFixed(6)}, ${(1 - 0.5 / PHOTO).toFixed(6)})) / vec2(${PHOTO_COLS}., ${PHOTO_ROWS}.);
  vec4 ph = textureLod(uWfPhoto, uv, 0.); const vec3 Y = vec3(.2126, .7152, .0722);
  vec3 c = mix(NAT_LEAF[form], mix(NAT_TURN[form], NAT_LATE[form], fract(hash * 3.1 + tone)), smoothstep(.0, .85, turned));
  // Needles rest as well: in the cold they are a dull olive with some blue in it, and the photo of a day in June has no say.
  float rest = NAT_NEEDLE[form] * (1. - now.z); c = mix(c, dot(c, Y) * vec3(.90, 1.035, .86), .72 * rest);
  if (ph.a > .5) {
    float yp = max(dot(ph.rgb, Y), .006), green = smoothstep(.0, .25, (ph.g - max(ph.r, ph.b)) / yp);
    c = mix(c, ph.rgb * dot(c, Y) / yp, .22 * green * (1. - turned) * (1. - .85 * rest));
    c *= clamp(pow(yp / .045, .30), .82, 1.22);
  }
  float calm = smoothstep(350., 1500., length(vec2(flatD / k, y - uWfEye.y)));
  float much = (NAT_TWIGS[form] > .5 ? .5 : mix(1., .7, NAT_NEEDLE[form])) * (1. - .55 * calm);
  vec2 q = p + uWfPhase, stand = vec2(wfPatch(q / 128.), wfPatch(q / 48. + 311.)) - .5;
  float swell = form >= ${STAND} ? .3 : 1.; // far off a wood has the grain of its crowns (bare-crowns.js), not swells a hundred metres wide
  float light = much * (.66 * (tone - .5) * swell + .20 * stand.y * swell) + .34 * stand.x * swell, hue = much * (.85 * (hash - .5) * swell + .4 * stand.y * swell) - .55 * stand.x * swell;
  c = mix(vec3(dot(c, Y)) * vec3(1.08, 1.02, .86), c, .88); // a wood in haze-free light is olive, not billiard green
  c *= exp(light) * vec3(1. + .30 * hue, 1. + .02 * hue, 1. - .28 * hue);

  uvec3 root = uvec3(sqrt(clamp(c, 0., 1.)) * 1023. + .5);
  oTree = uvec4(floatBitsToUint(y), uint(form) | 64u | byte(turned, 8) | byte(thinned, 16) | byte(snow, 24), root.x | root.y << 10 | root.z << 20,
    byte(length(fall) / 2.55, 0) | byte(sunny / max(.1, flyF.sunDir.y) / 4., 8) | byte(.72 * smoothstep(.25, .60, now.w), 16) | byte(wfSunlit(vec3(p.x, y + 10., p.y)), 24));
}`;

export class TreeTable {
  /** lines: rows of the forest's texture. */
  constructor(uniforms, lines) {
    this.target = new WebGLRenderTarget(2048, lines, { format: RGBAIntegerFormat, type: UnsignedIntType, internalFormat: 'RGBA32UI', minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false, generateMipmaps: false });
    this.target.texture.name = 'nature-tree-table'; uniforms.uWfTable.value = this.target.texture;
    const mode = terrainShadowMode(), own = { ...uniforms }; delete own.uWfTable; // it cannot read itself
    if (mode) { Object.assign(own, TERRAIN_SHADOW_UNIFORMS); if (mode !== 'horizon' && lookShadowTerrainSoft()) own.uTsSoft = lookShadowTerrainSoftUniform; }
    this.at = 0;
    const sun = mode ? `${terrainShadowGLSL(mode)}\nfloat wfSunlit(vec3 p){ return terrainShadowLit(p,vec3(0.,1.,0.)); }` : 'float wfSunlit(vec3 p){ return 1.; }';
    this.quad = new Quad('nature-tree-table', '', own, { fragmentShader: fragment(sun) }); this.ready = false;
  }
  /**
   * After the forest's uniforms are set for this picture, before anything is drawn. True once there is a table.
   * used: lines of the forest's texture that hold trees; settled: the drawn ground stands still.
   */
  render(renderer, used, settled = true) {
    if (!this.ready && linked(renderer, this.quad.scene, this.quad.camera, this.target) === false) return false;
    this.ready = true; if (this.at >= used) this.at = 0;
    const T = this.target, n = Math.min(Math.ceil(used / (settled ? 6 : 2)), used - this.at); if (n <= 0) return true;
    T.viewport.set(0, this.at, T.width, n); T.scissor.set(0, this.at, T.width, n); T.scissorTest = true; this.at += n;
    const target = renderer.getRenderTarget(), auto = renderer.autoClear;
    renderer.autoClear = false; this.quad.render(renderer, T); renderer.setRenderTarget(target); renderer.autoClear = auto;
    return true;
  }
  dispose() { this.target.dispose(); this.quad.dispose(); }
}
