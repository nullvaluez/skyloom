import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshStandardMaterial, ShaderChunk, Sphere, Vector3 } from 'three';
import { CINEMA_GLSL, CINEMA_UNIFORMS } from '../../cinema-frame.js';
import '../image/api.js';
import { SKY_RADIANCE_GLSL, SKY_UNIFORMS } from '../sky/uniforms.js';
import { applyBend } from '../../toy-world/world-bend.js';
import { MAST_GLSL } from './mast-light.js';
import { BUILT, ROOF } from './solid.js';

/**
 * Paints the airport's buildings by kind, from metres along and up the wall (solid.js). At night the masts light the
 * walls as they light the apron before them (the lamp channel of the tone picture), and the halls show what is behind
 * their glass: a floor of gates, shops and shut rooms, worked out along the look, a tenth as bright as the apron.
 */
const PAINT = /* glsl */ `
#include <fly_image>
${CINEMA_GLSL}
${SKY_RADIANCE_GLSL}
uniform vec4 uWeather, uBox, uBox2; uniform sampler2D uTone; uniform vec3 uEye, uFlood;
${MAST_GLSL}
varying vec4 vWall; varying float vTop; varying vec3 vAt, vOut;
float bRough = .8, bMetal = 0., bGlass = 0.; vec3 bGlow = vec3(0.);
float hash1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float box1(float v, float half_, float w) { return clamp((clamp(v + half_, -w * .5, w * .5) - clamp(v - half_, -w * .5, w * .5)) / w, 0., 1.); }
float bars(float v, float pitch, float half_, float w) { return w > pitch * .8 ? 2. * half_ / pitch : box1(abs(fract(v / pitch) - .5) * pitch - pitch * .5, half_, w); } // a line every pitch
float above(float v, float w) { return clamp(v / w + .5, 0., 1.); }

// Light from a storey of a hall: p metres along and up in it (F high), d the look along, up and inward, far: metres a pixel covers.
vec3 storey(vec2 p, vec3 d, float F, float seed, float far) {
  vec3 warm = vec3(1., .74, .43);
  float inward = max(d.z, .06), t = 16. / inward, side = d.y > 0. ? (F - p.y) / max(d.y, 1e-3) : p.y / max(-d.y, 1e-3); bool back = t < side; t = min(t, side);
  vec3 q = vec3(p, 0.) + d * t; float bay = floor(q.x / 27.), what = hash1(vec2(bay, seed * 57.)), open = what < .20 ? .10 : what < .62 ? 1. : .72, blur = smoothstep(.22, .9, far);
  vec3 c;
  if (back) { // shops and gate desks at the far wall, their signs over them
    float shop = floor(q.x / 9.), h = hash1(vec2(shop, seed * 31.)); vec3 hue = h < .3 ? vec3(1., .50, .22) : h < .5 ? vec3(.42, .66, 1.) : h < .62 ? vec3(1., .22, .16) : warm;
    float at = abs(fract(q.x / 9.) - .5) * 9.; c = warm * (.055 + .12 * step(at, 3.7) * step(q.y, 2.5) * step(.35, h)) + hue * .40 * step(.45, h) * step(at, 2.4) * box1(q.y - 2.9, .24, max(far, .02));
  } else if (d.y > 0.) { vec2 g = abs(fract(vec2(q.x / 3.4, q.z / 2.6)) - .5) * vec2(3.4, 2.6); c = warm * .085 + vec3(1., .88, .70) * step(g.x, .62) * step(g.y, .13); }
  else { vec2 g = abs(fract(vec2(q.x / 3.4, (32. - q.z) / 2.6)) - .5) * vec2(3.4, 2.6); c = warm * (.062 + .07 * smoothstep(1.2, .2, g.x) * smoothstep(.9, .1, g.y)); }
  for (int i = 0; i < 2; i++) { // rows of seats and whoever waits before them
    float z = i == 0 ? 3.2 : 7.4, k = z / inward; if (k > t) break;
    vec2 at = p + d.xy * k; float seat = step(hash1(vec2(floor(at.x / 27.) + float(i) * 9., seed * 13.)), .6) * step(at.y, .42 + .46 * step(.22, fract(at.x / .64)));
    float who = floor(at.x / 1.7), man = hash1(vec2(who, seed + z)), tall = 1.45 + .4 * fract(man * 7.), px = abs(at.x - (who + .3 + .4 * fract(man * 13.)) * 1.7);
    float body = step(man, .22) * step(at.y, tall) * step(px, at.y > tall - .28 ? .11 : .23);
    c = mix(c, vec3(.010), max(seat, body) * (1. - blur));
  }
  return mix(c, warm * .125, blur) * open;
}

vec3 building() {
  vec3 none = vec3(.4); float u = vWall.x, h = vWall.y, H = vTop, seed = floor(fract(vWall.w) * 251. + .5) / 251., doors = step(1., vWall.w); int kind = int(vWall.z + .5);
  float f = 0., wu = max(fwidth(u), .003), wh = max(fwidth(h), .003), night = uWeather.z / .8;
  vec3 n = normalize(vOut), mShine, lit = mastLight(vAt + vec3(n.x, 0., n.z) * 4., n, uEye, .4, mShine);
  if (kind >= ${ROOF}) {
    kind -= ${ROOF}; vec2 p = vWall.xy; bRough = .86; bGlow = lit * .10;
    if (kind == ${BUILT.deck}) { // cars in their rows on the top deck
      float lane = mod(p.y, 17.), row = lane < 5.4 ? 0. : lane > 11.6 ? 1. : 2., w = max(wu, wh); vec2 cell = vec2(floor(p.x / 2.55), floor(p.y / 17.) * 2. + row), at = vec2((fract(p.x / 2.55) - .5) * 2.55, row < .5 ? lane - 2.7 : lane - 14.3);
      float here = row < 1.5 ? step(hash1(cell + seed), .66) : 0., car = here * box1(at.x, .92, w) * box1(at.y, 2.25, w), glass = car * (box1(at.y - .95, .42, w) + box1(at.y + 1.25, .38, w)) * box1(at.x, .74, w), hue = hash1(cell.yx + 3.7);
      vec3 paint = hue < .30 ? vec3(.62) : hue < .52 ? vec3(.04) : hue < .72 ? vec3(.24, .25, .27) : hue < .82 ? vec3(.36, .03, .03) : hue < .92 ? vec3(.04, .09, .24) : vec3(.30, .27, .21);
      vec3 c = vec3(.27, .265, .25) * (1. - .2 * hash1(floor(p / 21.))); c = mix(c, vec3(.58), row < 1.5 ? box1(abs(at.x) - 1.27, .06, wu) : 0.); c = mix(c, paint, car); c = mix(c, vec3(.02), glass); bRough = mix(.88, .3, car); return c;
    }
    float slope = 1. - n.y, seams = slope > .004 ? bars(p.x, .6, .035, wu) : max(bars(p.x, 3.05, .02, wu), bars(p.y, 24., .03, wh)), blot = hash1(floor(p / 21.) + seed);
    vec3 c = kind == ${BUILT.tank} ? vec3(.62) : kind == ${BUILT.hangar} || kind == ${BUILT.rows} ? mix(vec3(.50, .51, .52), vec3(.36, .40, .43), step(.62, seed)) : kind == ${BUILT.tower} ? vec3(.52) : kind >= ${BUILT.bridge} ? vec3(.40, .41, .42) : mix(vec3(.60, .60, .58), vec3(.34, .335, .32), step(.66, fract(seed * 7.3)));
    if (kind == ${BUILT.hangar} || kind == ${BUILT.rows}) { bRough = .5; float sky = bars(p.x + 3., 12.2, .45, wu) * box1(abs(p.y) - 6., 2.2, wh); c = mix(c, vec3(.72, .74, .72), sky * .7); }
    return c * (.90 + .16 * blot) * (1. - .22 * seams);
  }
  if (kind == ${BUILT.hall}) {
    h -= 1.; H -= 1.;
    float bay = 9., cell = floor(u / bay), at = fract(u / bay) * bay, floors = max(1., floor((H - 5.6) / 5. + .5)), F = (H - 5.8) / floors; f = hash1(vec2(cell, seed * 91.));
    float up = h - 4.6, glass = above(up, wh) * above(H - 1.2 - h, wh), level = clamp(floor(up / F), 0., floors - 1.), y = up - level * F;
    glass *= 1. - box1(y - F + .32, .42, wh); // the edge of each floor
    float mull = max(bars(u, 1.5, .035, wu), max(bars(u, 4.5, .07, wu), box1(y - 2.5, .035, wh)));
    vec3 metal = mix(vec3(.60, .61, .61), vec3(.36, .37, .39), step(.6, fract(seed * 3.7))); if (fract(seed * 11.3) < .3) metal = vec3(.50, .44, .36);
    float gate = step(.35, f) * box1(at - bay * .5, 2.9, wu) * above(3.6 - h, wh); // openings for the vehicles
    vec3 low = mix(metal * vec3(.62, .60, .56) * (1. - .2 * bars(u, 3., .03, wu)), vec3(.03), gate);
    vec3 c = mix(mix(low, metal, above(up, wh)), vec3(.018, .024, .028), glass); c = mix(c, metal * .8, glass * mull);
    c = mix(c, vec3(.62), box1(h - 4.3, .22, wh)); f = glass * (1. - mull); bGlass = f; bRough = mix(.7, .08, f);
    vec3 look = vAt - uEye, along = normalize(vec3(-n.z, 0., n.x) + 1e-5); along *= sign(dot(dFdx(vAt), along) * dFdx(u) + dot(dFdy(vAt), along) * dFdy(u) + 1e-9); look = normalize(look);
    vec3 d = vec3(dot(look, along), look.y, max(-dot(look, n), .02));
    gate *= 1. - f; if (f + gate > 0.) bGlow = storey(vec2(u, gate > .5 ? h : y), d, gate > .5 ? 4.1 : F - .5, gate > .5 ? seed + .19 : seed + level * .37, max(wu, wh)) * mix(.42, 1., night) * (f + gate * .8);
    bGlow += c * (1. - f) * (1. - gate) * lit;
    return c;
  }
  if (kind == ${BUILT.hangar} || kind == ${BUILT.rows}) {
    h -= 1.; H -= 1.; bool small = kind == ${BUILT.rows};
    vec3 shell = seed < .34 ? vec3(.58, .585, .58) : seed < .62 ? vec3(.40, .45, .50) : seed < .82 ? vec3(.55, .50, .42) : vec3(.42, .46, .40), trim = fract(seed * 5.1) < .5 ? vec3(.05, .11, .28) : fract(seed * 5.1) < .8 ? vec3(.40, .05, .04) : vec3(.07, .22, .13);
    float rib = bars(u, small ? .45 : .9, small ? .05 : .10, wu), pitch = small ? 12.4 : 11., top = small ? H * .86 : H * .78, inBay = abs(fract(u / pitch) - .5) * pitch, door = doors * above(top - h, wh) * (small ? box1(inBay, 5.7, wu) : 1.), leaf = max(bars(u, pitch, small ? .08 : .12, wu), small ? 0. : bars(u, pitch * .5, .05, wu));
    vec3 c = shell * (1. - .20 * rib); c = mix(c, shell * 1.16 * (1. - .07 * bars(h, small ? 1.9 : 2.4, .03, wh)), door); c = mix(c, vec3(.08), door * leaf * .8);
    c = mix(c, trim, small ? above(h - H + .25, wh) : box1(h - H * .86, H * .045, wh) * (.4 + .6 * doors));
    float light = small ? 0. : door * box1(h - min(5.2, top * .7), .7, wh) * (1. - bars(u, 2.2, .3, wu)), ajar = door * (1. - leaf) * step(hash1(vec2(floor(u / pitch), seed * 17.)), small ? .10 : .22);
    c = mix(c, vec3(.05, .07, .09), light); c = mix(c, vec3(.03), ajar);
    bRough = .55; bGlow = c * lit + night * (vec3(1., .84, .62) * light * .05 + vec3(1., .88, .70) * ajar * (.05 + .13 * smoothstep(0., top, h))); return c;
  }
  if (kind == ${BUILT.cargo}) {
    h -= 1.; float at = abs(fract(u / 5.2) - .5) * 5.2, dock = box1(at, 1.55, wu) * box1(h - 2.1, 1.7, wh); f = hash1(vec2(floor(u / 5.2), seed));
    vec3 c = mix(vec3(.52, .51, .48), vec3(.33, .37, .42), step(.5, seed)) * (1. - .16 * bars(h, 1.2, .05, wh)); c = mix(c, vec3(.62, .62, .60), dock); c = mix(c, vec3(.05), dock * step(.78, f));
    c = mix(c, seed < .3 ? vec3(.34, .05, .03) : vec3(.05, .10, .24), box1(h - vTop + 2.6, .45, wh));
    bGlow = c * lit + vec3(1., .80, .52) * night * dock * step(.78, f) * .14; bRough = .72; return c;
  }
  if (kind == ${BUILT.deck}) { // open car decks, their lamps and cars seen between the floors
    h -= 1.; float y = mod(h, 3.1), slot = box1(y - 2.1, .85, wh) * step(h, vTop - 2.2), column = bars(u, 8.4, .32, wu), car = box1(y - 1.3, .5, wh) * step(hash1(vec2(floor(u / 2.6), floor(h / 3.1) + seed)), .7) * box1((fract(u / 2.6) - .5) * 2.6, 1., wu);
    vec3 c = vec3(.40, .39, .37) * (1. - .12 * bars(u, 8.4, .03, wu)); f = slot * (1. - column); c = mix(c, vec3(.035), f);
    bGlow = c * lit + vec3(.94, .92, .82) * night * f * mix(.11 * (.5 + .5 * step(y, 2.8)), .02, car); bRough = .85; return c;
  }
  if (kind == ${BUILT.tank}) { bRough = .5; vec3 c = vec3(.66, .66, .63) * (1. - .10 * bars(h, 2.4, .02, wh) - .18 * smoothstep(1.6, .6, h)); bGlow = c * lit; return c; }
  if (kind == ${BUILT.tower}) {
    vec3 c = mix(vec3(.56, .55, .53), vec3(.62, .61, .59), step(.5, seed)) * (1. - .16 * max(bars(h, 3.6, .03, wh), bars(u, 4.1, .025, wu))); float slit = box1(fract(u / 16.4) * 16.4 - 6.1, .42, wu) * step(5., h) * box1(mod(h, 3.6) - 2., .8, wh);
    c = mix(c, vec3(.03, .04, .05), slit); bRough = .75; bGlow = c * lit * exp(-max(h - 18., 0.) * .06) + c * vec3(1., .82, .6) * night * .10 * exp(-h * .05) + vec3(1., .84, .6) * night * slit * .10 * step(.4, hash1(vec2(floor(h / 3.6), seed))); return c;
  }
  if (kind == ${BUILT.cab}) { float frame = bars(u, 1.9, .06, wu); bGlass = 1. - frame; bRough = mix(.5, .06, bGlass); bGlow = night * bGlass * (vec3(.10, .16, .17) * smoothstep(.55, .0, fract(h * .23)) + vec3(.020, .018, .014)); return mix(vec3(.02, .035, .038), vec3(.10), frame); }
  if (kind == ${BUILT.bridge}) { float glass = box1(h - 1.75, .42, wh) * (1. - bars(u, 1.8, .12, wu)); bRough = mix(.5, .08, glass); vec3 c = mix(mix(vec3(.60, .605, .60), vec3(.44, .47, .50), step(.7, seed)) * (1. - .14 * bars(u, .45, .06, wu)), vec3(.02, .03, .035), glass); bGlow = c * lit + vec3(1., .84, .60) * night * glass * .10; return c; }
  if (kind == ${BUILT.plant}) { bRough = .6; vec3 c = vec3(.46, .47, .47) * (1. - .40 * bars(h, .24, .05, wh)); bGlow = c * lit * .5; return c; }
  if (kind == ${BUILT.sock}) { bRough = .9; vec3 c = mod(floor(u * 5.), 2.) < .5 ? vec3(.80, .20, .02) : vec3(.72); bGlow = c * .10 * night; return c; }
  bRough = .5; bMetal = .4; none = vec3(.42, .43, .44); bGlow = none * lit * .6; return none;
}`;

