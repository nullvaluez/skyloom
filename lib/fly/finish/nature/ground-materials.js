/**
 * NATURE inside the terrain program: the ground's own relief (art/finish/nature/
 * ground.py). The photo says what a place looks like from far above; these
 * height fields say what it is made of. They hold slope, height and albedo
 * against their mean, so they add structure and never repaint a place.
 *
 * Text only: it takes the place of the rock, the litter and the close ground in
 * lib/fly/wild/terrain-surface.js, whose names (wt...) it reads.
 */
import { DataArrayTexture, RGBAFormat } from 'three';
import { CAST } from './forest-config.js';
import { GROUND_LAYERS } from './ground-layers.js';
import { PATCH_M, YEAR_AT } from './year.js';

const NAMES = Object.keys(GROUND_LAYERS), at = (name) => `${NAMES.indexOf(name)}.`;
const n = (v) => (Number.isInteger(v) ? `${v}.` : String(+v.toFixed(7)));
/** Repeats a metre along x and z: a whole number of tiles over the 4096 m the pattern's phase wraps at. */
const rep = (name, scale = 1) => n(Math.round(4096 / (GROUND_LAYERS[name][0] * scale)) / 4096);
/** The same for a plane that stands between two axes: the phase wraps at 4096 / sqrt 2 m there. */
const diag = (name, scale = 1) => { const w = 4096 / Math.SQRT2; return n(Math.round(w / (GROUND_LAYERS[name][0] * scale)) / w); };

// Until the pack is there every layer is flat and even.
const flat = new DataArrayTexture(Uint8Array.from({ length: NAMES.length * 4 }, (_, i) => [128, 128, 0, 128][i % 4]), 1, 1, NAMES.length);
flat.format = RGBAFormat; flat.needsUpdate = true;
export const GROUND_MATERIAL_UNIFORMS = { uNatMat: { value: flat }, uNatRock: { value: [0.33, 0.5, 0, 0, 1, 0, 0, 0.12, ...Array(12).fill(0)] } }; // beds, own colour, heading of rows, -, how pale the rock, the most rice in water in sight, -, how much of a glance soil has; from 8 on what the year has made of the land (year.js)

// Declared where the old scans were (natureScans).
const FIRST = /* glsl */ `uniform highp sampler2DArray uNatMat;
float natOld(float layer) { return layer < 1.5 ? ${at('gravel')} : layer < 4.5 ? ${at('meadow')} : layer < 5.5 ? ${at('crag')} : layer < 6.5 ? ${at('ripples')} : ${at('snow')}; }
vec4 natScan(vec3 p, vec2 dx, vec2 dy) { return vec4(vec3(textureGrad(uNatMat, vec3(p.xy, natOld(p.z)), dx, dy).a * .42), .92); }
vec4 natScanShape(vec3 p, vec2 dx, vec2 dy) { return vec4(textureGrad(uNatMat, vec3(p.xy, natOld(p.z)), dx, dy).xyz, 1.); }
`;

export const GROUND_MATERIAL_DECL = /* glsl */ `
uniform float uNatRock[${YEAR_AT + 12}];
// What the year has made of open land at this very point (year.js): x new green after the rains, y dry straw, z share of the fields under water. off: metres east and south of the eye.
vec3 natYear = vec3(0.);
vec3 natYearAt(vec2 off) {
  vec2 f = clamp(off / ${PATCH_M.toFixed(1)} + .5, 0., 1.), e = 1. - f; vec4 w = vec4(e.x * e.y, f.x * e.y, e.x * f.y, f.x * f.y);
  return vec3(${[0, 4, 8].map((n) => `dot(w, vec4(${[0, 1, 2, 3].map((c) => `uNatRock[${YEAR_AT + n + c}]`).join(', ')}))`).join(', ')});
}
const vec3 NAT_MAT[${NAMES.length}] = vec3[${NAMES.length}](${NAMES.map((k) => `vec3(${GROUND_LAYERS[k].map(n).join(',')})`).join(',')});
float natLit = 1., natCrop = 0.; // share of the sun a hollow gets; farmland
IncidentLight natDim(IncidentLight l) { l.color *= natLit; return l; }
// xy the slope (right, up the picture), z the height in metres, w albedo against the mean.
vec4 natMat(float layer, vec2 uv, vec2 dx, vec2 dy) {
  vec3 f = NAT_MAT[int(layer)]; vec4 t = textureGrad(uNatMat, vec3(uv, layer), dx, dy);
  return vec4((t.xy * 255. - 128.) / 127. * f.z, t.z * f.y, t.w * 2.);
}
// On the flat: at its own size, and 6.4 times larger, turned by a 3-4-5 triangle so that both still close over the phase.
vec4 natFlat(float layer, float r, vec2 p, vec2 dx, vec2 dy, float wide) {
  const mat2 turn = mat2(3., 4., -4., 3.) / 32.;
  vec4 a = natMat(layer, p * r, dx * r, dy * r), b = natMat(layer, turn * p * r + .37, turn * dx * r, turn * dy * r);
  vec2 s = (b.xy * vec2(1., -1.)) * turn * 6.4; // back into east and south
  return vec4(vec2(a.x, -a.y) + s * wide, a.z + b.z * wide, a.w * mix(1., b.w, wide));
}
`;

