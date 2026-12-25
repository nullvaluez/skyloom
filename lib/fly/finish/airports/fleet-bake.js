import { Color, Matrix4, Object3D, Vector3 } from 'three';
import { airframeLayout } from '../../fleet-layout.js';
import { fleetPaletteTexture, paletteRow } from '../../fleet-material.js';
import { airframeSpec, familyForCode, FLEET_FAMILIES } from '../../fleet-types.js';
import { buildLiveAirframe, ZONE } from '../../live-aircraft-geometry.js';
import { sphereOf } from './solid.js';

/**
 * Who parks where, and the triangles of it, made in the worker. Scenery, never a contact of the live feed.
 */
const TYPES = {
  jumbo: [['B744', 3], ['A388', 2]], wide: [['B77W', 3], ['A359', 3], ['B789', 2]], mid: [['B763', 2], ['B752', 2]],
  narrow: [['A320', 4], ['B738', 4], ['A321', 3]], regional: [['E75L', 3], ['CRJ9', 2]], light: [['C172', 5], ['PA28', 3], ['BE20', 1]],
};
const CARGO = { jumbo: 'B744', wide: 'MD11', mid: 'B763', narrow: 'B752', regional: 'AT76' }, MILITARY = { jumbo: 'C17', wide: 'C17', mid: 'C17', narrow: 'C30J', regional: 'C30J' };
const FULL = 0.8; // share of stands taken
const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
const pick = (table, u) => { let t = u * table.reduce((s, [, w]) => s + w, 0); for (const [v, w] of table) if ((t -= w) <= 0) return v; return table[0][0]; };
/** Which column of the palette paints a zone. */
const COLUMN = { [ZONE.BODY]: 0, [ZONE.FIN]: 2, [ZONE.NACELLE]: 3, [ZONE.WING]: 4, [ZONE.STAB]: 4, [ZONE.ACCENT]: 5, [ZONE.FAIRING]: 1 };
const PLAIN = { [ZONE.GLASS]: [8, 10, 14], [ZONE.DARK]: [14, 14, 15], [ZONE.TIRE]: [10, 10, 10], [ZONE.GEAR]: [120, 120, 118], [ZONE.METAL]: [120, 122, 126] };

/** Who stands where: [{ stand, family, spec, scale, matrix, row, x, z, r }]. Every fourth or fifth stand stays empty. */
export function planFleet(d) {
  // No more than two types of a size at one airport: each is a draw near the stands.
  const pickOf = Math.floor(hash(d.x0 * 2e-3, 5) * 97), menu = Object.fromEntries(Object.entries(TYPES).map(([size, t]) => { const most = size === 'jumbo' || size === 'mid' || size === 'regional' ? 1 : 2; return [size, Array.from({ length: Math.min(most, t.length) }, (_, i) => t[(pickOf + i) % t.length])]; }));
  const o = new Object3D(), out = [], home = [0, 1, 2].map((i) => Math.floor(hash(d.x0 * 1e-3, i + 1) * 255));
  for (const [i, s] of d.stands.entries()) {
    const u = hash(s.x, s.z), kind = s.kind === 'cargo' ? CARGO[s.cls] : s.kind === 'mil' || (d.military && s.cls !== 'light') ? MILITARY[s.cls] : pick(menu[s.cls], hash(s.z, s.x));
    if (hash(s.z * 1.7, i) > (s.kind === 'cargo' ? 0.6 : FULL)) continue;
    const family = familyForCode(kind), f = FLEET_FAMILIES[family];
    if (!f) continue;
    const spec = airframeSpec(family, { t: kind }, `gate:${d.ident}:${i}`), l = airframeLayout(f), scale = Math.min(spec.scale, (s.span + 2) / f.span), back = (l.len / 2 + spec.plugF) * scale;
    o.position.set(s.x - s.ux * back, s.y + l.groundOffset * scale + 0.02, s.z - s.uz * back); o.rotation.set(0, Math.atan2(-s.ux, -s.uz), 0); o.scale.setScalar(scale); o.updateMatrix();
    const paint = u < 0.5 ? home[0] : u < 0.75 ? home[1] : u < 0.88 ? home[2] : Math.floor(u * 997) % 255;
    out.push({ stand: i, family, spec, scale, matrix: o.matrix.toArray(), look: (paint * 37 + i * 11) % 1024, row: paletteRow(f.palette, paint), x: o.position.x, z: o.position.z, r: s.span / 2 });
  }
  return out;
}

