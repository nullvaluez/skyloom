import { SITES } from './sites.js';
import { LINES } from './lines.js';

/**
 * A bridge to fly under, in scene coordinates (x and z Mercator, y metres above the sea, headings in compass degrees):
 *
 *   { id, k, axis, half,
 *     stations: [{ x, z, s, soffit, road }]            every 20 m along its centre line; soffit 0: a pier stands there
 *     openings: [{ x, z, heading, width, soffit }] }   its great spans (those on land under the ramps are left out), widest first: the middle, the
 *                                                      two headings through it (heading and the other way), metres
 *                                                      between the piers, the lowest steel over that width
 *
 * k: scene units a true metre. Measured on the finished shape by art/finish/landmarks/bake.mjs; needs nothing loaded.
 */
export function bridgeLine(id) {
  const site = SITES.find((s) => s.id === id && s.enabled !== false), line = LINES[id];
  if (!site || !line) return null;
  const rad = Math.PI / 180, R = 6378137, k = 1 / Math.cos(site.lat * rad), x0 = R * site.lon * rad, z0 = -R * Math.asinh(Math.tan(site.lat * rad)), c = Math.cos(site.yaw * rad), s = Math.sin(site.yaw * rad);
  const at = (d) => ({ x: x0 + d * c * k, z: z0 + d * s * k }), axis = (site.yaw + 450) % 360;
  return {
    id, k, axis, half: site.line.half,
    stations: line.soffit.map((soffit, i) => { const d = line.from + i * line.step; return { ...at(d), s: d, soffit, road: line.road[i] }; }),
    openings: line.spans.filter(([a, b]) => b - a >= Math.max(90, 0.45 * (line.spans[0][1] - line.spans[0][0]))).map(([a, b, soffit]) => ({ ...at((a + b) / 2), heading: (axis + 90) % 360, width: b - a, soffit })),
  };
}