/** Joints, sheets, beds, blocks: height fields on the two upright planes nearest to the way a face looks, and from above where it lies flatter. */
const ROCK = /* glsl */ `
    vec3 G = vec3(0.); float cavity = 1., tone = 0., ratio = 1.;
    float red = smoothstep(.30, .75, (wtSoft.r - wtSoft.g) / max(.012, wtY)) * (1. - wtGreen);
    float beds = step(.5, max(uNatRock[0], red) + wt256.x * .35 + wt64.x * .15), own = max(uNatRock[1], red);
    {
      vec2 look = normalize(wtN.xz + vec2(1e-4, 0.)); vec3 L = uEarthSun;
      float turn = atan(look.y, look.x) * 1.27323954, i0 = floor(turn), q = smoothstep(.36, .64, turn - i0), steep = smoothstep(.93, .78, wtN.y), mean = 0.;
      // Where a face looks between two planes each pixel takes one of them by chance, another one each picture, and the rebuild lays them over each other: half the looks, and three seconds less for the compiler.
      for (int once = 0; once < 1; once++) {
        float s = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) < q ? 1. : 0., w = steep, a = (i0 + s) * .785398163, odd = mod(i0 + s + 16., 2.);
        if (w < .01) continue;
        vec2 t = vec2(-sin(a), cos(a)); // along the wall
        vec2 p = vec2(dot(wtP.xz, t), -wtP.y), px = vec2(dot(wtDx.xz, t), -wtDx.y), py = vec2(dot(wtDy.xz, t), -wtDy.y);
        // The wall itself, the wall again at a third, blocks, grain.
        vec4 r = beds > .5 ? mix(vec4(${rep('beds')}, ${rep('beds', 0.25)}, ${rep('crag')}, ${rep('crag', 0.2)}), vec4(${diag('beds')}, ${diag('beds', 0.25)}, ${diag('crag')}, ${diag('crag', 0.2)}), odd)
          : mix(vec4(${rep('wall')}, ${rep('wall', 0.35)}, ${rep('crag')}, ${rep('crag', 0.2)}), vec4(${diag('wall')}, ${diag('wall', 0.35)}, ${diag('crag')}, ${diag('crag', 0.2)}), odd);
        float big = beds > .5 ? ${at('beds')} : ${at('wall')};
        p += wt64.x * vec2(5., 2.);
        vec2 slope = vec2(0.); float got = 1.;
        // Flutes: water and avalanches cut a wall down its fall line, a rib every fifty metres and smaller ones between. They hold the snow the ribs lose.
        for (int o = 0; o < 2 + int(uEarthOn) - 1; o++) { float L = o == 0 ? 56. : 19., s = wtSeen(wtFp, L) * smoothstep(.95, .70, wtN.y); if (s <= .01) continue; s *= clamp(.55 + .9 * wt256.x + .5 * wt64.x, .12, 1.); float bend = wtNoise2(vec2(p.x * .4, p.y) / (L * 2.6), 4096., 71 + o).x; vec3 cut = wtNoise2(vec2(p.x + bend * L * .75, p.y * .30) / L, 4096., 61 + o); slope += s * vec2(cut.y, cut.z * .30) * (o == 0 ? .30 : .30); natHold -= w * s * cut.x * (o == 0 ? .26 : .16); }
        float
 thin = beds > .5 ? smoothstep(.25, .65, wtBeds(wtP.y + 9. * wt256.x, 58., 3).z) : 1.; // thin beds and massive ones take turns up the wall
        // A ledge, a corner or a roof throws its shadow down the wall: after the four reliefs five looks toward the sun, over the one of them that is drawn largest.
        float out1 = dot(L.xz, vec2(cos(a), sin(a))), h0 = 0., hid = 0.; bool looks = out1 > .02 && wtFp < 6.; vec2 way = vec2(dot(L.xz, t), -L.y) / max(out1, .02);
        int far = wtFp > .8 ? 0 : 2; float much = far == 0 ? 1. : .40 * mix(.45, 1., beds), R = NAT_MAT[int(far == 0 ? big : ${at('crag')})].y * much; // blocks stand out as far as they are drawn
        // Both ask the pictures in one place. Asked in three, inside two loops, this part alone took the compiler eight of the ground's fifteen seconds.
        for (int o = 0; o < int(uEarthOn) * 10; o++) {
          if (o == 2 && wtMinor > 5. || o == 3 && wtMinor > .5) o = 4;
          if (o > 3 && !looks) break;
          bool relief = o < 4; int at_ = relief ? o : far; float layer = at_ < 2 ? big : ${at('crag')}, up = o < 5 ? 0. : R * .55 * float((o - 4) * (o - 4)) / 25.;
          vec4 m = natMat(layer, p * r[at_] + float(at_) * .37 + (relief ? vec2(0.) : way * up * r[at_]), px * r[at_], py * r[at_]);
          if (relief) {
            float amp = o == 0 ? 1. : o == 1 ? (beds > .5 ? .50 * mix(.2, 1., thin) : .34) : (o == 2 ? .40 : .30) * mix(.45, 1., beds);
            slope += m.xy * amp; got *= mix(1., m.w, o == 0 ? 1. : o == 1 ? (beds > .5 ? mix(.2, .7, thin) : .35) : mix(.18, .42, beds));
          } else if (o == 4) h0 = m.z * much; else hid = max(hid, (m.z * much - h0 - up) / (R * .05 + wtFp * .3));
        }
        G += w * (slope.x * vec3(t.x, 0., t.y) + slope.y * vec3(0., 1., 0.));
        ratio += w * (got - 1.);
        natLit = mix(natLit, natLit * (1. - .85 * clamp(hid, 0., 1.)), w * wtRock * (1. - smoothstep(3., 6., wtFp)));
      }
      if (steep < .99) {
        vec4 m = natFlat(${at('crag')}, ${rep('crag')}, wtP.xz, wtDx.xz, wtDy.xz, .8);
        G += (1. - steep) * vec3(m.x, 0., m.y) * .6; ratio += (1. - steep) * (m.w - 1.);
      }
    }
    // Stone keeps the photo's value, evened out (on a wall that is mostly the shadow of another day), and as much of its colour as is
    // its own: the yellow of pale granite is haze and evening.
    float sheer = smoothstep(.50, .22, wtN.y), value = clamp(.215 * pow(max(.03, wtY) / .23, mix(mix(.55, .26, smoothstep(.75, .45, wtN.y)), .07, sheer)) * uNatRock[4], .055, .46); // on a sheer wall a texel of the photo is a streak fifty metres long
    // Beds of their own tone, hard and pale or dark and crumbling, and on the ledge each leaves lies snow.
    float band = wtBeds(wtP.y + 7. * wt256.x + 2.5 * wt64.x, 23., 17).z - .5, thin = wtBeds(wtP.y + 7. * wt256.x + 1.2 * wt32.x, 6.5, 23).z - .5; value *= 1. + smoothstep(.93, .60, wtN.y) * mix(.45, 1., beds) * (.52 * band * wtSeen(wtFp, 40.) + .34 * thin * wtSeen(wtFp, 11.));
    natHold += natSteep * mix(.6, 1., beds) * .44 * smoothstep(.12, .80, -G.y) * smoothstep(.12, .35, wtN.y);
    vec3 stone = mix(vec3(1.02, 1., .965), wtHue, .15 + .95 * own) * value * clamp(ratio, .28, 1.7);
    stone *= mix(vec3(1.), vec3(1.17, .97, .78), .55 * smoothstep(.15, .7, wt32.x + wt16.x * .6) * smoothstep(1.05, .65, ratio)); // rust below the cracks
    stone *= mix(vec3(1.), vec3(.84, .87, .78), .4 * smoothstep(.1, .6, wt64.x - wt16.x * .5) * smoothstep(.2, .7, -wtN.z)); // lichen where it faces north
`;

