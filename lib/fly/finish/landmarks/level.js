import { mercatorScale } from '../../coords.js';
import { trueHorizontalK } from '../../true-scale.js';
import { gradeTile } from '../airports/terrain.js';
import { SITES } from './sites.js';

/**
 * The survey of heights saw some great buildings as hills and spread them wider than they are: the model then stands sunk
 * into its own ground. A site with `level: { half, out }` has level land at its foot, a square of that half width turned
 * as the building is, which runs out into the surveyed land over `out` true metres. Trees, houses and wheels ask the drawn
 * land, so they follow.
 */
const R = 6378137, RAD = Math.PI / 180, STEP = 8, COARSE = 2600; // map metres of half a tile from which on nobody sees it

/** Such a place where the survey's own outlines stand and no model of ours: Angkor Wat, whose five towers the heights know as a hill of 42 metres. */
const FIELDS = [{ id: 'angkor-wat', lat: 13.41246, lon: 103.86681, foot: 25, level: { half: 122, out: 34 } }];

export function levelOf(site) {
  const { half, out } = site.level, k = trueHorizontalK(mercatorScale(site.lat)), wide = half * Math.SQRT2 + out + STEP, n = Math.ceil((2 * wide) / STEP) + 1, t = (site.yaw ?? 0) * RAD, c = Math.cos(t), s = Math.sin(t), share = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i * STEP - wide, z = j * STEP - wide, a = Math.abs(x * c + z * s) - half, b = Math.abs(z * c - x * s) - half, q = Math.min(1, Math.max(0, 1 - (a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b)) / out)); share[j * n + i] = Math.round(255 * q * q * (3 - 2 * q)); }
  return { ident: site.id, x0: R * site.lon * RAD, z0: -R * Math.asinh(Math.tan(site.lat * RAD)), k, grade: { x0: -wide, z0: -wide, nx: n, nz: n, step: STEP, height: new Float32Array(n * n).fill(site.foot), share } };
}

/** Every tile of the drawn land that lies under such a site, those already here and those that come. -> stop() */
export function levelGround(terrain, sites = [...SITES, ...FIELDS]) {
  const fields = sites.filter((s) => s.level && s.enabled !== false).map(levelOf); if (!fields.length || !terrain?.map) return () => {};
  const grade = (m) => { if (!m.isMesh || m.geometry?.type !== 'TileGeometry') return; m.updateWorldMatrix(true, false); const e = m.matrixWorld.elements; if (Math.abs(e[0]) / 2 + Math.abs(e[4]) / 2 < COARSE) gradeTile(m, terrain, fields); };
  const came = (e) => (e.tile?.model ?? e.tile)?.traverse?.(grade);
  terrain.map.addEventListener('tile-loaded', came); terrain.object?.traverse(grade);
  return () => terrain.map.removeEventListener('tile-loaded', came);
}
