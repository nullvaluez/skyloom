/**
 * The jets that stand on the ship: our own Talon and F-35 (public/finish/aircraft), wheels down, made lighter, their
 * skins baked into one picture.
 *
 *   node art/finish/physics/ship/jets.mjs        writes jets.png and jet-<type>.json into the review folder; ship.mjs and bake.mjs read them
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { BufferAttribute, BufferGeometry, DoubleSide, Matrix4, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { KIND } from '../../../../lib/fly/finish/physics/ship/plan.js';
import { HANGAR, LIFTS } from './hull.mjs';

register('../../../../scripts/_node-resolve.mjs', import.meta.url);
const OUT = path.resolve(import.meta.dirname, '../../../../../../../.graphics-review/finish/physics/ship'), MODELS = path.resolve(import.meta.dirname, '../../../../public/finish/aircraft');
export const TYPES = ['talon', 'f35'];
const LEVELS = [{ skin: 5600, hard: 4600, glass: 360 }, { skin: 1500, hard: 700, glass: 80 }, { skin: 280, hard: 60, glass: 24 }];

/** Who stands where: type, x, y of the deck below it, z, the way its nose points (degrees clockwise from the bow), cockpit open. */
export const PARKED = [
  ['talon', 27.7, 0, -61, -58, 1], ['talon', 27.8, 0, -47.5, -58, 0], ['talon', 27.8, 0, -34, -58, 1], ['f35', 28, 0, -21, -60, 0], ['f35', 28, 0, -10, -60, 1],
  ['f35', 22.6, 0, 97, -32, 0], ['f35', 22.2, 0, 109.5, -32, 1],
  ['talon', 27.2, HANGAR, (LIFTS[2].z0 + LIFTS[2].z1) / 2, -90, 0],
  ['f35', 9, HANGAR, -45, 118, 1], ['talon', 7, HANGAR, -7, 62, 0], ['f35', 6, HANGAR, 82, 70, 0],
];

export function jet(type) {
  const file = path.join(OUT, `jet-${type}.json`); if (!existsSync(file)) return null;
  const j = JSON.parse(readFileSync(file)); return { ...j, levels: j.levels.map((l) => Uint32Array.from(l)) };
}

