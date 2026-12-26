import { WAVES } from './waves.js';

/** The passes that fill the sea field (sea-field.js), one full-screen triangle each. */
const HEAD = 'precision highp float; precision highp int; precision highp sampler2D;\n';
const vertexShader = `${HEAD}in vec3 position; out vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;

/**
 * One tile of waves: slope x z, slope squared (so that a mip still knows how
 * rough the pixel was), foam. Crests are sharpened by reading the wave where
 * its water came from. Foam is where the crest has folded now, half a second
 * and a second and a half ago; the mips average it, so a cap smaller than a
 * pixel counts for exactly its share.
 */
export const WAVE = {
  vertexShader,
  fragmentShader: `${HEAD}
uniform vec4 uWave[${WAVES}]; uniform float uRate[${WAVES}]; uniform vec4 uTile, uFoam; in vec2 vUv; out vec4 o;
void main() {
  vec2 x = vUv * uTile.x, back = vec2(0.); vec3 curl = vec3(0.);
  for (int i = 0; i < ${WAVES}; i++) {
    vec4 w = uWave[i]; float p = dot(w.xy, x) + w.z, k = length(w.xy);
    back += w.xy * (w.w * sin(p) / k);
    curl += k * w.w * cos(p + uRate[i] * vec3(0., .55, 1.5));
  }
  vec2 q = x + uTile.y * back, slope = vec2(0.);
  for (int i = 0; i < ${WAVES}; i++) { vec4 w = uWave[i]; slope -= w.xy * (w.w * sin(dot(w.xy, q) + w.z)); }
  slope /= max(.45, 1. - uTile.y * curl.x);
  vec3 f = smoothstep(vec3(uFoam.y), vec3(uFoam.y + .5), curl * uFoam.x) * vec3(1., .62, .34);
  o = vec4(slope, dot(slope, slope), max(f.x, max(f.y, f.z)));
}`,
};

/** Still patterns that tile: r broad patches, g streaks along x, b lace for foam, a middling lumps. Each about -1 to 1, lace 0 to 1. */
export const NOISE = {
  vertexShader,
  fragmentShader: `${HEAD}
in vec2 vUv; out vec4 o;
vec2 rnd(ivec2 c, int s) { uvec2 u = uvec2(c + s * 131); u = u * uvec2(1597334677u, 3812015801u); uint n = (u.x ^ u.y) * 1597334677u; n ^= n >> 15; return vec2(n & 0xffffu, n >> 16) / 65535.; }
float wave(vec2 uv, ivec2 n, int s) { // gradient noise, n cells across
  vec2 p = uv * vec2(n), f = fract(p), g = f * f * f * (f * (f * 6. - 15.) + 10.); ivec2 i = ivec2(floor(p)); float v[4];
  for (int k = 0; k < 4; k++) { ivec2 c = ivec2(k & 1, k >> 1); float a = 6.2831853 * rnd((i + c + n) % n, s).x; v[k] = dot(vec2(cos(a), sin(a)), f - vec2(c)); }
  return mix(mix(v[0], v[1], g.x), mix(v[2], v[3], g.x), g.y) * 1.6;
}
float cells(vec2 uv, int n, int s) { // distance to the nearest edge between bubbles
  vec2 p = uv * float(n), f = fract(p); ivec2 i = ivec2(floor(p)); float a = 9., b = 9.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 c = ivec2(x, y); float d = length(vec2(c) + rnd((i + c + n) % n, s) - f); if (d < a) { b = a; a = d; } else b = min(b, d); }
  return b - a;
}
void main() {
  float broad = 0., lumps = 0., streaks = 0., k = 1.;
  for (int i = 0; i < 4; i++, k *= .52) { broad += k * wave(vUv, ivec2(3 << i), i); lumps += k * wave(vUv, ivec2(13 << i), 7 + i); streaks += k * wave(vUv, ivec2(2 << i, 21 << i), 13 + i); }
  vec2 q = vUv + .012 * vec2(wave(vUv, ivec2(9), 31), wave(vUv, ivec2(9), 32));
  float lace = 1. - smoothstep(.02, .30, cells(q, 11, 21) * .6 + cells(q, 27, 22) * .4);
  o = vec4(broad, streaks, lace, lumps);
}`,
};

/**
 * What each body of water is, over the 8 x 8 z11 tiles of the colour reference
 * (r25-color-ref.js, whose second level holds water alone and its share):
 * rgb its own colour, a how grown its sea is for the open water upwind.
 */
export const BODIES = {
  vertexShader,
  fragmentShader: `${HEAD}
