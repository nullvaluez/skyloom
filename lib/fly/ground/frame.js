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
 *      refXf: [s, x * s, y * s, z - refZoom], wave: [X - Wx, Y - Wy] }   (uniforms, material-glsl.js)
 *
 * wave: the corner's metres past the water's wave lattice point (W, a multiple of
 * GROUND.water.waves.anchorM on each axis). Every wave vector is a multiple of
 * 2 pi / anchorM per axis (waveVectors()), so its phase at the anchor is 0 and the waves
 * continue across tiles and levels while the shader works in small numbers.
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
  const A = GROUND.water.waves.anchorM;
  return {
    tile: [Wm, kq, GROUND.material.meanFootprintM, 0],
    origin: [X - Dx, Y - Dy, Dx / a - k, 2 * k],
    refXf: [s, x * s, y * s, z - refZoom],
    wave: [X - Math.round(X / A) * A, Y - Math.round(Y / A) * A],
  };
}

/**
 * The water's wave trains: for octave i, one train per entry of dirOffs, at wavelength
 * baseM x ratio^i x dirLen[j] and direction windRad + dirOffs[j] x spreadRad, the
 * octave's fan turned by a fixed irrational step (twist) so octaves do not line up.
 * Distinct wavelengths and directions inside an octave keep the field from repeating
 * on a small cell (two equal trains per octave read as a cross-hatch). Each wave
 * vector is rounded to the 2 pi / anchorM lattice (so the phase is whole at every
 * anchor point; groundTileFrame().wave). Slope amplitude slope x decay^i x dirAmp[j].
 * Returns [{ octave, dir, k: [kx, ky] (rad/m), lambda (m), slope }].
 */
export function waveTrains(w = GROUND.water.waves) {
  const out = [];
  const q = (2 * Math.PI) / w.anchorM;
  for (let i = 0; i < w.octaves; i++) {
    const turn = (((i * 2.39996) % 1) - 0.5) * w.spreadRad * w.twist;
    for (let j = 0; j < w.dirOffs.length; j++) {
      const kk = (2 * Math.PI) / (w.baseM * w.ratio ** i * w.dirLen[j]);
      const a = w.windRad + w.dirOffs[j] * w.spreadRad + turn;
      let m = Math.round((kk * Math.cos(a)) / q);
      const n = Math.round((kk * Math.sin(a)) / q);
      if (m === 0 && n === 0) m = 1;
      const k = [m * q, n * q];
      out.push({ octave: i, dir: j, k, lambda: (2 * Math.PI) / Math.hypot(k[0], k[1]), slope: w.slope * w.decay ** i * w.dirAmp[j] });
    }
  }
  return out;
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
