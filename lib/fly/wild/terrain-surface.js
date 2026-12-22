// WILD EARTH A (TERRAIN): the ground's own surface, on top of the satellite
// photo. Four responses, chosen from evidence the tile already has (the DEM
// normal, height, land class, the photo's hue and value):
//   rock    steep faces: 3D joints and beds, tinted by the photo's low mip
//   crowns  mapped forest: lit domes with shade between them, then clumps
//   ground  gentle land: the detail the photo has no pixels for
//   dunes   mapped or evident sand: transverse dunes and ripples
// Patterns live in true metres with a 4096 m horizontal period (the phase the
// floating origin carries), so every horizontal cell size divides 4096. Each
// octave retires by its projected footprint, and slopes are analytic: nothing
// here samples a new texture or differentiates a mask.
//
// Pure strings: the live review harness re-imports this file. The marker
// comments are what it replaces.

const DECL = /* glsl */ `
uniform vec4 uWildCanopy;
uniform float uWildTerrain;
vec3 wtG = vec3(0.);
uint wtHash(ivec3 c) {
  uvec3 u = uvec3(c) * uvec3(0x9E3779B1u, 0x85EBCA77u, 0xC2B2AE3Du);
  uint h = u.x ^ u.y ^ u.z;
  h ^= h >> 15; h *= 0x2C1B3C6Du; h ^= h >> 12; h *= 0x297A2D39u;
  return h ^ (h >> 15);
}
vec4 wtRand(uint h) { return vec4(h & 255u, (h >> 8) & 255u, (h >> 16) & 255u, h >> 24) / 255.; }
vec3 wtDir(uint h) { return vec3(h & 1023u, (h >> 10) & 1023u, (h >> 20) & 1023u) * (2. / 1023.) - 1.; }
float wtChroma(vec3 c) { float top = max(max(c.r, c.g), c.b); return (top - min(min(c.r, c.g), c.b)) / max(.001, top); }
vec2 wtDir2(uint h) { return vec2(h & 65535u, h >> 16) * (2. / 65535.) - 1.; }
// Gradient noise, about -1 to 1, with its gradient. x and z wrap at per.
vec4 wtNoise(vec3 p, float per) {
  vec3 i = floor(p), f = p - i;
  vec3 u = f * f * f * (f * (f * 6. - 15.) + 10.), du = 30. * f * f * (f * (f - 2.) + 1.);
  vec3 wrap = vec3(per, 65536., per);
  ivec3 a = ivec3(mod(i, wrap)), b = ivec3(mod(i + 1., wrap));
  vec3 g0 = wtDir(wtHash(a)), g1 = wtDir(wtHash(ivec3(b.x, a.y, a.z)));
  vec3 g2 = wtDir(wtHash(ivec3(a.x, b.y, a.z))), g3 = wtDir(wtHash(ivec3(b.x, b.y, a.z)));
  vec3 g4 = wtDir(wtHash(ivec3(a.x, a.y, b.z))), g5 = wtDir(wtHash(ivec3(b.x, a.y, b.z)));
  vec3 g6 = wtDir(wtHash(ivec3(a.x, b.y, b.z))), g7 = wtDir(wtHash(b));
  float v0 = dot(g0, f), v1 = dot(g1, f - vec3(1., 0., 0.));
  float v2 = dot(g2, f - vec3(0., 1., 0.)), v3 = dot(g3, f - vec3(1., 1., 0.));
  float v4 = dot(g4, f - vec3(0., 0., 1.)), v5 = dot(g5, f - vec3(1., 0., 1.));
  float v6 = dot(g6, f - vec3(0., 1., 1.)), v7 = dot(g7, f - 1.);
  vec4 n0 = vec4(v0, g0), n1 = vec4(v1, g1), n2 = vec4(v2, g2), n3 = vec4(v3, g3);
  vec4 n4 = vec4(v4, g4), n5 = vec4(v5, g5), n6 = vec4(v6, g6), n7 = vec4(v7, g7);
  vec4 n = mix(mix(mix(n0, n1, u.x), mix(n2, n3, u.x), u.y), mix(mix(n4, n5, u.x), mix(n6, n7, u.x), u.y), u.z);
  n.y += du.x * mix(mix(v1 - v0, v3 - v2, u.y), mix(v5 - v4, v7 - v6, u.y), u.z);
  n.z += du.y * mix(mix(v2 - v0, v3 - v1, u.x), mix(v6 - v4, v7 - v5, u.x), u.z);
  n.w += du.z * mix(mix(v4 - v0, v5 - v1, u.x), mix(v6 - v2, v7 - v3, u.x), u.y);
  return n * 1.7;
}
vec3 wtNoise2(vec2 p, float per, int seed) {
  vec2 i = floor(p), f = p - i;
  vec2 u = f * f * f * (f * (f * 6. - 15.) + 10.), du = 30. * f * f * (f * (f - 2.) + 1.);
  ivec2 a = ivec2(mod(i, per)), b = ivec2(mod(i + 1., per));
  vec2 g0 = wtDir2(wtHash(ivec3(a, seed))), g1 = wtDir2(wtHash(ivec3(b.x, a.y, seed)));
  vec2 g2 = wtDir2(wtHash(ivec3(a.x, b.y, seed))), g3 = wtDir2(wtHash(ivec3(b, seed)));
  float v0 = dot(g0, f), v1 = dot(g1, f - vec2(1., 0.)), v2 = dot(g2, f - vec2(0., 1.)), v3 = dot(g3, f - 1.);
  vec3 n = mix(mix(vec3(v0, g0), vec3(v1, g1), u.x), mix(vec3(v2, g2), vec3(v3, g3), u.x), u.y);
  n.y += du.x * mix(v1 - v0, v3 - v2, u.y);
  n.z += du.y * mix(v2 - v0, v3 - v1, u.x);
  return n * 1.5;
}
// Share of a pattern of wavelength L that a pixel covering fp metres resolves.
float wtSeen(float fp, float L) { return 1. - smoothstep(.16, .46, fp / L); }
// Beds: a stack of layers of thickness T, each standing out by its own amount.
// x = relief 0..1, y = its slope per metre of height, z = the layer's tone.
vec3 wtBeds(float y, float T, int seed) {
  float t = y / T, i = floor(t), f = t - i;
  vec4 a = wtRand(wtHash(ivec3(int(i), seed, 77))), b = wtRand(wtHash(ivec3(int(i) + 1, seed, 77)));
  float w = .10 + .22 * a.w, e = clamp((f - 1. + w) / w, 0., 1.);
  float s = e * e * (3. - 2. * e);
  return vec3(mix(a.x, b.x, s), (b.x - a.x) * 6. * e * (1. - e) / (w * T), mix(a.y, b.y, s));
}
// Crowns on a jittered grid. x = 0 between trees to 1 at a crown's top,
// yz = slope of the dome in crown radii, w = the tree's own number.
vec4 wtCrowns(vec2 p, float per, float fill, vec2 size) {
  vec2 i = floor(p), f = p - i;
  vec4 best = vec4(0.);
  float top = 0.;
  for (int c = 0; c < int(uWildTerrain) * 9; c++) {
    vec2 o = vec2(float(c % 3 - 1), float(c / 3 - 1));
    vec4 r = wtRand(wtHash(ivec3(ivec2(mod(i + o, per)), 21)));
    vec2 d = f - o - .06 - .88 * r.xy;
    float radius = size.x + size.y * r.z;
    float q = 1. - dot(d, d) / (radius * radius);
    if (r.w > fill || q <= 0.) continue;
    // A rounded cone: steep enough at the rim to stand apart from its neighbours.
    float k = sqrt(q), h = mix(q, k, .45) * (.62 + .38 * r.z);
    if (h > top) { top = h; best = vec4(h, -d / radius * (1.1 + .45 / max(.35, k)), fract(r.w * 7.13 + r.x)); }
  }
  return best;
}
`;

