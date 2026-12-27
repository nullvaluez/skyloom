/** FINISH_AIRCRAFT: every new airframe is complete, stands on its wheels, is neutral at rest and stays within its budget. No GPU. */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { Matrix4, Object3D, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import facts from '../../lib/fly/finish/aircraft/facts.js';
import { readMeshes } from '../../lib/fly/finish/aircraft/hero.js';
import { createRig, solveParts } from '../../lib/fly/finish/aircraft/hero-rig.js';
import { heroGear, heroId, heroSlug, lampGlass } from '../../lib/fly/finish/aircraft/models.js';
import { decodeTraffic, JETS } from '../../lib/fly/finish/aircraft/traffic-models.js';
import { airframeLayout } from '../../lib/fly/fleet-layout.js';
import { FLEET_FAMILIES } from '../../lib/fly/fleet-types.js';
import { poseAircraftRig } from '../../lib/fly/aircraft-pose.js';
import { mercatorScale } from '../../lib/fly/coords.js';
import { createFlightState } from '../../lib/fly/finish/flight/state.js';

const root = path.resolve(import.meta.dirname, '../..');
const IDS = ['fighter', 'military', 'warbird-jet', 'warbird-prop', 'prop', 'glider', 'bizjet', 'airliner', 'cargo', 'flying-wing', 'f35', 'c17', 'concorde', 'bane', 'shrike'];
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === '' ? '' : `: ${detail}`}`); };
const near = (a, b, e) => Math.abs(a - b) <= e;
await MeshoptDecoder.ready;

const rigged = new Object3D();
const mounts = readFileSync(path.join(root, 'components/fly/finish/aircraft/mounts.jsx'), 'utf8');
check('the hull stands where the flight says: no hover bob between it and its lamps, its flames and its pilot', /poseAircraftRig\(g, renderView\(flight\), flight\.presentation, \{ latDeg/.test(mounts) && !/idleBob/.test(mounts));
check('the mount hands the pose on as poseAircraftRig made it', mounts.includes('poseAircraftRig(') && !/\.elements\b|\.matrix\.(set|scale|multiply|premultiply|compose)/.test(mounts));

for (const [slug, f] of Object.entries(facts)) {
  const dir = path.join(root, 'public/finish/aircraft', slug);
  const file = readFileSync(path.join(dir, `${slug}.glb`));
  const model = JSON.parse(readFileSync(path.join(dir, `${slug}.json`)));
  const meshes = readMeshes(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), model.unit);
  // The light of a position lamp burns on its glass: they stood up to 2.7 m apart, and the Talon carried a white dot in the middle of its tail.
  const [side, tail] = lampGlass(heroId(slug)) ?? [], glass = { green: [], white: [] };
  { const { position: p, _rig: r } = meshes.hard.geometry.attributes; for (let i = 0; i < p.count; i++) { const kind = model.palette[Math.round(r.getY(i) * 255)]?.[5]; if (kind === 3 || kind === 4) glass[kind === 3 ? 'green' : 'white'].push([p.getX(i), p.getY(i), p.getZ(i)].map((v) => v * model.unit)); } }
  const off = (at, list) => Math.min(...list.map((q) => Math.hypot(...q.map((v, k) => v - at[k]))));
  check(`${slug}: its lamps burn on their glass`, side && off(side, glass.green) < 0.3 && off(tail, glass.white) < 0.15, side && `${off(side, glass.green).toFixed(2)} and ${off(tail, glass.white).toFixed(2)} m off`);
  const parts = model.parts;
  const matrices = new Float32Array(parts.length * 16);
  /** Bounds of the vertices one test accepts, in the pose k. */
  const bounds = (k, accept) => {
    solveParts(parts, k, matrices);
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const { geometry: { attributes: { position: p, _rig: r } } } of Object.values(meshes)) for (let i = 0; i < p.count; i++) {
      const part = Math.round(r.getX(i) * 255);
      if (!accept(parts[part], Math.round(r.getY(i) * 255))) continue;
      const v = [p.getX(i) * model.unit, p.getY(i) * model.unit, p.getZ(i) * model.unit];
      const m = matrices.subarray(part * 16, part * 16 + 16);
      for (let c = 0; c < 3; c++) { const q = m[c] * v[0] + m[4 + c] * v[1] + m[8 + c] * v[2] + m[12 + c]; lo[c] = Math.min(lo[c], q); hi[c] = Math.max(hi[c], q); }
    }
    return { lo, hi };
  };
  const all = bounds({}, (p) => !p.hide);
  check(`${slug}: length and span`, near(all.hi[0] - all.lo[0], f.spanM, f.spanM * 0.02) && near(all.hi[2] - all.lo[2], f.lengthM, f.lengthM * 0.05), [all.hi[0] - all.lo[0], all.hi[2] - all.lo[2]].map((v) => v.toFixed(2)).join(' '));
  check(`${slug}: stands as tall as the type`, near(all.hi[1] + f.clearanceM, f.heightM, f.heightM * 0.03), `${(all.hi[1] + f.clearanceM).toFixed(2)} m, wanted ${f.heightM}`);
  check(`${slug}: neutral at rest`, parts.every((p, i) => p.show || [...matrices.subarray(i * 16, i * 16 + 16)].every((v, j) => near(v, j % 5 ? 0 : 1, 1e-6))));
  // The map stretches x and z by k and the camera gives y the same (true-scale.js): nothing else may touch the shape.
  for (const latDeg of [0, 40, 51]) {
    const view = new Matrix4().makeScale(1, mercatorScale(latDeg), 1);
    const seen = [[0, 0, 0], [0.7, 0.2, 1.1]].map(([heading, pitch, bank]) => {
      const m = view.clone().multiply(poseAircraftRig(rigged, { pos: new Vector3(), heading, pitch, bank, latDeg }, null, {}));
      const [span, tall, long] = [0, 1, 2].map((c) => new Vector3().setFromMatrixColumn(m, c).length() * (all.hi[c] - all.lo[c]));
      return [tall / long, span / long];
    });
    const model = [(all.hi[1] - all.lo[1]) / (all.hi[2] - all.lo[2]), (all.hi[0] - all.lo[0]) / (all.hi[2] - all.lo[2])];
    check(`${slug}: drawn in its own proportions at ${latDeg} degrees`, seen.every((r) => r.every((v, i) => near(v, model[i], 1e-6))), JSON.stringify({ seen, model }));
  }
  if (slug === 'bane' || slug === 'shrike') {
    const drives = slug === 'bane' ? ['elevon-left', 'elevon-right'] : ['aileron-left', 'aileron-right', 'stab-left', 'stab-right', 'rudder-left', 'rudder-right'];
    for (const drive of drives) {
      const accepts = p => p.drive === drive;
      const rest = bounds({}, accepts), moved = bounds({ [drive]: 1 }, accepts);
      const shift = rest.hi.map((v, i) => moved.hi[i] - v);
      check(slug + ' moves ' + drive, rest.hi[0] > rest.lo[0] && Math.hypot(...shift) > .01);
    }
    check(slug + ' shares the three fleet draw calls', Object.keys(meshes).length === 3 && model.parts.length <= 64 && model.palette.length <= 48);
  }
  const wheels = bounds({}, (p) => ['wheel', 'roll'].includes(p.drive));
  check(`${slug}: wheels stand on the ground`, near(wheels.lo[1], -f.clearanceM, 0.005), wheels.lo[1].toFixed(4));
  const id = IDS.find((q) => heroSlug(q) === slug);
  if (id) check(`${slug}: the profile knows its wheels`, heroGear(id).clearance === f.clearanceM);
  else console.log(`NOTE  ${slug} is packed but not flown yet (models.js)`);
  const up = createRig();
  const state = createFlightState();
  for (let i = 0; i < 400; i++) up.update(state, 0.05, null);
  const folded = bounds(up.k, (p) => p.hide === 'folded');
  check(`${slug}: nothing hangs out with the gear up`, folded.hi[1] - folded.lo[1] < 1e-6);
  check(`${slug}: cabin and canopy fold away for the seat view`, ['cabin', 'canopy'].every((d) => parts.some((p) => p.drive === d && p.hide === 'seat')));
  check(`${slug}: every moving part has a drive`, parts.slice(1).every((p) => p.drive && (p.parent < parts.indexOf(p))));
  const n = [0, 1, 2].map((k) => Object.values(meshes).reduce((s, m) => s + (m.levels[k]?.[1] ?? 0) / 3, 0));
  check(`${slug}: triangles a level`, n[0] <= 300000 && n[1] <= 85000 && n[2] <= 33000, n.join(' '));
  for (const m of Object.values(meshes)) { const r = m.geometry.attributes._rig; const at = m.geometry.index.array; let ok = true; for (let i = 0; i < at.length; i += 3) if (r.getX(at[i]) !== r.getX(at[i + 1]) || r.getX(at[i]) !== r.getX(at[i + 2])) ok = false; if (!ok) check(`${slug}: no triangle joins two parts`, false); }
  const size = (d) => readdirSync(d).reduce((s, x) => { const q = path.join(d, x); return s + (statSync(q).isDirectory() ? size(q) : statSync(q).size); }, 0);
  check(`${slug}: under 6 MB on the wire`, size(dir) < 6e6, `${(size(dir) / 1e6).toFixed(2)} MB`);
  check(`${slug}: enough texels along its longer side`, model.ppm * Math.max(f.lengthM, f.spanM) >= 2800, model.ppm * Math.max(f.lengthM, f.spanM));
  check(`${slug}: both texture sets, or a shape to paint one on`, model.coat?.body || ['skin-2k', 'skin-4k'].every((s) => existsSync(path.join(dir, s, 'pack.json'))));
}
for (const id of IDS.filter((q) => !heroSlug(q))) console.log(`NOTE  ${id} still flies its old model`);

// The jets one meets: art/finish/aircraft/traffic.py in the places the family table gives them.
for (const f of FLEET_FAMILIES.filter((q) => JETS.has(q.id))) {
  const file = readFileSync(path.join(root, 'public/finish/aircraft/traffic', `${f.id}.bin`));
  const { attributes: { position, aFleetPart, aFleetShade, normal }, levels, parts } = decodeTraffic(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  let sound = true;
  for (let i = 0; i < position.count; i++) for (let c = 0; c < 3; c++) { const v = position.array[i * 3 + c]; if (!Number.isFinite(v)) sound = false; lo[c] = Math.min(lo[c], v); hi[c] = Math.max(hi[c], v); }
  const { groundOffset } = airframeLayout(f);
  check(`${f.id}: stands where the table says`, sound && near(lo[1], -groundOffset, 0.05) && (f.helicopter || (near(hi[2] - lo[2], f.length, f.length * 0.06) && near(hi[0] - lo[0], f.span, f.span * 0.08))), [...lo, ...hi].map((v) => v.toFixed(2)).join(' '));
  check(`${f.id}: levels, parts and shade`, levels[0].length / 3 <= (f.id === 'c17' ? 40000 : 31500) && levels[1].length / 3 <= (f.id === 'c17' ? 25000 : 18000) && (f.length < 14 ? parts.A[(f.helicopter ? 23 : 15) * 4 + 3] === 4 : parts.A[1 * 4 + 3] === 1 && parts.A[9 * 4 + 3] === 2) && normal.count === position.count && aFleetShade.getX(0) <= 1 && Math.max(...levels.map((l) => l.reduce((a, b) => Math.max(a, b), 0))) < position.count, levels.map((l) => l.length / 3).join(' '));
  check(`${f.id}: small on the wire`, file.length < (f.id === 'c17' ? 420e3 : 350e3), file.length); // the C-17 is the hero's own, and rare
  check(`${f.id}: no triangle joins two parts`, levels.every((l) => { for (let i = 0; i < l.length; i += 3) if (aFleetPart.getY(l[i]) !== aFleetPart.getY(l[i + 1]) || aFleetPart.getY(l[i]) !== aFleetPart.getY(l[i + 2])) return false; return true; }));
}
process.exitCode = bad ? 1 : 0;