/** The floor of a wood: leaves in winter, a green twilight in summer, moss in patches. */
const FLOOR = /* glsl */ `
    vec4 floor1 = wtMinor < 6. ? natFlat(${at('litter')}, ${rep('litter')}, wtP.xz, wtDx.xz, wtDy.xz, .25) : vec4(0., 0., 0., 1.);
    float bare = natNow.y, moss = smoothstep(.05, .45, wt16.x + wt2.x * .4);
    vec3 litter = mix(mix(leaf * .62, vec3(.050, .040, .026), .45), mix(vec3(.128, .097, .064), vec3(.074, .058, .036), natUnder.y), bare) * mix(1., .80, wt32.x + .5) * floor1.w;
    litter = mix(litter, vec3(.040, .058, .022) * floor1.w, moss * mix(.55, .30, bare));
    // From far off nobody sees the floor of a green wood between its crowns: what shows there is the next crown down, in shade.
    float green1 = 1. - bare * (1. - natUnder.y), under = smoothstep(500., 1500., cameraM) * green1; litter = mix(litter, mix(leaf, vec3(.047, .072, .043), .6 * natUnder.y) * .62, .85 * under);
    { // Past the last tree that throws a shadow the floor still lies under all of them: less sun the lower it stands over the slope, and less sky.
      float past = smoothstep(${CAST.map(n).join(', ')}, cameraM) * wtWood * (1. - wtRise);
      natLit *= mix(1., mix(exp(-mix(2.2, .30, bare * (1. - natUnder.y)) / max(.12, dot(wtN, uEarthSun))), .42, under), past); flySkyShare *= mix(1., mix(.45, .85, bare * (1. - natUnder.y)), past);
    }
    g = mix(g, g * .3 + floor1.xy * .5 * (1. - smoothstep(2., 6., wtMinor)), 1. - wtRise);
`;