// The z11 colour reference at this point, where its window holds data.
const REGION = /* glsl */ `{
    vec2 t = vec2(vR25Uv.x, 1. - vR25Uv.y) * uR25TileXf.x + uR25TileXf.yz, w = t - uR25RefWin.xy;
    if (uR25RefGain > 0. && min(w.x, w.y) > 0. && max(w.x, w.y) < uR25RefWin.z) {
      vec4 c = textureLod(uR25Ref, fract(t / uR25RefWin.z), 0.);
      if (c.a > .5) {
        wtFar = c.rgb / c.a;
        // In step with the balance itself: in from the window's edge, and in
        // over the same second after a slot lands.
        wtFarK = smoothstep(0., uR25RefWin.w, min(min(w.x, w.y), uR25RefWin.z - max(w.x, w.y)));
        #ifdef SCENERY_COLOR_REF
        ivec2 at = ivec2(mod(floor(t), uR25RefWin.z));
        wtFarK *= smoothstep(0., 1.2, uSceneryTime - uSceneryBorn[at.y * int(uR25RefWin.z) + at.x]);
        #endif
        // The tile balance keeps neutral pixels neutral (roofs, paint). A whole
        // tile that is grey where the region has colour was taken in another
        // season: lend it the region's hue, as far as that balance is on.
        vec3 lo = textureLod(map, vMapUv, uR25TileXf.w).rgb;
        float grey = 1. - smoothstep(.12, .34, wtChroma(lo)), wide = smoothstep(.16, .36, wtChroma(wtFar));
        float plain = 1. - smoothstep(.06, .36, wtChroma(source));
        vec3 hue = wtFar / max(.004, dot(wtFar, vec3(.2126, .7152, .0722)));
        wtSeason = mix(vec3(1.), hue, grey * wide * plain * wtFarK * uR25RefGain);
        authored *= wtSeason;
      }
    }
  }`;

