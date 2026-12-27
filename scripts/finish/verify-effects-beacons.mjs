/** EFFECTS: the red beacons of every type sit on the skin of its own model, cut from the shipped files. node scripts/finish/verify-effects-beacons.mjs */
import { readFileSync } from 'node:fs';
import { check, imp, TYPES } from './_physics-world.mjs'; // the game with its switches on: without a window AIRCRAFT is off and the old hulls are measured

const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
const { readMeshes } = await imp('finish/aircraft/hero.js');
const { heroSlug } = await imp('finish/aircraft/models.js');
const { aeroOf } = await imp('finish/effects/airframe.js');
const { flashes } = await imp('finish/effects/lamps.js');
await MeshoptDecoder.ready;

/** The skin straight above (up 1) or below (up -1) the axis at z, m: the finest triangles of what is no wheel or leg, a hand beside the seam in the middle. */
function skinAt({ meshes, still, unit }, z, up, x = 0.031) {
  let best = null;
  for (const { geometry: { index, drawRange, attributes: { position: p, _rig: r } } } of meshes) for (let i = drawRange.start; i < drawRange.start + drawRange.count; i += 3) {
    const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
    const ax = p.getX(a) * unit, bx = p.getX(b) * unit, cx = p.getX(c) * unit;
    if (Math.min(ax, bx, cx) > x || Math.max(ax, bx, cx) < x || !still[Math.round(r.getX(a) * 255)]) continue;
    const az = p.getZ(a) * unit, bz = p.getZ(b) * unit, cz = p.getZ(c) * unit;
    const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(d) < 1e-10) continue;
    const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
    if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
    const y = unit * (u * p.getY(a) + v * p.getY(b) + (1 - u - v) * p.getY(c));
    if (best === null || y * up > best * up) best = y;
  }
  return best;
}

check('all aircraft are here, the fifteen and the twelve airliners', TYPES.length === 27, TYPES.length);
for (const id of TYPES) {
  const at = `../../public/finish/aircraft/${heroSlug(id)}/${heroSlug(id)}`, file = readFileSync(new URL(`${at}.glb`, import.meta.url));
  const { unit, parts } = JSON.parse(readFileSync(new URL(`${at}.json`, import.meta.url)));
  const model = { unit, meshes: Object.values(readMeshes(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), unit)), still: parts.map((p) => !/gear|wheel|prop/.test(p.name)) };
  const [upper, lower] = flashes([], { tips: [[0, 0, 0], [0, 0, 0]] }, aeroOf(id), null, 0).slice(2);
  for (const [name, [, y, z], up] of [['upper', upper, 1], ['lower', lower, -1]]) {
    const skin = skinAt(model, z, up);
    check(`${id}: the ${name} beacon sits on the skin`, skin !== null && Math.abs(y - skin) < 0.25, `lamp ${y.toFixed(2)}, skin ${skin?.toFixed(2)} at z ${z.toFixed(2)}`);
  }
}
