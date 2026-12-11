/**
 * ONE WORLD GROUND: a terrain tile's metric frame for the ground material (pure).
 *
 * Detail is tiled in true metres. A tile's local metres are (uv * Wm) from its
 * south-west corner, Wm = the tile's mercator width x kq, kq = cos(latitude)
 * quantised to 1/64 so neighbouring tiles share it (and their metres meet).
 * The corner's absolute metres (X, Y) are split into a 64 m hex lattice point D
 * and a small remainder; the shader works in remainder + local metres (float
 * safe) and adds D's lattice index to every hex vertex id, so the hex tiling is
 * one lattice across all tiles (every layer size divides 64 m).
 */
import { GROUND } from './config.js';

const EARTH_CIRC = 40075016.68557849;
const SQRT3 = Math.sqrt(3);

/**
 * -> { tile: [Wm, kq, meanFootprintM, 0], origin: [X - Dx, Y - Dy, hexDx, hexDy],
 *      refXf: [s, x * s, y * s, z - refZoom] }   (uniform vec4s, material-glsl.js)
 */
export function groundTileFrame(z, x, y, refZoom = 11) {
  const n = 2 ** z;
  const span = EARTH_CIRC / n;
  const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n)));
  const kq = Math.max(1, Math.round(Math.cos(lat) * 64)) / 64;
  const Wm = span * kq;
  const X = x * Wm;
  const Y = (n / 2 - (y + 1)) * Wm;
  const a = GROUND.detail.anchorM;
  const Dx = Math.round(X / a) * a;
  const k = Math.round(Y / (a * SQRT3));
  const Dy = k * a * SQRT3;
  const s = 2 ** (refZoom - z);
  return {
    tile: [Wm, kq, GROUND.material.meanFootprintM, 0],
    origin: [X - Dx, Y - Dy, Dx / a - k, 2 * k],
    refXf: [s, x * s, y * s, z - refZoom],
  };
}

/** The shader's hex vertex ids (gHex) for a point, as JS: the physical lattice
 * ids of the three vertices around tile-local point (u, v) of a layer of size
 * sizeM. Used by the gate to prove the tiling continues across tile edges. */
export function hexVerticesAt(frame, u, v, sizeM) {
  const [Wm] = frame.tile;
  const [rx, ry, hx, hy] = frame.origin;
  const f32 = Math.fround;
  const px = f32(f32(u * Wm + rx) / sizeM), py = f32(f32(v * Wm + ry) / sizeM);
  const skx = px - py * 0.57735027, sky = py * 1.15470054;
  const bx = Math.floor(skx), by = Math.floor(sky);
  const fx = skx - bx, fy = sky - by;
  const k = Math.round(GROUND.detail.anchorM / sizeM);
  const off = [hx * k, hy * k];
  const vs = 1 - fx - fy > 0 ? [[bx, by], [bx, by + 1], [bx + 1, by]] : [[bx + 1, by + 1], [bx + 1, by], [bx, by + 1]];
  return vs.map(([a, b]) => `${a + off[0]},${b + off[1]}`).sort();
}