const LAND = /* glsl */ `
if (uWildTerrain > .5) {
  float wtK = max(1., uEarthPattern.z);
  vec3 wtP = vec3(earthUV.x, 0., earthUV.y) * 4.;
  wtP.y = vEarthHeight;
  vec3 wtDx = dFdx(wtP), wtDy = dFdy(wtP);
  float wtMajor = max(length(wtDx), length(wtDy)), wtMinor = min(length(wtDx), length(wtDy));
  // Between the long and the short side of the pixel's footprint: the long one
  // alone blurs a hillside seen at a low angle into nothing.
  float wtFp = max(.02, mix(wtMinor, wtMajor, .62));
  vec3 wtN = WT_RELIEF;
  wtN = normalize(vec3(wtN.x * wtK, wtN.y, wtN.z * wtK));
  float wtLand = (1. - smoothstep(.02, .3, earthWater)) * (1. - smoothstep(.05, .5, earthBuilt))
    * (earthMaterial >= 0. && earthMaterial < 1.5 ? 1. - earthMaterialWeight : 1.);
  // The photo's texel on the ground, true metres. Eased while a tile refines,
  // so detail does not step with the level.
  float wtTexel = WT_TEXEL;

  vec3 wtFar = vec3(0.), wtSeason = vec3(1.);
  float wtFarK = 0.;
  WT_REGION
  vec3 wtSoft = authored;
  #ifdef USE_MAP
  {
    // A steep face gives each photo texel tens of metres of wall. Take the
    // photo's local colour only, from the mip that spans a few metres there.
    vec3 low = textureLod(map, vMapUv, clamp(log2(9. / wtTexel), 0., 4.)).rgb;
    #ifdef SCENERY_COLOR_REF
    low *= sceneryGain * wtSeason;
    #endif
    wtSoft = cinemaPigment(low, 1.2) * .86;
  }
  #endif
  float wtY = dot(wtSoft, vec3(.2126, .7152, .0722));
  vec3 wtHue = wtSoft / max(.012, wtY);
  // The photo's own shadows are blue and carry no hue of the ground. There the
  // region's colour (the z11 reference, one texel in 300 to 600 m) speaks for
  // it. A shadow that is still red is red stone, and keeps its own.
  if (wtFarK > 0.) {
    vec3 region = cinemaPigment(wtFar, 1.2) / max(.012, dot(wtFar, vec3(.2126, .7152, .0722)));
    wtHue = mix(wtHue, region, wtFarK * (.04 + .62 * (1. - smoothstep(.012, .085, wtY)) * (1. - smoothstep(.15, .70, wtHue.r - wtHue.b))));
  }
  float wtGreen = smoothstep(.02, .30, (wtSoft.g - max(wtSoft.r * .93, wtSoft.b)) / max(.012, wtY));
  float wtWarm = smoothstep(.10, .85, (wtSoft.r - wtSoft.b) / max(.012, wtY));

  // One octave stack in plan serves every response below. Loop bounds hang on
  // a uniform so the compiler keeps them loops: unrolled, they cost seconds.
  vec3 wt256 = vec3(0.), wt64 = vec3(0.), wt32 = vec3(0.), wt16 = vec3(0.), wt2 = vec3(0.), wtFine = vec3(0.);
  for (int o = 0; o < int(uWildTerrain) * 9; o++) {
    float L = exp2(8. - float(o)), s = wtSeen(wtFp, L);
    if (s <= 0.) break;
    vec3 n = wtNoise2(wtP.xz / L, 4096. / L, o) * vec3(1., vec2(1. / L)) * s;
    if (o == 0) wt256 = n; else if (o == 2) wt64 = n; else if (o == 3) wt32 = n; else if (o == 7) wt2 = n;
    if (o == 4) wt16 = n;
    // What the photo cannot hold: scales below about eight of its texels.
    if (o > 3) wtFine += n * vec3(1., vec2(L * .055)) * (1. - .82 * smoothstep(5., 14., L / wtTexel));
  }

  // Land classes come as 10 to 150 m squares, blended across one square. Cut
  // that blend with the noise, so a wood or a snowfield ends in a ragged line.
  float wtCut = wt64.x * .30 + wt32.x * .22 + wt16.x * .16;
  float wtForest = smoothstep(.34, .62, earthWood + wtCut * step(.004, earthWood));
  vec3 wtKind = smoothstep(vec3(.30), vec3(.68), earthNatural + wtCut * step(vec3(.004), earthNatural));
  // Snow only where the photo itself is white.
  float wtWhite = smoothstep(.26, .46, wtY) * (1. - smoothstep(.12, .30, wtChroma(wtSoft)));
  wtKind.z = max(wtKind.z, smoothstep(.45, .62, wtY)) * wtWhite;

  float wtVeg = max(wtGreen, max(wtForest, wtKind.y * .6));

  // ---- rock ---------------------------------------------------------------
  float wtBare = max(wtKind.x, 1. - max(wtVeg, wtKind.z));
  // On bare land a patch darker than its surroundings is stone standing out
  // of paler sand and soil, so it turns to rock on much gentler ground.
  float wtDark = clamp((wtY - dot(authored, vec3(.2126, .7152, .0722))) / max(.02, wtY) - .06, 0., .5);
  float wtRag = wt64.x * .07 + wt16.x * .05 - wtDark * .55 * wtBare * (1. - wtGreen) * smoothstep(.995, .96, wtN.y);
  // Surveyed granite walls (the masks the older response used).
  float wtGranite = 0.;
  if (uShowcaseGranite > .5) {
    for (int m = 0; m < int(uWildTerrain) * 4; m++) {
      vec4 wall = uShowcaseCliffs[m];
      wtGranite = max(wtGranite, 1. - smoothstep(.62, 1., length((vEarthFlat - wall.xy) / wall.zw)));
    }
    wtGranite *= smoothstep(.86, .60, wtN.y);
  }
  float wtRock = (1. - smoothstep(mix(.50, .74, wtBare), mix(.70, .92, wtBare), wtN.y + wtRag)) * wtLand
    * (1. - .8 * max(wtKind.z * wtWhite, smoothstep(.38, .56, wtY) * wtWhite * (1. - wtGranite)));
  if (wtRock > .004) {
    float bed = wtWarm * (1. - .75 * wtGreen) * (1. - wtGranite);
    // Pale neutral stone is massive: broad clean faces, fewer breaks.
    float massive = max(wtGranite, smoothstep(.10, .30, wtY) * (1. - wtWarm) * (1. - wtGreen));
    vec3 G = vec3(0.), bend = vec3(0.);
    float cavity = 1., tone = 0., streak = 0.;
    // Broken faces. Folding the noise at zero gives planes that meet at an
    // edge. Two of the large octaves cut in (gullies), the rest stand out, and
    // the large ones are drawn out upright into buttresses.
    // The last pass is the water streaks.
    for (int o = 0; o < int(uWildTerrain) * 9; o++) {
      float at = min(1., float(o) / 6.), L = o == 8 ? 16. : exp2(7. - float(o)), s = wtSeen(wtFp, L);
      if (s <= 0.) continue;
      vec3 k = vec3(1., o == 8 ? .055 : mix(.24, .95, at), 1.) / L;
      vec4 n = wtNoise(wtP * k + bend * (1. - .7 * at) + float(o) * 5.3, 4096. / L);
      if (o == 8) { streak = max(0., n.x) * s; continue; }
      if (o == 0) bend = n.yzw * vec3(.16, .5, .16) * (1. - .7 * massive);
      float side = n.x / (abs(n.x) + .03), cut = o == 0 || o == 2 ? 1. : -1.;
      float edge = 1. - smoothstep(0., .20, abs(n.x));
      float calm = 1. - massive * (o > 1 ? .68 : .35);
      G += n.yzw * k * (cut * side * L * mix(.52, .30, at) * s * calm);
      cavity *= 1. - (cut > 0. ? .42 : -.10) * edge * s * calm;
      tone += side * .055 * s;
    }
    // Beds: only where the stone is warm (sediments), level across the wall,
    // gently warped. Ledges catch the light and each bed keeps its own tone.
    for (int o = 0; o < int(uWildTerrain) * 3; o++) {
      float T = o == 0 ? 34. : o == 1 ? 9. : 2.4, s = wtSeen(wtFp, T) * bed * smoothstep(.97, .70, wtN.y);
      if (s <= .01) break;
      vec3 b = wtBeds(wtP.y + 6. * wt256.x + 2. * wt64.x, T, o);
      G.y += b.y * T * .26 * s;
      tone += (b.z - .5) * (o == 0 ? .62 : .32) * s;
    }
    tone -= streak * mix(.34, .62, massive);
    if (wtMinor < .7) {
      // Close to: the scanned stone, projected from the three sides.
      vec3 side = pow(abs(wtN), vec3(4.));
      side /= side.x + side.y + side.z;
      vec3 q = wtP * .125, qx = wtDx * .125, qy = wtDy * .125;
      vec3 c = textureGrad(uCinematicColor, vec3(q.zy, 5.), qx.zy, qy.zy).rgb * side.x
        + textureGrad(uCinematicColor, vec3(q.xz, 5.), qx.xz, qy.xz).rgb * side.y
        + textureGrad(uCinematicColor, vec3(q.xy, 5.), qx.xy, qy.xy).rgb * side.z;
      float mean = max(.01, dot(textureLod(uCinematicColor, vec3(.5, .5, 5.), 12.).rgb, vec3(.2126, .7152, .0722)));
      tone += clamp(dot(c, vec3(.2126, .7152, .0722)) / mean - 1., -.6, .8) * .55 * (1. - smoothstep(.3, .7, wtMinor));
    }
    // The photo's shade was cast by another sun: keep its hue, narrow its value.
    float value = clamp(.26 * pow(max(.02, wtY) / .23, .6), .05, .56);
    vec3 stone = max(vec3(.12), mix(vec3(1., .985, .96), wtHue, .82 + .30 * bed)) * value;
    stone = mix(stone, mix(vec3(.335, .33, .315), vec3(.34, .30, .255), smoothstep(-.1, .7, wt256.x + wt32.x * .5)), wtGranite * .78);
    stone = mix(stone, stone * vec3(1.12, .97, .84), bed * clamp(tone * 1.5, -1., 1.) * .5);
    stone *= clamp(1. + tone, .35, 1.7) * cavity;
    // Growth holds on wherever the face eases off, if the photo is green there.
    vec3 n = normalize(wtN - (G - dot(G, wtN) * wtN));
    float ledge = smoothstep(.40, .66, n.y + wtRag) * smoothstep(.05, .5, wtVeg);
    stone = mix(stone, wtSoft * vec3(.62, .74, .52), ledge * .85);
    authored = mix(authored, stone, wtRock);
    wtG = G * (1. - .5 * ledge) * wtRock;
    earthMaterialWeight *= 1. - wtRock;
  }
  float wtOpen = wtLand * (1. - wtRock);

  // ---- crowns: forest, or scattered brush ----------------------------------
  // A painted canopy only holds from above it: among the trees it is the floor.
  float wtRise = smoothstep(50., 160., cameraM);
  wtRise *= mix(1., smoothstep(uWildCanopy.x, uWildCanopy.y, cameraM), clamp(uWildCanopy.z, 0., 1.));
  float wtWood = wtForest * wtOpen * smoothstep(.0, .25, wtGreen + .35);
  float wtBrush = clamp(wtKind.y * (1. - vegetationSupport), 0., 1.) * wtOpen * (1. - wtWood);
  bool wtTrees = wtWood >= wtBrush * .5;
  float wtCell = wtTrees ? 8. : 4., wtSpan = wtSeen(wtFp, wtTrees ? 9. : 3.);
  vec4 wtCrown = vec4(.6, 0., 0., .5);
  if (wtSpan > 0. && max(wtWood * wtRise, wtBrush) > .01) {
    // The outline follows the leaf noise, so no crown is a disc.
    vec2 at = wtP.xz + wt2.yz * .55 + wt16.yz * 4.;
    // Near enough to tell one crown from the next, walk the view ray down
    // through 11 m of canopy: the crown in front hides the one behind.
    float tall = wtTrees ? 11. * (1. - smoothstep(1., 2.8, wtMinor)) : 0.;
    vec3 eye = normalize((cameraPosition - vEarthWorld) * vec3(1. / wtK, 1., 1. / wtK));
    vec2 lean = eye.xz / max(.28, dot(eye, wtN) / max(.3, wtN.y));
    lean *= tall * min(1., 2.4 / max(.001, length(lean)));
    float z = 1., above = 1., gap = 1.;
    for (int i = 0; i < int(uWildTerrain) * 8; i++) {
      if (i < 7) z = 1. - float(i) / 6.;
      wtCrown = wtCrowns((at + lean * (z - .5)) / wtCell, 4096. / wtCell,
        wtTrees ? .96 : .18 + .5 * smoothstep(-.3, .6, wt32.x), wtTrees ? vec2(.38, .46) : vec2(.10, .26));
      if (tall <= 0. || i == 7) break;
      float over = z - wtCrown.x;
      if (over <= 0.) { z = mix(above, z, gap / max(.001, gap - over)); i = 6; }
      else { above = z; gap = over; }
    }
  }
  if (wtWood > .004) {
    float s = wtTrees ? wtSpan * wtRise : 0.;
    // Stands: older and younger trees, hollows and gaps.
    vec2 g = wt64.yz * 13. + wt32.yz * 6.5 + wtCrown.yz * .60 * s + wt2.yz * 1.1 * wtRise;
    float tone = wt64.x * .16 + wt32.x * .15 + (wtCrown.w - .5) * .34 * s + (wt2.x * .5 + wtFine.x * .5) * wtRise;
    float shade = mix(.92, mix(.20, 1.62, smoothstep(.06, .88, wtCrown.x)), s);
    // One leaf colour from the photo's broad hue. Its own black shade and
    // bright gaps belong to the day it was taken; the crowns replace them.
    float leafY = clamp(.062 * pow(max(.008, wtY) / .05, .45), .034, .13);
    vec3 leaf = mix(vec3(.74, 1.07, .28), clamp(wtHue, vec3(.55, .6, .22), vec3(1.6, 1.30, .50)), .5);
    leaf.r *= .82 + .42 * wtCrown.w;
    leaf *= leafY / max(.05, dot(leaf, vec3(.2126, .7152, .0722)));
    // Under drawn trees: litter, moss and shadow, not a painted canopy.
    vec3 litter = mix(leaf, vec3(1.18, .96, .62) * leafY, .55) * (.60 + .30 * wtFine.x + .2 * wt16.x);
    leaf = mix(leaf, authored, .22) * clamp(1. + tone, .4, 1.6) * shade;
    authored = mix(authored, mix(litter, leaf, wtRise), wtWood);
    wtG.xz = mix(wtG.xz, g, wtWood * mix(.35, 1., wtRise));
    earthMaterialWeight *= 1. - wtWood * wtRise;
  }
  wtOpen *= 1. - wtWood * wtRise;

  if (wtOpen > .004) {
    float snow = clamp(wtKind.z, 0., 1.);
    // ---- sand: transverse dunes with a long windward side, then ripples ----
    float bright = smoothstep(.10, .26, wtY) * wtWarm * (1. - wtGreen);
    float sand = max(earthMaterial == 6. ? earthMaterialWeight : 0., bright * clamp(wtKind.x + .35, 0., 1.))
      * smoothstep(.90, .975, wtN.y) * (1. - snow);
    if (sand > .004) {
      float grow = smoothstep(-.35, .5, wt256.x), s = wtSeen(wtFp, 60.) * grow;
      float t = fract((wtP.x + 90. * wt256.x + 22. * wt64.x) / 64.);
      float ends = smoothstep(0., .10, t) * smoothstep(0., .08, abs(t - .74)) * smoothstep(0., .08, 1. - t);
      vec2 g = (vec2(1., 0.) + 90. * wt256.yz + 22. * wt64.yz) * (t < .74 ? 1. / .74 : -1. / .26) / 64. * 4.2 * ends * s;
      authored *= 1. - (t > .74 ? .22 : 0.) * s * sand * wtOpen;
      float r = (wtP.x + 5. * wt16.x + 12. * wt64.x) * .78539816;
      g += (vec2(1., 0.) + 5. * wt16.yz) * cos(r) * .10 * wtSeen(wtFp, 7.) * (.5 + .5 * grow);
      wtG.xz = mix(wtG.xz, g, sand * wtOpen);
    }
    // ---- snow: smooth, blue where it dips, combed by the wind --------------
    if (snow > .004) {
      float r = (wtP.z + 16. * wt64.x + 5. * wt16.x) * .78539816, s = wtSeen(wtFp, 7.);
      vec2 g = wt64.yz * 7. + wt16.yz * .8 + (vec2(0., 1.) + 5. * wt16.yz) * cos(r) * .09 * s * smoothstep(-.4, .5, wt32.x);
      vec3 white = mix(authored, vec3(.70, .77, .86), .45) * (1. + .07 * wt64.x);
      authored = mix(authored, max(white, authored), snow * wtOpen);
      wtG.xz = mix(wtG.xz, g, snow * wtOpen);
    }
    // ---- open ground: what the photo has no pixels for ---------------------
    float plain = wtOpen * (1. - .8 * snow);
    vec2 g = wtFine.yz * mix(1.9, 1., wtVeg) * (1. - .7 * sand);
    float fine = wtFine.x * mix(.74, .40, wtVeg) * (1. - .6 * sand);
    // Leaf and grass sit nearer to olive than the graded photo has them, with
    // greener hollows and drier rises at the size of a paddock.
    float y = dot(authored, vec3(.2126, .7152, .0722));
    vec3 blade = mix(vec3(y), authored, .74) * vec3(1.08, 1.0, .90) * max(1., pow(.085 / max(.008, y), .5));
    blade *= (vec3(1.) + vec3(.20, .03, -.12) * (wt64.x + .6 * wt32.x)) * (1. + .24 * wt256.x + .20 * wt64.x + .14 * wt16.x);
    authored = mix(authored, blade, plain * clamp(wtVeg * 1.3, 0., 1.));
    if (wtMinor < 3.) {
      // Scanned ground at its own size and again 6.4 times larger, turned by a
      // 3-4-5 triangle so both repeats still close over the 4096 m period.
      float edge = wt16.x * .3 + wt2.x * .2;
      float layer = snow > .5 ? 7. : sand + edge * .5 > .5 ? 6. : wtVeg + edge > .42 ? 4. : 5.;
      float scale = cmUVScale(layer) * .25;
      vec2 at = wtP.xz * scale, ax = wtDx.xz * scale, ay = wtDy.xz * scale;
      mat2 turn = mat2(3., 4., -4., 3.) / 32.;
      vec3 a0 = textureGrad(uCinematicColor, vec3(at, layer), ax, ay).rgb;
      vec3 a1 = textureGrad(uCinematicColor, vec3(turn * at + .37, layer), turn * ax, turn * ay).rgb;
      vec2 d0 = textureGrad(uCinematicDetail, vec3(at, layer), ax, ay).rg - .5;
      vec2 d1 = textureGrad(uCinematicDetail, vec3(turn * at + .37, layer), turn * ax, turn * ay).rg - .5;
      const vec3 luma = vec3(.2126, .7152, .0722);
      float mean = max(.01, dot(textureLod(uCinematicColor, vec3(.5, .5, layer), 12.).rgb, luma));
      float near = 1. - smoothstep(1.2, 3., wtMinor);
      fine += clamp((dot(a0, luma) * .5 + dot(a1, luma) * .5) / mean - 1., -.65, .8) * .52 * near;
      g -= (d0 * .7 + (d1 * turn) * 6.4 * .9) * near;
    }
    float on = wtTrees ? 0. : smoothstep(0., .35, wtCrown.x) * wtSpan * wtBrush;
    g = mix(g, wtCrown.yz * .7, on);
    authored *= mix(1., .45 + .25 * wtCrown.w, on);
    authored *= clamp(1. + fine * plain, .45, 1.7);
    wtG.xz += g * plain;
  }
}
`;