/** Open ground near by. The photo says how green and how light it is, the slope whether it can hold soil. */
const CLOSE = /* glsl */ `
    if (wtMinor < 6.) {
      float edge = wt16.x * .30 + wt2.x * .22, dry = (1. - max(wtVeg, .5 * (1. - natNow.z))) * (1. - smoothstep(.15, .5, natYear.y)), farm = natCrop * smoothstep(.985, .995, wtN.y);
      float rubble = smoothstep(.90, .82, wtN.y) * dry, layer, r, wide = .7, firm = .55; mat2 rows = mat2(1.); // wide: how much of it is seen again, six times larger; firm: how much of its slope takes light. Blades are soft, and six times larger they are worms.
      if (sand + edge * .5 > .5) { layer = ${at('ripples')}; r = ${rep('ripples')}; wide = .5; firm = .8; }
      else if (rubble + edge > .45) { layer = ${at('scree')}; r = ${rep('scree')}; }
      else if (farm > .5) {
        float c = cos(uNatRock[2]), s = sin(uNatRock[2]); rows = mat2(c, s, -s, c); wide = 0.; firm = .22;
        layer = wtVeg * (.1 + .9 * natNow.z) > .55 ? ${at('crop')} : wtY < .075 ? ${at('plough')} : ${at('stubble')}; r = ${rep('stubble')}; if (layer == ${at('plough')}) { r = ${rep('plough')}; firm = .65; }
      }
      else if (wtKind.y * .8 + edge > .55 && uNatSeason[1] - .006 * vEarthHeight < 14.) { layer = ${at('moss')}; r = ${rep('moss')}; wide = .4; firm = .35; }
      else if (dry + edge > .62) { layer = ${at('gravel')}; r = ${rep('gravel')}; wide = .06; firm = .40; } // six times larger its pebbles were smooth stones as big as a cow, hundreds of them on every plain
      else { layer = ${at('meadow')}; r = ${rep('meadow')}; wide = .10; firm = .14; }
      float calm = farm > .5 ? 1.7 : 1.; // rows must blur before they shimmer
      vec4 m = natFlat(layer, r, rows * wtP.xz, rows * wtDx.xz * calm, rows * wtDy.xz * calm, wide);
      float near = 1. - smoothstep(2.5, 6., wtMinor);
      fine = mix(fine, fine * .45 + clamp(m.w - 1., -.7, 1.), near);
      g = mix(g, g * .45 + (m.xy * rows) * firm, near);
    }
`;

const cut = (text, from, to, put) => {
  const a = text.indexOf(from), b = text.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error(`nature ground: "${from.trim().slice(0, 40)}" has moved`);
  return text.slice(0, a) + put + text.slice(b);
};