async function build(type, slot) {
  const { readMeshes } = await import(pathToFileURL(path.resolve(MODELS, '../../../lib/fly/finish/aircraft/hero.js')).href), { solveParts } = await import(pathToFileURL(path.resolve(MODELS, '../../../lib/fly/finish/aircraft/hero-rig.js')).href), { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
  const facts = (await import(pathToFileURL(path.resolve(MODELS, '../../../lib/fly/finish/aircraft/facts.js')).href)).default[type]; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
  const bytes = readFileSync(path.join(MODELS, type, `${type}.glb`)), model = JSON.parse(readFileSync(path.join(MODELS, type, `${type}.json`))), meshes = readMeshes(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), model.unit);
  // Parked: wheels down, doors open, tail hanging, nobody in the seat.
  const k = { door: 1, 'stab-right': 0.4, 'stab-left': 0.4, 'flaperon-right': 0.5, 'flaperon-left': 0.5, flap: 0.4, slat: 0.2, steer: 0.1 }, M = new Float32Array(model.parts.length * 16); solveParts(model.parts, k, M);
  const gone = new Set(model.parts.map((p, i) => (/^(neck|head|whirl)/.test(p.name) ? i : -1))), parts = model.parts.map((_, i) => new Matrix4().fromArray(M, i * 16)), v = new Vector3(), n = new Vector3();
  const P = [], N = [], U = [], C = [], K = [], open = [], levels = [[], [], []];
  for (const [name, mesh] of Object.entries(meshes)) {
    const { position, normal, uv, _rig } = mesh.geometry.attributes, all = mesh.geometry.index.array, level = mesh.levels[2] ?? mesh.levels[1], source = all.slice(level[0], level[0] + level[1]).filter((_, i, a) => { const t = i - (i % 3); return ![0, 1, 2].some((q) => gone.has(_rig.getX(a[t + q]))); });
    const map = new Map(), first = P.length / 3, local = Uint32Array.from(source, (i) => { let j = map.get(i); if (j === undefined) map.set(i, j = map.size); return j; }), xyz = new Float32Array(map.size * 3);
    for (const i of map.keys()) {
      const m = parts[_rig.getX(i)]; v.set(position.getX(i), position.getY(i), position.getZ(i)).multiplyScalar(model.unit).applyMatrix4(m); n.set(normal.getX(i), normal.getY(i), normal.getZ(i)).transformDirection(m);
      xyz.set([v.x, v.y, v.z], map.get(i) * 3); P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z);
      const ink = model.palette[_rig.getY(i)] ?? [0.2, 0.2, 0.2, 0.5, 0, 0];
      if (name === 'skin') { U.push((uv.getX(i) + slot) / TYPES.length, uv.getY(i)); C.push(1, 1, 1); K.push(KIND.jet, 0, 0.5, 0, 0.3); } else { U.push(0, 0); if (name === 'glass') { C.push(0.02, 0.024, 0.028); K.push(KIND.glass, 0, 0.05, 0, 0); } else { C.push(...(ink[5] > 1.5 ? [0.05, 0.05, 0.05] : ink.slice(0, 3))); K.push(KIND.plain, 0, Math.max(0.2, ink[3]), ink[4] * 0.7, 0.3); } }
    }
    LEVELS.forEach((want, l) => { const [list] = MeshoptSimplifier.simplify(local, xyz, 3, Math.min(local.length, want[name] * 3), 0.5, l ? [] : ['LockBorder']), [loose] = list.length > want[name] * 3.4 ? MeshoptSimplifier.simplifySloppy(local, xyz, 3, null, want[name] * 3, 0.5) : [list]; for (const i of loose) levels[l].push(i + first); });
  }
  // Light: how open each corner lies above the deck, with the jet itself in the way.
  const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); geo.setIndex(new BufferAttribute(new Uint32Array(levels[0]), 1));
  const bvh = new MeshBVH(geo), ray = new Ray(), to = new Vector3(), rays = Array.from({ length: 48 }, (_, i) => { const u = (i + 0.5) / 48, r = Math.sqrt(u), t = i * 2.399963; return [r * Math.cos(t), r * Math.sin(t), Math.sqrt(1 - u)]; }), ground = -facts.clearanceM;
  for (let i = 0; i < P.length; i += 3) {
    n.set(N[i], N[i + 1], N[i + 2]).normalize(); const t = new Vector3(...(Math.abs(n.y) < 0.9 ? [0, 1, 0] : [1, 0, 0])).cross(n).normalize(), b = n.clone().cross(t); let sum = 0; ray.origin.set(P[i], P[i + 1], P[i + 2]).addScaledVector(n, 0.03);
    for (const q of rays) { to.copy(t).multiplyScalar(q[0]).addScaledVector(b, q[1]).addScaledVector(n, q[2]); ray.direction.copy(to); const hit = bvh.raycastFirst(ray, DoubleSide, 0, 6), far = Math.min(hit ? hit.distance : 6, to.y < -1e-3 ? Math.max(0, (P[i + 1] - ground) / -to.y) * 1.5 : 6); sum += Math.min(1, far / 6) ** 0.6; }
    open.push(sum / rays.length);
  }
  writeFileSync(path.join(OUT, `jet-${type}.json`), JSON.stringify({ type, clear: facts.clearanceM, P: P.map((x) => +x.toFixed(4)), N: N.map((x) => +x.toFixed(3)), U: U.map((x) => +x.toFixed(5)), C: C.map((x) => +x.toFixed(4)), K, open: open.map((x) => +x.toFixed(3)), levels }));
  console.log(type, P.length / 3, 'vertices,', levels.map((l) => l.length / 3).join(' / '), 'triangles');
  return { house: model.house, metal: model.metal };
}

/** Skin and livery as one picture, 1024 a type. */
async function skin(type, { house, metal }) {
  const d = path.join(MODELS, type, 'skin-2k'), files = readdirSync(d), find = (s) => path.join(d, files.find((f) => f.startsWith(s))), n = 1024;
  const col = await sharp(find('col-0-')).removeAlpha().resize(n, n).raw().toBuffer(), trim = await sharp(find('col-0a')).resize(n, n).extractChannel(0).raw().toBuffer(), sheet = sharp(find('orm')), { width } = await sheet.metadata(), q = width / 2;
  const plane = (x, y) => sharp(find('orm')).extract({ left: x * q, top: y * q, width: q, height: q }).resize(n, n).extractChannel(0).raw().toBuffer(), [ao, , bare, accent] = await Promise.all([plane(0, 0), plane(1, 0), plane(0, 1), plane(1, 1)]);
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), srgb = (v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))), out = Buffer.alloc(n * n * 3);
  for (let i = 0; i < n * n; i++) for (let c = 0; c < 3; c++) { const t = trim[i] / 255, a = accent[i] / 255, b = bare[i] / 255; let p = house[0][c] * (1 - t) + house[1][c] * t; p = p * (1 - a) + house[2][c] * a; p = p * (1 - b) + metal[c] * b; out[i * 3 + c] = srgb(lin(col[i * 3 + c] / 255) * 2 * p * (0.35 + 0.65 * (ao[i] / 255))); }
  return sharp(out, { raw: { width: n, height: n, channels: 3 } }).png().toBuffer();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  mkdirSync(OUT, { recursive: true }); const tiles = [];
  for (const [i, type] of TYPES.entries()) tiles.push({ input: await skin(type, await build(type, i)), left: i * 1024, top: 0 });
  await sharp({ create: { width: 1024 * TYPES.length, height: 1024, channels: 3, background: '#444' } }).composite(tiles).png().toFile(path.join(OUT, 'jets.png'));
}