/** All of them in one mesh, 600 to 800 triangles each; the fourth number of a colour is the masts' light on that spot (root of it). */
export function bakeFleet(plan, masts = []) {
  const hulls = new Map(), pal = fleetPaletteTexture().image.data, m = new Matrix4(), v = new Vector3(), n = new Vector3(), c = new Color();
  let nv = 0, ni = 0;
  for (const p of plan) { if (!hulls.has(p.family)) hulls.set(p.family, buildLiveAirframe(FLEET_FAMILIES[p.family], 'far').hull); const h = hulls.get(p.family); nv += h.attributes.position.count; ni += h.index.count; }
  const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), col = new Uint8Array(nv * 4), idx = new Uint32Array(ni);
  let a = 0, b = 0;
  for (const p of plan) {
    const h = hulls.get(p.family), P = h.attributes.position, N = h.attributes.normal, Z = h.attributes.aFleetPart;
    const l = airframeLayout(FLEET_FAMILIES[p.family]), scheme = l.style?.(0) !== undefined && FLEET_FAMILIES[p.family].win?.doors ? Math.floor(((p.look * 0.1373 + p.row * 0.211) % 1) * 9) : 9; // aircraft/traffic-surface.js lays the colours the same way
    const near = masts.filter(([x, z]) => Math.hypot(x - p.x, z - p.z) < 130);
    m.fromArray(p.matrix);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m).toArray(pos, (a + i) * 3);
      n.fromBufferAttribute(N, i).transformDirection(m); nor.set([n.x * 127, n.y * 127, n.z * 127], (a + i) * 4);
      let light = 0;
      for (const [x, z, y, tall] of near) { const dx = x - v.x, dy = y + tall - v.y, dz = z - v.z, d = Math.hypot(dx, dy, dz); light += (Math.max(0, (dx * n.x + dy * n.y + dz * n.z) / d) * 1100 + 60 + 90 * Math.max(0, -n.y)) / (d * d + 120); }
      const z = Math.round(Z.getX(i)), t = P.getZ(i) / l.len + 0.5, h = P.getY(i) / l.hh, tail = Math.min(1, Math.max(0, (t - 0.5) / 0.52)), painted = scheme < 3 ? t > 0.82 + (1 - h) * 0.03 : scheme < 5 && h < -0.42 + 1.55 * (tail * tail * (3 - 2 * tail)) ** 1.4;
      const k = (p.row * 8 + (z !== ZONE.BODY ? COLUMN[z] ?? 0 : painted ? 2 : N.getY(i) < -0.4 ? 1 : 0)) * 4;
      if (PLAIN[z]) c.setRGB(...PLAIN[z].map((q) => q / 255)); else c.setRGB(pal[k] / 255, pal[k + 1] / 255, pal[k + 2] / 255).convertSRGBToLinear();
      const j = (a + i) * 4;
      col[j] = Math.round(255 * Math.sqrt(c.r)); col[j + 1] = Math.round(255 * Math.sqrt(c.g)); col[j + 2] = Math.round(255 * Math.sqrt(c.b)); col[j + 3] = Math.round(255 * Math.sqrt(Math.min(1, light / 1.6)));
    }
    for (let i = 0; i < h.index.count; i++) idx[b + i] = h.index.getX(i) + a;
    a += P.count; b += h.index.count;
  }
  for (const h of hulls.values()) h.dispose();
  return { pos, nor, col, idx, sphere: sphereOf(pos) };
}

/** One type as the live traffic draws it, as plain arrays. */
export function bakeHull(family) {
  const { hull, parts } = buildLiveAirframe(FLEET_FAMILIES[family], 'mid');
  return { attributes: Object.fromEntries(Object.entries(hull.attributes).map(([n, a]) => [n, [a.array, a.itemSize]])), index: hull.index.array, parts };
}
