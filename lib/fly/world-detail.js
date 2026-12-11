import { sceneryDetail as config } from './world-clarity.js';
import { isMobileGraphicsClass } from './device-class.js';

export const DETAIL_SURFACE = config.enabled && config.surface;
export const DETAIL_CANOPY = config.enabled && config.canopy;
export const DETAIL_SUBMISSIONS = config.enabled && config.submissions;

// The land detail pages occupy unused columns to the right of the surface
// atlas. Even the 16-sampler Ultra shader can address them without another
// texture unit. The phone layout fits a 2048 square.
export const DETAIL_GRID = isMobileGraphicsClass() ? 3 : 8;
export const PAGE_PX = 256;
export const DETAIL_X = 1040;
export const WORLD_M = 2 * Math.PI * 6378137;
export const mod = (v, n) => ((v % n) + n) % n;

// A 4x4 surface atlas centred on the nearest boundary always covers at
// least 1.5 cells on each side. The shader fades out before the slot rolls.
export function surfaceWindowStart(position, span) {
  return Math.round((position + WORLD_M / 2) / span) - 2;
}

export function detailLayout(base, grid = DETAIL_GRID) {
  return { ...base, width: DETAIL_X + grid * PAGE_PX, height: Math.max(base.height, grid * PAGE_PX) };
}

// One resolution change per crossing, with a dead band. The projected size
// depends on altitude AND Mercator scale. Bias for the oblique view in flight.
export function detailZoom(height, scale, previous, compact) {
  const range = Math.max(1, height) * scale * (compact ? 1.65 : 1);
  const coarse = range > 2300 ? 14 : range > 1050 ? 15 : range > 460 ? 16 : 17;
  if (previous >= 14 && previous <= 17) {
    const lower = [2300,1050,460,0][previous-14];
    const upper = [Infinity,2300,1050,460][previous-14];
    if (range >= lower * .82 && range <= upper * 1.18) return previous;
  }
  return coarse;
}

// Prioritise the camera footprint. At a free-look turn the window follows
// the lens, not the aircraft heading. Unwrapped X keeps date-line offsets
// small, only the provider key wraps.
export function detailWindow(x, z, dx, dz, pitchY, zoom, grid) {
  const span = WORLD_M / 2 ** zoom;
  const lead = grid * .23 * Math.max(0, 1 - Math.abs(pitchY));
  const cx = (x + WORLD_M / 2) / span + dx * lead;
  const cy = (z + WORLD_M / 2) / span + dz * lead;
  const west = Math.round(cx - grid / 2), north = Math.round(cy - grid / 2);
  const cells = [];
  for (let j = 0; j < grid; j++) for (let i = 0; i < grid; i++) {
    const tx = west + i, ty = north + j;
    if (ty < 0 || ty >= 2 ** zoom) continue;
    const a = tx + .5 - cx, b = ty + .5 - cy;
    cells.push({ x: mod(tx, 2 ** zoom), y: ty, z: zoom, key: zoom + '/' + tx + '/' + ty,
      index: mod(tx, grid) + grid * mod(ty, grid),
      priority: a*a + b*b + Math.max(0, -a*dx-b*dz) * 2 });
  }
  cells.sort((a,b) => a.priority-b.priority);
  return { west, north, span, cells };
}
