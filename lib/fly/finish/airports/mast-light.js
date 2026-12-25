import { ClampToEdgeWrapping, DataTexture, FloatType, NearestFilter, RGBAFormat, RGBAIntegerFormat, UnsignedShortType, Vector4 } from 'three';

/**
 * The light of an apron's masts on whatever stands there: every place knows its four strongest masts (mastGrid, made in
 * the worker), so a hull, a wall and a tug are bright on the side that looks at a lamp and dark on the other. How bright
 * the place is as a whole comes from the tone picture the ground uses (tone.js poolOf), so that all meet at the feet.
 */
const CELL = 20, REACH = 190, NONE = 65535;

/** masts: [[x, z, y, tall]]; box: the edge map's x0, z0, w, h in metres. */
export function mastGrid(masts, box) {
  const nx = Math.ceil(box.w / CELL), nz = Math.ceil(box.h / CELL), data = new Uint16Array(nx * nz * 4).fill(NONE), at = new Float32Array(Math.max(1, masts.length) * 4), far = new Float32Array(nx * nz * 4).fill(REACH);
  masts.forEach(([x, z, y, tall], m) => {
    at.set([x, y + tall, z, 1], m * 4);
    const i0 = Math.max(0, Math.floor((x - REACH - box.x0) / CELL)), i1 = Math.min(nx - 1, Math.floor((x + REACH - box.x0) / CELL)), j0 = Math.max(0, Math.floor((z - REACH - box.z0) / CELL)), j1 = Math.min(nz - 1, Math.floor((z + REACH - box.z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(box.x0 + (i + 0.5) * CELL - x, box.z0 + (j + 0.5) * CELL - z), k = (j * nx + i) * 4;
      for (let q = 0; q < 4; q++) if (d < far[k + q]) { for (let r = 3; r > q; r--) { far[k + r] = far[k + r - 1]; data[k + r] = data[k + r - 1]; } far[k + q] = d; data[k + q] = m; break; }
    }
  });
  return { data, at, nx, nz, x0: box.x0, z0: box.z0, cell: CELL };
}

/** What MAST_GLSL reads; the same holders for all materials of a field. */
export function mastUniforms(grid) {
  const plain = (t) => Object.assign(t, { minFilter: NearestFilter, magFilter: NearestFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, generateMipmaps: false, needsUpdate: true });
  const cells = plain(new DataTexture(grid.data, grid.nx, grid.nz, RGBAIntegerFormat, UnsignedShortType)); cells.internalFormat = 'RGBA16UI'; cells.unpackAlignment = 2;
  return { uMastCells: { value: cells }, uMasts: { value: plain(new DataTexture(grid.at, grid.at.length / 4, 1, RGBAFormat, FloatType)) }, uMastBox: { value: new Vector4(grid.x0, grid.z0, 1 / grid.cell, 0) } };
}

/**
 * Needs uTone, uBox, uBox2, uFlood, uWeather of the field (meshes.js).
 *   vec3 mastLight(p, n, eye, gloss, shine)   irradiance / pi at p (field metres) facing n; shine: the masts mirrored in a
 *                                             surface of that gloss (0 dull .. 1 wet paint), to be multiplied by its reflectance
 */
export const MAST_GLSL = /* glsl */ `
uniform highp usampler2D uMastCells; uniform highp sampler2D uMasts; uniform vec4 uMastBox;
vec3 mastLight(vec3 p, vec3 n, vec3 eye, float gloss, out vec3 shine) {
  shine = vec3(0.); float base = texture2D(uTone, (p.xz - uBox.xy) * uBox2.xy).r; base *= base * uWeather.z * 1.2; if (base < .0005) return vec3(0.);
  uvec4 cell = texelFetch(uMastCells, clamp(ivec2((p.xz - uMastBox.xy) * uMastBox.z), ivec2(0), textureSize(uMastCells, 0) - 1), 0);
  vec3 look = normalize(eye - p); float on = 0., level = 1e-5, spot = 0., tight = exp2(4. + gloss * 7.);
  for (int i = 0; i < 4; i++) {
    if (cell[i] == ${NONE}u) break;
    vec3 L = texelFetch(uMasts, ivec2(int(cell[i]), 0), 0).xyz - p; float d2 = dot(L, L); L *= inversesqrt(d2); float I = 1. / (d2 + 60.);
    level += I * max(L.y, .10); on += I * max(dot(n, L), 0.); spot += I * pow(max(dot(n, normalize(L + look)), 0.), tight) * step(0., dot(n, L));
  }
  float bounce = .13 * (.6 - .4 * n.y) + .05; // from the bright concrete below, and what the air scatters
  shine = uFlood * base * min(spot / level, 6.) * gloss * (tight + 8.) * .04;
  return uFlood * base * min(on / level + bounce, 2.6);
}`;