uniform sampler2D uRef; uniform vec4 uWind, uSilt; uniform float uMetre; in vec2 vUv; out vec4 o; // uWind: where to x z, m/s, how murky its harbours are (region.js); uMetre: a true metre in windows
float open(vec2 uv) { vec4 s = textureLod(uRef, uv, 1.); float land = textureLod(uRef, uv, 0.).a; return land < .5 ? 1. : smoothstep(.12, .55, s.a); }
void main() {
  float fetchM = 0., sum = 0.;
  for (int r = 0; r < 5; r++) {
    float turn = (float(r) - 2.) * .38, w = cos(turn), free = 1., last = 0.; vec2 d = -mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * uWind.xy;
    for (int i = 0; i < 12; i++) { float at = 320. * pow(1.46, float(i)); free *= open(fract(vUv + d * at * uMetre)); fetchM += w * free * (at - last); last = at; }
    sum += w;
  }
  fetchM = fetchM / sum + 150.;
  float grown = min(1., .0016 * sqrt(9.81 * fetchM) / max(1., uWind.z) / .243);
  // An ocean's swell comes in against any wind: how much of the compass is open water to 25 km.
  float swell = 0.;
  for (int r = 0; r < 8; r++) { vec2 d = vec2(cos(float(r) * .7853982 + .2), sin(float(r) * .7853982 + .2)); float free = 1.; for (int i = 0; i < 7; i++) free *= open(fract(vUv + d * 700. * pow(1.8, float(i)) * uMetre)); swell += free / 8.; }
  grown = max(grown, .78 * smoothstep(.05, .32, swell));
  // The photographs of the open sea differ from tile to tile: out there the tint is that of the six kilometres round about, or the sea has an edge ruled across it.
  vec4 s = textureLod(uRef, vUv, 1.), wide = s;
  for (int i = 0; i < 14; i++) { float r = .055 * sqrt((float(i) + .5) / 14.), turn = 2.3999632 * float(i); wide += textureLod(uRef, fract(vUv + r * vec2(cos(turn), sin(turn))), 1.); }
  s = mix(s, wide / 15., smoothstep(.35, .70, grown));
  // Blue at every hour is the water's own doing: the deep colour, and the place's tint where the map has clearly another one.
  vec3 c = s.rgb / max(s.a, .004), deep = vec3(.0032, .0300, .0720);
  float lum = dot(c, vec3(.2126, .7152, .0722)), spread = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  float cloud = smoothstep(.10, .20, lum) * (1. - smoothstep(.25, .5, spread / max(lum, .001)));
  float bright = smoothstep(.050, .19, lum) * smoothstep(.018, .10, min(c.g, c.b) - c.r) * (1. - cloud) * smoothstep(.04, .25, s.a);
  float green = smoothstep(.010, .045, c.g - .6 * c.b - .010) * (1. - cloud) * smoothstep(.04, .25, s.a);
  vec3 body = mix(deep, vec3(.0055, .0430, .0600), .55 * green);
  body = mix(body, min(c, vec3(.30)), .72 * bright);
  // Harbours and rivers of cold and muddy coasts are steel, whatever green the map has seen in them; the open sea off them is as blue as any.
  body = mix(body, vec3(.0068, .0280, .0440), uWind.w * (1. - smoothstep(.55, .95, grown)));
  // What a river carries (siltAt in region.js): all the way to its mouth, and out at sea less and less. A lake the photograph shows clear and blue stays so.
  o = vec4(mix(body, uSilt.rgb, uSilt.a * (1. - smoothstep(.34, .88, grown)) * mix(1., .30 + .70 * smoothstep(.70, 1.05, c.r / max(c.b, .001)), smoothstep(.02, .06, uSilt.r) * smoothstep(.04, .25, s.a))), grown);
}`,
};

// uLens: the projection's two depth terms, 1 where depth runs 0 to 1, the empty depth.
const LENS = `uniform highp sampler2D uDepth; uniform vec4 uLens; uniform vec2 uSize, uAt; in vec2 vUv; out vec4 o;
float nearness(float z) { return (mix(z * 2. - 1., z, uLens.z) + uLens.x) / uLens.y; } // 1 / distance
`;
/** A sector of the surroundings, 4 x 4 pixels averaged into one: light times what it covers, and how much it covers. Lights without a body (lamps, halos) add on top. */
export const SECTOR = {
  vertexShader,
  fragmentShader: `${HEAD}uniform sampler2D uColour; ${LENS}
void main() {
  ivec2 n = ivec2(uSize) / 256, b = ivec2(gl_FragCoord.xy) * n; vec4 s = vec4(0.);
  for (int y = 0; y < n.y; y++) for (int x = 0; x < n.x; x++) { ivec2 p = b + ivec2(x, y); s += vec4(min(max(texelFetch(uColour, p, 0).rgb, vec3(0.)), vec3(24.)), texelFetch(uDepth, p, 0).r == uLens.w ? 0. : 1.); }
  o = s / float(n.x * n.y);
}`,
};
/** One over the distance of what stands in each direction, smeared up and down so that it changes slowly: r times its cover, g the cover. */
export const NEARNESS = {
  vertexShader,
  fragmentShader: `${HEAD}${LENS}
void main() {
  vec2 cell = (gl_FragCoord.xy - uAt) / 64.; vec2 s = vec2(1e-6 * 2e-4, 1e-6);
  for (int y = -10; y <= 10; y++) for (int x = 0; x < 3; x++) {
    vec2 at = vec2(cell.x + (float(x) - 1.) / 192., cell.y + float(y) * .035); if (at.y < 0. || at.y > 1.) continue;
    float z = texelFetch(uDepth, ivec2(clamp(at, vec2(0.), vec2(.999)) * uSize), 0).r, w = exp(-.5 * float(y * y) / 12.);
    if (z != uLens.w) s += w * vec2(nearness(z), 1.);
  }
  o = vec4(s, 0., 1.);
}`,
};
