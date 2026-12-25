import { CITY_MASS_ATLAS, CITY_MASS_UNIFORMS as FIELD } from '../../city-continuity-material.js';
import { CITY_HEIGHT_LAYOUT as LAYOUT, CITY_HEIGHT_PAD as PAD, CITY_HEIGHT_SIZE as SIZE } from '../../city-height-grid.mjs';

const mod = (v, n) => ((v % n) + n) % n;

/** Metres of building per metre of ground at a place in the scene: wcMass() of wild/city.js, on the processor. 0 where the survey is not there yet. */
export function massAt(x, z) {
  const grid = FIELD.uCityGrid.value, slot = FIELD.uCityLayout.value, image = CITY_MASS_ATLAS.value?.image;
  if (!image?.data || !(grid.z > 1)) return 0;
  const u = (x - grid.x) / grid.z, v = (z - grid.y) / grid.z;
  if (!(Math.min(u, v) >= 0 && Math.max(u, v) < 4)) return 0;
  const index = mod(Math.floor(u) + slot.x, 4) + 4 * mod(Math.floor(v) + slot.y, 4);
  const px = (index % LAYOUT.columns) * PAD + 1 + Math.floor((u % 1) * SIZE), py = LAYOUT.top + Math.floor(index / LAYOUT.columns) * PAD + 1 + Math.floor((v % 1) * SIZE);
  return FIELD.uCityReady.value[index] * (image.data[4 * (py * image.width + px)] / 16) ** 2;
}

const SPOTS = Array.from({ length: 16 }, (_, i) => { const r = 1700 * Math.sqrt((i + 0.5) / 16), a = i * 2.39996; return [r * Math.cos(a), r * Math.sin(a) + 900]; }); // m to the right, ahead
/** What one looks at from the air lies farther off: a fan of a kilometre to seven, 35 degrees to each side. */
const FAN = Array.from({ length: 16 }, (_, i) => { const r = 1100 + 380 * i, a = (((i * 0.618) % 1) - 0.5) * 1.2; return [r * Math.sin(a), r * Math.cos(a)]; });
const state = { town: 0, want: 0, walls: 0, wall: 0, wait: 0, x: NaN, z: NaN };
/** For all the land in view: how much of a picture taken with the sun behind one is walls. Half of it in a suburb. */
export const wallsAhead = () => state.walls;
/** 0 in the country and in suburbs, 1 between towers: how thickly the land before the aircraft is built. The satellite's night lights cannot tell; the survey of built mass can. Looked up twice a second, followed within two. */
export function townAhead(runtime, dt) {
  const s = state, pos = runtime.flight?.pos, k = 1 / (FIELD.uCityGrid.value.w || 1);
  if (!pos) return (s.town = s.walls = 0);
  const jump = !(Math.hypot(pos.x - s.x, pos.z - s.z) < 3000 * k);
  s.x = pos.x; s.z = pos.z; s.wait -= dt;
  if (jump || s.wait <= 0) {
    s.wait = 0.5;
    const h = runtime.flight.heading ?? 0, c = Math.cos(h), n = Math.sin(h), at = runtime.origin?.anchor;
    const built = (spots, from, more) => {
      let sum = 0;
      for (const [r, f] of spots) sum += 1 - Math.exp(-massAt(pos.x - (at?.x ?? 0) + (r * c + f * n) * k, pos.z - (at?.z ?? 0) + (r * n - f * c) * k) / 11);
      const t = Math.min(1, Math.max(0, (sum / spots.length - from) / more));
      return t * t * (3 - 2 * t);
    };
    s.want = built(SPOTS, 0.06, 0.2); s.wall = built(FAN, 0.015, 0.15);
  }
  const ease = jump ? 1 : 1 - Math.exp(-dt / 0.7);
  s.walls += (s.wall - s.walls) * ease;
  return (s.town += (s.want - s.town) * ease);
}