const NORMAL = /* glsl */ `
if (uWildTerrain > .5) {
  // wtG is the slope of the added relief in true metres. View space is the
  // true-proportioned frame turned, so only the vertical is rescaled.
  float wtV = length(viewMatrix[1].xyz);
  vec3 wtS = mat3(viewMatrix) * vec3(wtG.x, wtG.y / wtV, wtG.z);
  normal = normalize(normal - (wtS - dot(wtS, normal) * normal));
}
`;

const chunk = (name, text) => `/*wt:${name}*/${text}/*wt:end*/`;

/** What the terrain shader has to work with: how to read its relief and the photo's scale. */
function land(relief, ref, fade) {
  return LAND.replace('WT_RELIEF', relief ? 'r25ReliefN(normalize(vHillNW))' : 'normalize(vHillNW)')
    .replace('WT_REGION', ref ? REGION : '')
    .replace('WT_TEXEL', ref ? `76.437*uR25TileXf.x/wtK${fade ? '*exp2(uLodFadeMix)' : ''}` : 'max(.02,wtMajor)');
}

export const WILD_SURFACE_DECL = chunk('decl', DECL);
export const wildSurfaceLand = (relief, ref, fade) => chunk('land', land(relief, ref, fade));
export const WILD_SURFACE_NORMAL = chunk('normal', NORMAL);

/** Review only: the same chunks for the live harness. */
export const wildLiveChunks = () => ({ decl: DECL, land: land(true, true, true), normal: NORMAL });
