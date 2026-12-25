import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RedFormat, RepeatWrapping } from 'three';

const N = 128, CELL_M = 375, R = 6378137, DEG = 180 / Math.PI; // 48 km across
const LOOKS = 2048, ASKS = 12, COVERED = 900; // texels looked at a frame, heights asked of the terrain a frame, behind a curtain
const mod = (v, n) => ((v % n) + n) % n;

/**
 * The height of the land round the eye, for the clouds to know a mountain when they meet one: 48 km, a value every 375 m, fixed to the earth.
 * A texel keeps its place while the aircraft flies and wraps round to the far side when it falls behind, so a flight asks a few heights a
 * frame and no frame pays for a map. When all stand, the oldest are asked again: terrain comes in from coarse to fine.
 */
export class LandMap {
  constructor() {
    this.heights = new Float32Array(N * N);
    this.cells = new Float64Array(N * N * 2).fill(NaN); // which place of the earth each texel holds
    this.texels = new Uint16Array(N * N);
    this.texture = new DataTexture(this.texels, N, N, RedFormat, HalfFloatType);
    this.texture.name = 'sky-land';
    this.texture.wrapS = this.texture.wrapT = RepeatWrapping;
    this.texture.minFilter = this.texture.magFilter = LinearFilter;
    this.next = this.lag = this.span = 0;
    this.changed = false;
    this.eye = [NaN, NaN];
  }

  /** x, z: absolute scene position of the aircraft. covered: a curtain is down, and time is cheap. */
  update(engine, x, z, k, covered, dt) {
    if (!(Math.hypot(x - this.eye[0], z - this.eye[1]) < 15000 * k)) {
      this.span = N * CELL_M * k; // scene units: it stays, though k changes a little on the way
      this.cells.fill(NaN);
    }
    this.eye = [x, z];
    const cell = this.span / N, ci = Math.floor(x / cell), cj = Math.floor(z / cell);
    let asks = covered ? COVERED : ASKS;
    for (let looks = LOOKS; engine?.getGroundAt && looks > 0 && asks > 0; looks--) {
      const t = this.next, a = t % N, b = (t - a) / N;
      this.next = (t + 1) % (N * N);
      // The place nearest to the eye that this texel can stand for.
      const i = ci + mod(a - ci + N / 2, N) - N / 2, j = cj + mod(b - cj + N / 2, N) - N / 2, known = this.cells[t * 2] === i && this.cells[t * 2 + 1] === j;
      if (known && looks < LOOKS - ASKS) continue;
      asks--;
      const elev = engine.getGroundAt(((i + 0.5) * cell * DEG) / R, (2 * Math.atan(Math.exp((-(j + 0.5) * cell) / R)) - Math.PI / 2) * DEG)?.elev;
      if (!Number.isFinite(elev)) continue;
      this.cells[t * 2] = i;
      this.cells[t * 2 + 1] = j;
      if (Math.abs(elev - this.heights[t]) < 4) continue;
      this.heights[t] = elev;
      this.texels[t] = DataUtils.toHalfFloat(Math.max(0, elev));
      this.changed = true;
    }
    this.lag += dt;
    if (this.changed && (covered || this.lag > 0.5)) {
      this.texture.needsUpdate = true;
      this.changed = false;
      this.lag = 0;
    }
  }

  /** Where an eye at an absolute scene position stands in the map, for skyLand (cloud-glsl.js). */
  place(u, x, z, k, base) {
    u.uSkyLand.value = this.texture;
    if (this.span) u.uSkyLandAt.value.set(mod(x / this.span, 1), mod(z / this.span, 1), k / this.span, base);
  }

  dispose() { this.texture.dispose(); }
}