export function buildingsMesh(b, uniforms) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(b.position, 3)); g.setAttribute('normal', new BufferAttribute(b.normal, 4, true));
  g.setAttribute('aWall', new BufferAttribute(b.wall, 4)); g.setAttribute('aTop', new BufferAttribute(b.top, 1)); g.setIndex(new BufferAttribute(b.index, 1)); g.setDrawRange(0, b.drawn);
  g.boundingSphere = new Sphere(new Vector3().fromArray(b.sphere), b.sphere[3]);
  const m = new MeshStandardMaterial({ side: DoubleSide });
  applyBend(m);
  const bend = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    bend(s, r);
    Object.assign(s.uniforms, uniforms, CINEMA_UNIFORMS, SKY_UNIFORMS);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aWall; attribute float aTop; varying vec4 vWall; varying float vTop; varying vec3 vAt, vOut; uniform vec4 uWind;')
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
vWall = aWall; vTop = aTop; vOut = normal;
if (aWall.z == ${BUILT.sock}.) { // hangs from its mast in still air, stands level from fifteen knots on
  float blow = clamp(length(uWind.xy) / 7.7, .04, 1.), a = aWall.y * 6.2831853, r = mix(.46, .26, aWall.x), wag = sin(uWind.z * 5.1 + aWall.x * 4.) * .10 * aWall.x;
  vec2 to = uWind.xy / max(length(uWind.xy), .01); to = normalize(to + vec2(-to.y, to.x) * wag); vec3 axis = normalize(vec3(to.x * blow, -(1.02 - blow) - .06, to.y * blow)), side = normalize(cross(axis, vec3(0., 1., .01))), over = cross(side, axis);
  vOut = side * cos(a) + over * sin(a); transformed += axis * aWall.x * aTop + vOut * r;
}
vAt = transformed;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PAINT}`)
      .replace('#include <map_fragment>', 'diffuseColor.rgb = building() * mix(1., .72, uWeather.x);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(bRough, min(bRough, .3), uWeather.x);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = bMetal;')
      .replace('#include <normal_fragment_begin>', ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')) // the outside is where the normal says
      .replace('#include <emissivemap_fragment>', /* glsl */ `
if (bGlass > .01) { vec3 look = normalize(vAt - uEye), nn = normalize(vOut), R = reflect(look, nn); float fres = .07 + .93 * pow(1. - clamp(-dot(look, nn), 0., 1.), 5.); bGlow = mix(bGlow, skyRadiance(vec3(R.x, abs(R.y) + .01, R.z), .05), fres * bGlass); roughnessFactor = mix(roughnessFactor, 1., bGlass); }
totalEmissiveRadiance += bGlow;`);
  };
  m.customProgramCacheKey = () => `finish-airport-buildings-2|${key}`;
  const mesh = new Mesh(g, m);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