/** The ground response of lib/fly/wild/terrain-surface.js with the relief of the ground in it. */
export function natureRelief(text) {
  const seen = '  float wtGreen = smoothstep(.02, .30,'; if (!text.includes(seen)) throw new Error('nature ground: the broad colour of the photo has moved');
  const wave = '    if (o == 4) wt16 = n;\n'; if (!text.includes(wave)) throw new Error('nature ground: the octaves have moved');
  let t = cut(text.replace(seen, `  natBroad = vec4(wtHue, wtY);\n${seen}`).replace(wave, `    if (o == 4) { wt16 = n; natMid = n * vec3(1., 16., 16.); } else if (o == 6) natFine = n * vec3(1., 4., 4.); else if (o == 2) natWide = n * vec3(1., 64., 64.);\n`), '    vec3 G = vec3(0.), bend = vec3(0.);', '    // Growth holds on wherever the face eases off', ROCK);
  // Where trees are drawn their litter runs out over the grass in ten metres, not along a line.
  const wood = '  float wtWood = wtForest * wtOpen'; if (!t.includes(wood)) throw new Error('nature ground: the wood has moved');
  t = t.replace(wood, `  wtForest = mix(wtForest, smoothstep(.08, .92, natUnder.x * (1. + .55 * wt16.x + .30 * wt2.x)), natUnder.z);\n${wood}`);
  // Scattered brush was a dome in the ground's own colour, dark on one side: stones as big as a cow, on every plain and moor. It is a soft olive tuft, and where the grass stands high there is none.
  const brush = '    float on = wtTrees ? 0. : smoothstep(0., .35, wtCrown.x) * wtSpan * wtBrush;\n    g = mix(g, wtCrown.yz * .7, on);\n    authored *= mix(1., .45 + .25 * wtCrown.w, on);\n'; if (!t.includes(brush)) throw new Error('nature ground: the brush has moved');
  t = t.replace(brush, '    float on = wtTrees ? 0. : smoothstep(.05, .75, wtCrown.x + .35 * wt2.x) * wtSpan * wtBrush * (1. - smoothstep(.15, .45, natYear.y));\n    g = mix(g, wtCrown.yz * .16 + wtFine.yz * 1.5, on);\n    authored *= mix(vec3(1.), (.52 + .22 * wtCrown.w) * vec3(.90, 1.06, .76), on);\n');
  // Light goes through bare crowns: far off a wood has no billows of a hundred metres with a black side.
  const billow = '    vec2 g = wt64.yz * 13. + wt32.yz * 6.5'; if (!t.includes(billow)) throw new Error('nature ground: the billows of the wood have moved');
  t = t.replace(/^( {4}vec2 g = wt64\.yz \* 13\. [^\n]*;)/m, '$1 g *= 1. - .78 * natNow.y * uNatLeafy;');
  t = cut(t, '    vec3 litter = mix(leaf, vec3(1.18, .96, .62)', '    leaf = mix(leaf, authored, .22)', FLOOR);
  return cut(t, '    if (wtMinor < 3.) {\n      // Scanned ground', '    float on = wtTrees ? 0.', CLOSE);
}

/**
 * Hollows and the undersides of ledges lie out of the sun: every light on its way to the ground passes natDim. The include itself stays,
 * because the sun's cascades (cinema-shadows.js) put their own text in its place later.
 */
export function natureLight(text) {
  const here = '#include <lights_fragment_begin>';
  if (!text.includes(here)) throw new Error('nature ground: the lights chunk has been taken already');
  // Soil and grass are no mirror, however flat one looks along them: with the standard's full glance a low sun laid one cream over all land before it. What is smooth (water, wet streets, ice) keeps its glance.
  return text.replace(here, `material.specularF90 = mix(material.specularF90, uNatRock[7], smoothstep(.55, .85, material.roughness));\n#undef RE_Direct\n#define RE_Direct(l,p,n,v,c,m,r) RE_Direct_Physical(natDim(l),p,n,v,c,m,r)\n${here}`);
}

/** The old material scans leave the program: what still asks for them reads the same ground here. Two of its sixteen textures less. */
export function natureScans(text) {
  const t = text.replace('uniform highp sampler2DArray uCinematicColor;\nuniform highp sampler2DArray uCinematicDetail;\n', FIRST)
    .replaceAll('textureGrad(uCinematicColor,', 'natScan(').replaceAll('textureGrad(uCinematicDetail,', 'natScanShape(')
    .replace('{return texture(uCinematicColor,vec3(uv*cmUVScale(layer),layer));}', '{vec2 p=uv*cmUVScale(layer);return natScan(vec3(p,layer),dFdx(p),dFdy(p));}')
    .replace('{return texture(uCinematicDetail,vec3(uv*cmUVScale(layer),layer));}', '{vec2 p=uv*cmUVScale(layer);return natScanShape(vec3(p,layer),dFdx(p),dFdy(p));}');
  if (/uCinematic(Color|Detail)\b/.test(t)) throw new Error('nature ground: the old scans are still read');
  return t;
}
