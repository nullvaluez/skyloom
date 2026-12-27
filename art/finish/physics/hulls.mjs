/** Measures the thirteen models and writes lib/fly/finish/physics/hulls.js: where nose, belly, tail, wingtips, engines and fin touch things.
 *   node art/finish/physics/hulls.mjs          run it again when a model changes */
import { readFileSync, writeFileSync } from 'node:fs';
import { register } from 'node:module';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

register('../../../scripts/_node-resolve.mjs', import.meta.url);
globalThis.self = globalThis;
globalThis.window = { location: { search: '' }, matchMedia: () => ({ matches: false }), addEventListener() {} };
const { PLAYER_AIRCRAFT } = await import('../../../lib/fly/player-aircraft.js');
const { computeModelCorrection } = await import('../../../lib/fly/model-loader.js');
const { heroFacts, heroSlug } = await import('../../../lib/fly/finish/aircraft/models.js');
const { gearOf } = await import('../../../lib/fly/finish/physics/gear.js');
const root = new URL('../../../public/', import.meta.url);

/** The file without its pictures, which node cannot open. */
async function load(url) {
  const file = readFileSync(new URL(url.replace(/^\//, ''), root));
  const n = file.readUInt32LE(12);
  const json = JSON.parse(file.subarray(20, 20 + n));
  for (const key of ['images', 'textures', 'samplers', 'materials']) delete json[key];
  for (const mesh of json.meshes) for (const p of mesh.primitives) delete p.material;
  json.extensionsUsed = json.extensionsUsed?.filter((e) => !e.startsWith('KHR_materials') && !e.startsWith('EXT_texture'));
  let text = JSON.stringify(json);
  text += ' '.repeat((4 - (text.length % 4)) % 4);
  const head = Buffer.alloc(20);
  const rest = file.subarray(20 + n);
  head.write('glTF', 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(20 + text.length + rest.length, 8);
  head.writeUInt32LE(text.length, 12);
  head.write('JSON', 16);
  const glb = Buffer.concat([head, Buffer.from(text), rest]);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return (await loader.parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '')).scene;
}

const r2 = (v) => +v.toFixed(2);
const out = {};
for (const a of PLAYER_AIRCRAFT) {
  const slug = heroSlug(a.id);
  const scene = await load(slug ? `finish/aircraft/${slug}/${slug}.glb` : a.url);
  const fix = slug ? { rotY: 0, scale: 1 } : computeModelCorrection(scene, a.targetLenM, a.yawFixRad ?? null, a.extraYawRad ?? 0);
  const c = Math.cos(fix.rotY) * fix.scale;
  const s = Math.sin(fix.rotY) * fix.scale;
  const points = [];
  const blades = [];
  const parts = slug ? JSON.parse(readFileSync(new URL(`finish/aircraft/${slug}/${slug}.json`, root), 'utf8')).parts.map((p) => p.name) : [];
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const { position, _rig: rig } = o.geometry.attributes;
    const disc = /prop/i.test(o.name + o.parent?.name);
    for (let i = 0; i < position.count; i++) {
      const part = rig ? parts[Math.round(rig.getX(i) * (rig.normalized ? 255 : 1))] : '';
      if (/gear|leg|wheel|door/.test(part)) continue; // wheels.js has the wheels
      const v = new Vector3().fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld);
      (disc || /prop|blades/.test(part) ? blades : points).push([v.x * c + v.z * s, v.y * fix.scale, -v.x * s + v.z * c]);
    }
  });
  const low = (list) => list.reduce((m, p) => (p[1] < m[1] ? p : m), [0, Infinity, 0]);
  const most = (f) => points.reduce((m, p) => Math.max(m, f(p)), -Infinity);
  const span = most((p) => Math.abs(p[0]));
  const [z0, z1] = [-most((p) => -p[2]), most((p) => p[2])];
  const L = z1 - z0;
  const body = points.filter((p) => Math.abs(p[0]) < Math.min(0.075 * L, 0.35 * span));
  const slice = (from, to) => { const p = low(body.filter((q) => q[2] >= z0 + from * L && q[2] <= z0 + to * L)); return [0, r2(p[1]), r2(p[2])]; };
  const gear = gearOf(a.id);
  const [, ground, axle] = gear.points[0];
  // The tail is what meets the ground first when the aircraft turns about its main wheels.
  const tail = body.concat(points.filter((p) => Math.abs(p[0]) < 0.3 * span)).filter((p) => p[2] > axle + 0.12 * L)
    .reduce((m, p) => { const angle = (p[1] - ground) / (p[2] - axle); return angle < m.angle ? { angle, p } : m; }, { angle: Infinity, p: [0, 0, z1] });
  const nose = points.filter((p) => p[2] < z0 + 0.015 * L);
  const tip = points.filter((p) => Math.abs(p[0]) > 0.985 * span);
  const mean = (list, i) => list.reduce((sum, p) => sum + p[i], 0) / list.length;
  const top = points.reduce((m, p) => (p[1] > m[1] ? p : m));
  const pod = low(points.filter((p) => p[0] > 0.16 * span && p[0] < 0.72 * span));
  // The reach of the blades: they turn, the model stands still.
  const hub = blades.length ? mean(blades, 1) : 0;
  const reach = blades.reduce((m, p) => Math.max(m, Math.hypot(p[0], p[1] - hub)), 0);
  const hull = {
    nose: [0, r2(mean(nose, 1)), r2(z0)], belly: [slice(0.12, 0.3), slice(0.38, 0.6), slice(0.66, 0.84)],
    tail: [0, r2(tail.p[1]), r2(tail.p[2])], tip: [r2(span), r2(mean(tip, 1)), r2(mean(tip, 2))], fin: [0, r2(top[1]), r2(top[2])],
    pod: ['airliner', 'cargo', 'c17', 'concorde'].includes(a.id) ? pod.map(r2) : null, // the right engine under the wing
    disc: blades.length ? [0, r2(hub - reach), r2(mean(blades, 2))] : null, // the lowest point of the propeller
  };
  out[a.id] = hull;
  console.log(a.id.padEnd(13), 'L', r2(L), 'span', r2(2 * span), 'z', r2(z0), r2(z1), 'ground', r2(ground), 'tail strike', r2(Math.atan(tail.angle) * 57.3), 'deg | body low', hull.belly.map((b) => b[1]).join('/'), '| pod', pod.map(r2).join(','), '| disc', hull.disc?.join(',') ?? '-', '| tip', hull.tip.join(','), heroFacts(a.id)?.tips?.[1]?.join(',') ?? '');
}
const row = (h) => `{ nose: ${JSON.stringify(h.nose)}, belly: ${JSON.stringify(h.belly)}, tail: ${JSON.stringify(h.tail)}, tip: ${JSON.stringify(h.tip)}, fin: ${JSON.stringify(h.fin)}, pod: ${JSON.stringify(h.pod)}, disc: ${JSON.stringify(h.disc)} }`;
writeFileSync(new URL('../../../lib/fly/finish/physics/hulls.js', import.meta.url), `/** Where the hulls touch things, body metres (x right, y up, z aft of flight.pos). Written by art/finish/physics/hulls.mjs from the models. pod: the right engine under a wing; disc: the lowest point of a propeller. */
export const HULLS = Object.freeze({
${Object.entries(out).map(([id, h]) => `  ${/^\w+$/.test(id) ? id : `'${id}'`}: ${row(h).replaceAll(',', ', ').replaceAll(',  ', ', ')},`).join('\n')}
});
`);
